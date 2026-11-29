// Tumbleworks — the game itself: state, the loop, challenges, tools, and the
// rules for placing, grabbing, pinning, roping and blowing things up.

import { WORLD, TOOLS, mulberry32, clamp } from './config.js';
import { World, makeBox, makeCircle, makeConstraint } from './physics.js';
import { getChallenge } from './levels.js';
import { Renderer, toolbarHit, TOOLBAR_H } from './render.js';
import { SoundBank } from './audio.js';
import { InputHandler } from './input.js';
import { SHOT_SCENES, isShotMode } from './shots.js';

const STEP = 1 / 120;

function pointInBody(b, x, y) {
  if (b.kind === 'circle') {
    const dx = x - b.x, dy = y - b.y;
    return dx * dx + dy * dy <= b.r * b.r;
  }
  const dx = x - b.x, dy = y - b.y;
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

function bodyLocalPoint(b, x, y) {
  const dx = x - b.x, dy = y - b.y;
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.rng = Math.random;
    this.particles = [];
    this.bombs = [];
    this.challengeId = 'sandbox';
    this.plankAngle = 0;
    this.grab = null;
    this.pendingRope = null;
    this.windTime = 0;
    this.windDir = 0;
    this.shotMode = isShotMode();
    if (this.shotMode) this.rng = mulberry32(99);
    this.state = {
      world: null,
      challenge: getChallenge('sandbox'),
      tool: 'plank',
      score: 0,
      paused: false,
      showHelp: false,
      banner: null,
      countdown: null,
      ghost: null,
      star: null,
      flag: null,
      gap: null,
      time: 0,
      particles: this.particles,
      sounds: this.sounds,
    };
    this.input = new InputHandler(canvas, {
      onDown: (p, button) => this.onDown(p, button),
      onMove: (p, dragging) => this.onMove(p, dragging),
      onUp: (p, wasDrag, start) => this.onUp(p, wasDrag, start),
      onWheel: (d) => { this.plankAngle += (d > 0 ? 1 : -1) * Math.PI / 12; },
      onKey: (key) => this.onKey(key),
      onBlur: () => { this.grab = null; this.state.ghost = null; },
    });
    this.loadChallenge('sandbox');
    if (this.shotMode) {
      const scene = SHOT_SCENES[this.shotMode];
      if (scene) scene(this);
      this.renderer.draw(this.state);
    } else {
      this.lastTime = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
  }

  loadChallenge(id) {
    this.challengeId = id;
    const challenge = getChallenge(id);
    const world = new World();
    // Floor: full width, or two cliffs with a gap for the bridge challenge.
    if (id === 'bridge') {
      this.state.gap = { x0: 520, x1: 780 };
      world.addBody(makeBox(260, 630, 560, 60, 0, 'stone', { static: true }));
      world.addBody(makeBox(1030, 630, 560, 60, 0, 'stone', { static: true }));
    } else {
      this.state.gap = null;
      world.addBody(makeBox(640, 630, 1360, 60, 0, 'stone', { static: true }));
    }
    // Side walls keep every body inside the yard.
    world.addBody(makeBox(-30, 360, 60, 760, 0, 'stone', { static: true }));
    world.addBody(makeBox(1310, 360, 60, 760, 0, 'stone', { static: true }));
    this.state.world = world;
    this.world = world;
    this.state.challenge = challenge;
    this.state.banner = null;
    this.state.countdown = null;
    this.state.ghost = null;
    this.particles.length = 0;
    this.bombs.length = 0;
    this.grab = null;
    this.pendingRope = null;
    this.challengeState = challenge.setup(world);
    this.state.star = this.challengeState.star || null;
    this.state.flag = this.challengeState.flag || null;
  }

  nextChallenge() {
    const ids = ['sandbox', 'tower', 'bridge', 'egg'];
    const next = ids[(ids.indexOf(this.challengeId) + 1) % ids.length];
    this.loadChallenge(next);
  }

  bodyAt(x, y) {
    const bodies = this.state.world.bodies;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if (!b.removed && !b.static && pointInBody(b, x, y)) return b;
    }
    return null;
  }

  placePlank(x1, y1, x2, y2) {
    let dx = x2 - x1, dy = y2 - y1;
    let len = Math.hypot(dx, dy);
    len = clamp(len, 30, 320);
    if (len < 30) return;
    const angle = Math.atan2(dy, dx);
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const plank = makeBox(cx, cy, len, 14, angle, 'wood');
    this.state.world.addBody(plank);
    this.state.score += 10;
  }

  placeBody(kind, x, y) {
    const world = this.state.world;
    let b = null;
    if (kind === 'crate') b = makeBox(x, y, 56, 52, this.plankAngle, 'wood', { userData: { crate: true } });
    if (kind === 'ball') b = makeCircle(x, y, 20, 'rubber');
    if (kind === 'wheel') b = makeCircle(x, y, 24, 'metal', { userData: { wheel: true } });
    if (!b) return;
    if (world.bodies.filter((o) => !o.static && !o.removed).length >= WORLD.maxBodies) return;
    world.addBody(b);
    this.state.score += 10;
  }

  eraseAt(x, y) {
    const b = this.bodyAt(x, y);
    if (!b) return;
    this.removeBody(b);
  }

  removeBody(b) {
    this.state.world.removeBody(b);
    this.state.world.constraints = this.state.world.constraints.filter(
      (c) => c.a !== b && c.b !== b,
    );
    this.bombs = this.bombs.filter((o) => o !== b);
    if (this.grab && this.grab.body === b) this.grab = null;
  }

  explodeBomb(bomb) {
    const world = this.state.world;
    const R = 190;
    for (const b of world.bodies) {
      if (b.removed || b.static || b === bomb) continue;
      const dx = b.x - bomb.x, dy = b.y - bomb.y;
      const d = Math.hypot(dx, dy);
      if (d < R && d > 1) {
        const force = (1 - d / R) * 900;
        b.vx += (dx / d) * force;
        b.vy += (dy / d) * force - 200;
        b.av += (this.rng() - 0.5) * 6;
      }
    }
    this.spawnBurst(bomb.x, bomb.y, 26, '#ff8a5c');
    this.spawnBurst(bomb.x, bomb.y, 14, '#ffd23f');
    this.renderer.shake(14);
    this.sounds.boom();
    this.removeBody(bomb);
  }

  spawnBurst(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= WORLD.maxParticles) return;
      const a = this.rng() * Math.PI * 2;
      const speed = 40 + this.rng() * 220;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 60,
        life: 0.6 + this.rng() * 0.7, maxLife: 1.3,
        size: 2 + this.rng() * 4, color, gravity: 320,
      });
    }
  }

  spawnDust(x, y, strength) {
    const n = Math.min(6, 2 + Math.floor(strength * 5));
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= WORLD.maxParticles) return;
      this.particles.push({
        x: x + (this.rng() - 0.5) * 14, y: y + (this.rng() - 0.5) * 10,
        vx: (this.rng() - 0.5) * 60, vy: -20 - this.rng() * 40,
        life: 0.5 + this.rng() * 0.4, maxLife: 0.9,
        size: 2 + this.rng() * 3, color: '#c9a06a', gravity: 120,
      });
    }
  }

  dropWreckingBall() {
    const ball = makeCircle(640, 90, 30, 'metal', { userData: { wrecking: true } });
    this.state.world.addBody(ball);
  }

  gustOfWind() {
    this.windTime = 1.5;
    this.windDir = this.rng() > 0.5 ? 1 : -1;
  }

  // ---- input ----

  onDown(p, button) {
    this.sounds.ensure();
    if (button === 2) { this.eraseAt(p.x, p.y); return; }
    const hit = toolbarHit(p.x, p.y);
    if (hit) {
      if (hit.type === 'tool') {
        this.state.tool = hit.id;
        this.sounds.click();
      } else if (hit.type === 'action') {
        if (hit.id === 'drop') this.dropWreckingBall();
        if (hit.id === 'wind') this.gustOfWind();
        if (hit.id === 'clear') this.loadChallenge(this.challengeId);
        this.sounds.click();
      } else if (hit.type === 'top') {
        if (hit.id === 'pause') this.state.paused = !this.state.paused;
        if (hit.id === 'sound') this.sounds.toggleMute();
        if (hit.id === 'help') this.state.showHelp = !this.state.showHelp;
        if (hit.id === 'challenge') this.nextChallenge();
        this.sounds.click();
      }
      return;
    }
    if (this.state.banner) return;
    const tool = this.state.tool;
    if (tool === 'grab') {
      const b = this.bodyAt(p.x, p.y);
      if (b) {
        const local = bodyLocalPoint(b, p.x, p.y);
        const c = makeConstraint('pin', b, local, null, { x: p.x, y: p.y }, { restLen: 0 });
        this.state.world.addConstraint(c);
        this.grab = { body: b, constraint: c };
      }
      return;
    }
    if (tool === 'rope') {
      const b = this.bodyAt(p.x, p.y);
      if (!b) { this.pendingRope = null; return; }
      if (!this.pendingRope) {
        this.pendingRope = { body: b, point: bodyLocalPoint(b, p.x, p.y), x: p.x, y: p.y };
      } else {
        const first = this.pendingRope;
        if (first.body !== b) {
          const dist = Math.hypot(p.x - first.x, p.y - first.y);
          const c = makeConstraint('rope', first.body, first.point, b, bodyLocalPoint(b, p.x, p.y), { maxLen: dist + 6 });
          this.state.world.addConstraint(c);
          this.state.score += 5;
        }
        this.pendingRope = null;
      }
      return;
    }
    if (tool === 'pin') {
      const b = this.bodyAt(p.x, p.y);
      if (!b) return;
      if (b.pinned) {
        this.state.world.constraints = this.state.world.constraints.filter(
          (c) => !(c.type === 'pin' && c.a === b && !c.b),
        );
        b.pinned = null;
      } else {
        const local = bodyLocalPoint(b, p.x, p.y);
        const c = makeConstraint('pin', b, local, null, { x: p.x, y: p.y }, { restLen: 0 });
        this.state.world.addConstraint(c);
        b.pinned = { x: p.x, y: p.y };
      }
      this.sounds.click();
      return;
    }
    if (tool === 'bomb') {
      const bomb = makeCircle(p.x, p.y, 18, 'metal', { userData: { bomb: true, fuse: 1.5 } });
      this.state.world.addBody(bomb);
      this.bombs.push(bomb);
      this.state.score += 10;
      return;
    }
    if (tool === 'erase') { this.eraseAt(p.x, p.y); return; }
    if (tool === 'crate' || tool === 'ball' || tool === 'wheel') {
      this.placeBody(tool, p.x, p.y);
    }
  }

  onMove(p, dragging) {
    if (this.grab) {
      this.grab.constraint.bLocal = { x: p.x, y: p.y };
      return;
    }
    const tool = this.state.tool;
    if (tool === 'plank' && this.input.pointer.down && this.input.dragStart) {
      const s = this.input.dragStart;
      this.state.ghost = { kind: 'plank', x1: s.x, y1: s.y, x2: p.x, y2: p.y, label: 'Lepas untuk meletakkan papan' };
      return;
    }
    if (tool === 'ball' || tool === 'wheel') {
      this.state.ghost = { kind: 'circle', x: p.x, y: p.y, r: tool === 'ball' ? 20 : 24, label: 'Klik untuk meletakkan' };
      return;
    }
    if (tool === 'crate') {
      this.state.ghost = { kind: 'rect', x1: p.x - 28, y1: p.y - 26, x2: p.x + 28, y2: p.y + 26, label: 'Klik untuk meletakkan peti' };
      return;
    }
    this.state.ghost = null;
  }

  onUp(p, wasDrag, start) {
    if (this.grab) {
      this.state.world.constraints = this.state.world.constraints.filter((c) => c !== this.grab.constraint);
      this.grab = null;
      return;
    }
    if (this.state.tool === 'plank' && wasDrag && start) {
      this.placePlank(start.x, start.y, p.x, p.y);
    } else if (this.state.tool === 'plank' && start && !wasDrag) {
      // A plain click lays a level plank.
      const len = 120;
      const a = this.plankAngle;
      const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
      this.placePlank(start.x - dx, start.y - dy, start.x + dx, start.y + dy);
    }
    this.state.ghost = null;
  }

  onKey(key) {
    const toolByKey = TOOLS.find((t) => t.key === key);
    if (toolByKey) { this.state.tool = toolByKey.id; this.sounds.click(); return; }
    if (key === ' ') { this.state.paused = !this.state.paused; return; }
    if (key === 'g') {
      this.state.world.gravity.y = this.state.world.gravity.y === 0 ? WORLD.gravity : 0;
      return;
    }
    if (key === 'c') { this.loadChallenge(this.challengeId); return; }
    if (key === 't') { this.dropWreckingBall(); return; }
    if (key === 'w') { this.gustOfWind(); return; }
    if (key === 'm') { this.sounds.toggleMute(); return; }
    if (key === 'n') { this.nextChallenge(); return; }
    if (key === 'r') { this.loadChallenge(this.challengeId); return; }
    if (key === 'h') { this.state.showHelp = !this.state.showHelp; }
  }

  // ---- simulation ----

  runSteps(n) {
    for (let i = 0; i < n; i++) this.stepWorld(STEP);
  }

  stepWorld(dt) {
    const world = this.state.world;
    if (this.windTime > 0) {
      this.windTime -= dt;
      world.gravity.x = this.windDir * 320;
      if (this.windTime <= 0) world.gravity.x = 0;
    }
    // Bombs tick down, then go off.
    for (const bomb of [...this.bombs]) {
      if (bomb.removed) continue;
      bomb.userData.fuse -= dt;
      if (bomb.userData.fuse <= 0) this.explodeBomb(bomb);
    }
    world.step(dt);
    // Bodies that fall out of the yard (for example into the bridge gap)
    // are gone for good.
    for (const b of [...world.bodies]) {
      if (!b.removed && !b.static && b.y > 1400) this.removeBody(b);
    }
    // Egg breaks on a hard hit nearby.
    if (this.challengeState.egg) {
      const egg = this.challengeState.egg;
      if (!egg.removed && !egg.cracked) {
        for (const hit of world.impacts) {
          const d = Math.hypot(hit.x - egg.x, hit.y - egg.y);
          if (d < 46 && hit.strength > 0.5) {
            egg.cracked = true;
            this.spawnBurst(egg.x, egg.y, 12, '#e8ddc4');
            break;
          }
        }
      }
    }
    // Effects for every hard impact: dust, sound, shake.
    for (const hit of world.impacts) {
      this.spawnDust(hit.x, hit.y, hit.strength);
      if (!this.shotMode) {
        this.sounds.thud(hit.strength);
        if (hit.strength > 0.6) this.renderer.shake(hit.strength * 8);
      }
    }
    this.updateParticles(dt);
    this.state.time = world.time;
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 300) * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.state.particles = this.particles;
  }

  checkChallenge() {
    if (this.state.banner || this.shotMode) return;
    const result = this.state.challenge.check(this.state.world, this.challengeState);
    if (result.countdown != null) {
      this.state.countdown = result.countdown;
    } else {
      this.state.countdown = null;
    }
    if (result.status === 'won') {
      this.state.banner = { won: true, text: result.text };
      this.state.score += 100;
      this.sounds.win();
      for (let i = 0; i < 60; i++) {
        this.particles.push({
          x: 200 + this.rng() * 880, y: 80 + this.rng() * 120,
          vx: (this.rng() - 0.5) * 60, vy: 30 + this.rng() * 60,
          life: 2, maxLife: 2, size: 4 + this.rng() * 4,
          color: ['#ffd23f', '#d84a4a', '#37b24d', '#4a90d8'][i % 4],
          gravity: 40,
        });
      }
    } else if (result.status === 'lost') {
      this.state.banner = { won: false, text: result.text };
    }
  }

  frame(now) {
    const dtMs = Math.min(100, now - this.lastTime);
    this.lastTime = now;
    if (!this.state.paused) {
      let acc = dtMs / 1000;
      let guard = 0;
      while (acc >= STEP && guard < 12) {
        this.stepWorld(STEP);
        acc -= STEP;
        guard++;
      }
      this.checkChallenge();
    }
    this.renderer.draw(this.state);
    requestAnimationFrame((t) => this.frame(t));
  }
}

// Start the game on the page's canvas.
new Game(document.getElementById('game'));

