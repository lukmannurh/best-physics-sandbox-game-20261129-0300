// Tumbleworks — tiny 2D vector helpers. Plain objects, no allocation tricks
// needed at this body count; clarity wins over micro-optimisation.

export function vec(x = 0, y = 0) { return { x, y }; }
export function add(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
export function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
export function scale(a, s) { return { x: a.x * s, y: a.y * s }; }
export function dot(a, b) { return a.x * b.x + a.y * b.y; }
export function cross(a, b) { return a.x * b.y - a.y * b.x; }
export function length(a) { return Math.hypot(a.x, a.y); }
export function lengthSq(a) { return a.x * a.x + a.y * a.y; }
export function normalize(a) {
  const l = length(a);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
}
export function rotate(a, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}
export function perp(a) { return { x: -a.y, y: a.x }; }
export function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
