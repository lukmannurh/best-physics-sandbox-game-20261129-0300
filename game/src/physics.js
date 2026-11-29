// Tumbleworks — a small 2D rigid-body engine written for this game.
// Circles and oriented boxes, SAT collision, sequential impulses with
// friction, and pin / rope distance constraints. Fixed-step, deterministic.

import { vec, add, sub, scale, dot, cross, length, normalize, rotate, perp } from './vec.js';
import { MATERIALS } from './config.js';

let nextBodyId = 1;

function bodyBase(x, y, material, opts = {}) {
  const m = MATERIALS[material] || MATERIALS.wood;
  return {
    id: nextBodyId++,
    kind: 'circle',
    x, y, vx: 0, vy: 0, angle: opts.angle || 0, av: 0,
    material,
    friction: m.friction,
    restitution: m.restitution,
    static: !!opts.static,
    invMass: 0, invI: 0,
    userData: opts.userData || {},
    sleepFrames: 0,
    removed: false,
  };
}

export function makeCircle(x, y, r, material, opts = {}) {
  const b = bodyBase(x, y, material, opts);
  b.kind = 'circle';
  b.r = r;
  const density = (MATERIALS[material] || MATERIALS.wood).density;
  const mass = density * Math.PI * r * r;
  b.invMass = b.static ? 0 : 1 / mass;
  b.invI = b.static ? 0 : 1 / (0.5 * mass * r * r);
  return b;
}

export function makeBox(x, y, w, h, angle, material, opts = {}) {
  const b = bodyBase(x, y, material, opts);
  b.kind = 'box';
  b.w = w; b.h = h; b.angle = angle || 0;
  const density = (MATERIALS[material] || MATERIALS.wood).density;
  const mass = density * w * h;
  b.invMass = b.static ? 0 : 1 / mass;
  b.invI = b.static ? 0 : 1 / (mass * (w * w + h * h) / 12);
  return b;
}

// World-space vertices of a box, in order.
export function boxVertices(b) {
  const hw = b.w / 2, hh = b.h / 2;
  const corners = [
    { x: -hw, y: -hh }, { x: hw, y: -hh },
    { x: hw, y: hh }, { x: -hw, y: hh },
  ];
  return corners.map((c) => {
    const r = rotate(c, b.angle);
    return { x: b.x + r.x, y: b.y + r.y };
  });
}

export function boxAxes(b) {
  return [rotate(vec(1, 0), b.angle), rotate(vec(0, 1), b.angle)];
}

function pointInBox(p, b) {
  const local = rotate(sub(p, vec(b.x, b.y)), -b.angle);
  return Math.abs(local.x) <= b.w / 2 + 0.5 && Math.abs(local.y) <= b.h / 2 + 0.5;
}

function closestPointOnBox(p, b) {
  const local = rotate(sub(p, vec(b.x, b.y)), -b.angle);
  const cx = Math.max(-b.w / 2, Math.min(b.w / 2, local.x));
  const cy = Math.max(-b.h / 2, Math.min(b.h / 2, local.y));
  const r = rotate(vec(cx, cy), b.angle);
  return { x: b.x + r.x, y: b.y + r.y };
}

function applyImpulse(b, impulse, point) {
  if (b.invMass === 0) return;
  b.vx += impulse.x * b.invMass;
  b.vy += impulse.y * b.invMass;
  const r = sub(point, vec(b.x, b.y));
  b.av += cross(r, impulse) * b.invI;
}

function velocityAt(b, point) {
  const r = sub(point, vec(b.x, b.y));
  const tangent = perp(r);
  return { x: b.vx + tangent.x * b.av, y: b.vy + tangent.y * b.av };
}

// One contact: two bodies, a point, a unit normal (from A to B), penetration.
function solveContact(c, dt) {
  const { a, b, point, normal, penetration } = c;
  const ra = sub(point, vec(a.x, a.y));
  const rb = sub(point, vec(b.x, b.y));
  const rv = sub(velocityAt(b, point), velocityAt(a, point));
  const vn = dot(rv, normal);
  const rnA = cross(ra, normal), rnB = cross(rb, normal);
  const kn = a.invMass + b.invMass + rnA * rnA * a.invI + rnB * rnB * b.invI;
  if (kn === 0) return 0;
  // Restitution only when the impact is fast enough to be a real hit.
  const restitution = vn < -60 ? Math.max(a.restitution, b.restitution) : 0;
  // Baumgarte bias pushes overlapping bodies apart over time.
  const bias = Math.max(0, penetration - 0.5) * 0.2 / dt;
  let jn = (-(vn - restitution * Math.min(vn, 0)) + bias) / kn;
  const oldJn = c.jnAccum;
  c.jnAccum = Math.max(0, oldJn + jn);
  jn = c.jnAccum - oldJn;
  const impulse = scale(normal, jn);
  applyImpulse(a, scale(impulse, -1), point);
  applyImpulse(b, impulse, point);

  // Friction, clamped by the normal impulse accumulated so far.
  const tangent = normalize(sub(rv, scale(normal, dot(rv, normal))));
  if (length(tangent) > 0.001) {
    const rtA = cross(ra, tangent), rtB = cross(rb, tangent);
    const kt = a.invMass + b.invMass + rtA * rtA * a.invI + rtB * rtB * b.invI;
    if (kt > 0) {
      const vt = dot(rv, tangent);
      const mu = Math.sqrt(a.friction * b.friction);
      let jt = -vt / kt;
      const maxFriction = mu * c.jnAccum;
      jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
      const fImpulse = scale(tangent, jt);
      applyImpulse(a, scale(fImpulse, -1), point);
      applyImpulse(b, fImpulse, point);
    }
  }
  return Math.abs(jn);
}

