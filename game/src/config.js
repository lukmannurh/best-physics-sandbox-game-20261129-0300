// Tumbleworks — configuration: world size, materials, tools and challenges.
// Every number here is a gameplay decision for this game only.

export const WORLD = {
  width: 1280,
  height: 720,
  gravity: 980,
  groundY: 600,
  maxBodies: 220,
  maxParticles: 420,
};

// Materials: density (mass per px^2), surface friction, bounciness, look.
export const MATERIALS = {
  wood:   { density: 0.0011, friction: 0.55, restitution: 0.08, fill: '#b07a3e', edge: '#7a4f22', label: 'Kayu' },
  metal:  { density: 0.0021, friction: 0.32, restitution: 0.18, fill: '#8d99a8', edge: '#525d6b', label: 'Besi' },
  rubber: { density: 0.0009, friction: 0.95, restitution: 0.78, fill: '#d84a4a', edge: '#8f2a2a', label: 'Karet' },
  glass:  { density: 0.0009, friction: 0.18, restitution: 0.12, fill: '#bfe6ef', edge: '#6fa8b8', label: 'Kaca' },
  stone:  { density: 0.0026, friction: 0.7,  restitution: 0.02, fill: '#9a938a', edge: '#5f5952', label: 'Batu' },
};

// Build tools, in toolbar order. `key` selects the tool on the keyboard.
export const TOOLS = [
  { id: 'grab',   key: '1', label: 'Pegang',   hint: 'Seret benda, lempar' },
  { id: 'plank',  key: '2', label: 'Papan',    hint: 'Seret untuk panjang & sudut' },
  { id: 'crate',  key: '3', label: 'Peti',     hint: 'Klik untuk letakkan peti' },
  { id: 'ball',   key: '4', label: 'Bola',     hint: 'Klik untuk jatuhkan bola' },
  { id: 'wheel',  key: '5', label: 'Roda',     hint: 'Klik untuk letakkan roda' },
  { id: 'rope',   key: '6', label: 'Tali',     hint: 'Klik dua benda untuk mengikat' },
  { id: 'pin',    key: '7', label: 'Paku',     hint: 'Klik benda untuk memaku ke dunia' },
  { id: 'bomb',   key: '8', label: 'Bom',      hint: 'Klik untuk pasang, meledak 1,5 dtk' },
  { id: 'erase',  key: '9', label: 'Hapus',    hint: 'Klik benda untuk menghapus' },
];

// Deterministic random source, so screenshot scenes replay exactly.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