function circleCircle(a, b) {
  const d = sub(vec(b.x, b.y), vec(a.x, a.y));
  const dist = length(d);
  const pen = a.r + b.r - dist;
  if (pen <= 0) return null;
  const normal = dist > 1e-6 ? scale(d, 1 / dist) : vec(1, 0);
  const point = add(vec(a.x, a.y), scale(normal, a.r - pen / 2));
  return { a, b, point, normal, penetration: pen, jnAccum: 0 };
}

function circleBox(circle, box) {
  const closest = closestPointOnBox(vec(circle.x, circle.y), box);
  const d = sub(vec(circle.x, circle.y), closest);
  const dist = length(d);
  if (dist > circle.r) return null;
  let normal, penetration, point;
  if (dist > 1e-6) {
    normal = scale(d, 1 / dist);
    penetration = circle.r - dist;
    point = closest;
  } else {
    // Circle centre inside the box: push out along the shallowest axis.
    const local = rotate(sub(vec(circle.x, circle.y), vec(box.x, box.y)), -box.angle);
    const dx = box.w / 2 - Math.abs(local.x);
    const dy = box.h / 2 - Math.abs(local.y);
    const axis = dx < dy
      ? rotate(vec(Math.sign(local.x) || 1, 0), box.angle)
      : rotate(vec(0, Math.sign(local.y) || 1), box.angle);
    normal = axis;
    penetration = circle.r + Math.min(dx, dy);
    point = closest;
  }
  // Normal must point from A (circle) to B (box): flip if needed.
  const toBox = sub(vec(box.x, box.y), vec(circle.x, circle.y));
  if (dot(normal, toBox) < 0) normal = scale(normal, -1);
  return { a: circle, b: box, point, normal, penetration, jnAccum: 0 };
}

function projectBox(b, axis) {
  let min = Infinity, max = -Infinity;
  for (const v of boxVertices(b)) {
    const p = dot(v, axis);
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function boxBox(a, b) {
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let minAxis = null;
  for (const axis of axes) {
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < minOverlap) { minOverlap = overlap; minAxis = axis; }
  }
  // Normal from A to B.
  let normal = minAxis;
  if (dot(normal, sub(vec(b.x, b.y), vec(a.x, a.y))) < 0) normal = scale(normal, -1);
  // Contact points: vertices of one box inside the other.
  const points = [];
  for (const v of boxVertices(a)) if (pointInBox(v, b)) points.push(v);
  for (const v of boxVertices(b)) if (pointInBox(v, a)) points.push(v);
  if (points.length === 0) {
    // Edge-to-edge crossing: use the midpoint between the two centres,
    // pushed to the shallow side of A along the normal.
    const mid = scale(add(vec(a.x, a.y), vec(b.x, b.y)), 0.5);
    points.push(mid);
  }
  return points.map((point) => ({ a, b, point, normal, penetration: minOverlap, jnAccum: 0 }));
}

function collidePair(a, b) {
  if (a.invMass === 0 && b.invMass === 0) return [];
  if (a.kind === 'circle' && b.kind === 'circle') {
    const c = circleCircle(a, b);
    return c ? [c] : [];
  }
  if (a.kind === 'circle' && b.kind === 'box') {
    const c = circleBox(a, b);
    return c ? [c] : [];
  }
  if (a.kind === 'box' && b.kind === 'circle') {
    const c = circleBox(b, a);
    if (!c) return [];
    // circleBox returns normal from circle to box; flip so it runs A -> B.
    return [{ a, b, point: c.point, normal: scale(c.normal, -1), penetration: c.penetration, jnAccum: 0 }];
  }
  return boxBox(a, b);
}

// A distance constraint between two anchor points. `b` null pins to the world.
// type 'pin' keeps the distance at 0; type 'rope' only pulls when stretched.
export function makeConstraint(type, a, aLocal, b, bLocal, opts = {}) {
  return { type, a, aLocal, b, bLocal, maxLen: opts.maxLen ?? 0, restLen: opts.restLen ?? 0, broken: false };
}

function constraintPoints(c) {
  const pa = add(vec(c.a.x, c.a.y), rotate(c.aLocal, c.a.angle));
  const pb = c.b ? add(vec(c.b.x, c.b.y), rotate(c.bLocal, c.b.angle)) : c.bLocal;
  return { pa, pb };
}

function solveConstraint(c, dt) {
  if (c.broken) return;
  const { pa, pb } = constraintPoints(c);
  const delta = sub(pb, pa);
  const dist = length(delta);
  if (c.type === 'rope') {
    if (dist <= c.maxLen) return;
  } else if (c.type === 'pin') {
    if (dist < 0.5) return;
  }
  const normal = dist > 1e-6 ? scale(delta, 1 / dist) : vec(1, 0);
  const target = c.type === 'rope' ? c.maxLen : c.restLen;
  const error = dist - target;
  const ra = sub(pa, vec(c.a.x, c.a.y));
  const rb = c.b ? sub(pb, vec(c.b.x, c.b.y)) : vec(0, 0);
  const invMassSum = c.a.invMass + (c.b ? c.b.invMass : 0)
    + Math.pow(cross(ra, normal), 2) * c.a.invI
    + (c.b ? Math.pow(cross(rb, normal), 2) * c.b.invI : 0);
  if (invMassSum === 0) return;
  // Positional correction, split by inverse mass, with a firm bias.
  const correction = (error * 0.6) / invMassSum;
  const moveA = scale(normal, correction * c.a.invMass);
  const moveB = c.b ? scale(normal, -correction * c.b.invMass) : vec(0, 0);
  c.a.x += moveA.x; c.a.y += moveA.y;
  if (c.b) { c.b.x += moveB.x; c.b.y += moveB.y; }
  // Damp the relative velocity along the constraint so it does not spring.
  const va = velocityAt(c.a, pa);
  const vb = c.b ? velocityAt(c.b, pb) : vec(0, 0);
  const rel = dot(sub(vb, va), normal);
  const j = (-rel * 0.5) / invMassSum;
  applyImpulse(c.a, scale(normal, -j), pa);
  if (c.b) applyImpulse(c.b, scale(normal, j), pb);
}

export class World {
  constructor() {
    this.bodies = [];
    this.constraints = [];
    this.gravity = { x: 0, y: 980 };
    this.time = 0;
    this.impacts = []; // {x, y, strength} filled each step for effects/sound
  }

  addBody(b) { this.bodies.push(b); return b; }
  removeBody(b) { b.removed = true; }
  addConstraint(c) { this.constraints.push(c); return c; }
  clearDynamic() {
    for (const b of this.bodies) if (!b.static) b.removed = true;
    for (const c of this.constraints) c.broken = true;
    this.bodies = this.bodies.filter((b) => b.static);
    this.constraints = [];
  }

  step(dt) {
    this.time += dt;
    this.impacts.length = 0;
    const bodies = this.bodies.filter((b) => !b.removed);
    this.bodies = bodies;
    this.constraints = this.constraints.filter((c) => !c.broken);

    for (const b of bodies) {
      if (b.invMass === 0 || b.held) continue;
      b.vy += this.gravity.y * dt;
      b.vx += this.gravity.x * dt;
      b.vx *= 0.999; b.vy *= 0.999; b.av *= 0.995;
    }

    // Solve constraints a few times before contacts, so ropes hold.
    for (let i = 0; i < 3; i++) {
      for (const c of this.constraints) solveConstraint(c, dt);
    }

    // Broadphase: plain O(n^2); the body cap keeps this cheap.
    const contacts = [];
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.invMass === 0 && b.invMass === 0) continue;
        contacts.push(...collidePair(a, b));
      }
    }

    for (let iter = 0; iter < 10; iter++) {
      for (const c of contacts) {
        const hit = solveContact(c, dt);
        if (iter === 0 && hit > 260) {
          this.impacts.push({ x: c.point.x, y: c.point.y, strength: Math.min(1, hit / 1400) });
        }
      }
    }

    // Positional correction: push overlapping bodies apart along the normal.
    for (const c of contacts) {
      const pen = Math.max(0, c.penetration - 0.5) * 0.8;
      const total = c.a.invMass + c.b.invMass;
      if (total === 0 || pen === 0) continue;
      const pushA = scale(c.normal, -pen * (c.a.invMass / total));
      const pushB = scale(c.normal, pen * (c.b.invMass / total));
      c.a.x += pushA.x; c.a.y += pushA.y;
      c.b.x += pushB.x; c.b.y += pushB.y;
    }

    for (const b of bodies) {
      if (b.invMass === 0 || b.held) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.av * dt;
    }
  }
}
