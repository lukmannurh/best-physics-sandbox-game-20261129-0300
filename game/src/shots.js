// Tumbleworks — deterministic screenshot scenes. With ?shot=<name> in the
// URL the game builds a fixed scene, runs a fixed number of physics steps
// and renders one frame, so a screenshot is a real render of this game's
// own code and replays exactly.

import { makeBox, makeCircle, makeConstraint } from './physics.js';
import { mulberry32 } from './config.js';

// A small helper: stack a pyramid of crates and planks.
function buildTower(world, cx, baseY, rng) {
  const bodies = [];
  // Crates at the base.
  for (let i = 0; i < 3; i++) {
    const b = makeBox(cx - 70 + i * 70, baseY - 26, 64, 52, 0, 'wood', { userData: { crate: true } });
    world.addBody(b); bodies.push(b);
  }
  // Plank floor, then a second crate row.
  const plank = makeBox(cx, baseY - 60, 240, 14, 0, 'wood');
  world.addBody(plank); bodies.push(plank);
  for (let i = 0; i < 2; i++) {
    const b = makeBox(cx - 40 + i * 80, baseY - 92, 64, 52, 0, 'wood', { userData: { crate: true } });
    world.addBody(b); bodies.push(b);
  }
  const top = makeBox(cx, baseY - 126, 180, 14, 0, 'wood');
  world.addBody(top); bodies.push(top);
  // A leaning plank and a wheel on top, mid-tumble.
  const lean = makeBox(cx + 60, baseY - 170, 120, 14, 0.5, 'wood');
  lean.vx = 40; lean.av = 0.6;
  world.addBody(lean); bodies.push(lean);
  const wheel = makeCircle(cx - 30, baseY - 170, 24, 'metal', { userData: { wheel: true } });
  wheel.vx = -60; wheel.vy = -40;
  world.addBody(wheel); bodies.push(wheel);
  return bodies;
}

export const SHOT_SCENES = {
  // Cover: a tall tower mid-collapse, balls in the air, a rope bridge and a
  // bomb about to go off — the whole sandbox in one frame.
  cover(game) {
    const rng = mulberry32(7);
    const world = game.state.world;
    buildTower(world, 420, 600, rng);
    buildTower(world, 900, 600, rng);
    // A rope bridge between the towers.
    let prev = null;
    for (let i = 0; i < 6; i++) {
      const plank = makeBox(480 + i * 70, 480, 68, 12, 0, 'wood');
      world.addBody(plank);
      if (prev) {
        world.addConstraint(makeConstraint('rope', prev, { x: 34, y: 0 }, plank, { x: -34, y: 0 }, { maxLen: 8 }));
      }
      prev = plank;
    }
    // Balls flying over the scene.
    for (let i = 0; i < 5; i++) {
      const ball = makeCircle(300 + i * 160, 300 - i * 30, 20, 'rubber');
      ball.vx = (rng() - 0.5) * 260; ball.vy = -120 - rng() * 120;
      world.addBody(ball);
    }
    // A bomb on the left tower, fuse lit.
    const bomb = makeCircle(420, 480, 18, 'metal', { userData: { bomb: true, fuse: 1.2 } });
    world.addBody(bomb);
    game.bombs.push(bomb);
    game.runSteps(95);
    game.spawnBurst(640, 420, 24, '#ffd23f');
    game.state.banner = null;
  },

  // A bridge half built, with the ghost plank preview visible.
  build(game) {
    game.challengeId = 'bridge';
    game.loadChallenge('bridge');
    const world = game.state.world;
    const rng = mulberry32(11);
    // Left side of the bridge, three planks laid.
    for (let i = 0; i < 3; i++) {
      const plank = makeBox(360 + i * 62, 500 - i * 4, 66, 14, -0.06, 'wood');
      world.addBody(plank);
    }
    // Two crates stacked as an anchor on the left cliff.
    const c1 = makeBox(300, 574, 64, 52, 0, 'wood', { userData: { crate: true } });
    const c2 = makeBox(300, 522, 64, 52, 0, 'wood', { userData: { crate: true } });
    world.addBody(c1); world.addBody(c2);
    // A wheel resting on the finished part.
    const wheel = makeCircle(430, 460, 22, 'metal', { userData: { wheel: true } });
    world.addBody(wheel);
    game.state.ghost = { kind: 'plank', x1: 545, y1: 485, x2: 690, y2: 460, label: 'Seret untuk meletakkan papan — panjang & sudut ikut seretan' };
    game.runSteps(40);
  },

  // A tall tower hit by a wrecking ball on a rope, mid-collapse.
  collapse(game) {
    const world = game.state.world;
    const rng = mulberry32(23);
    // A tall stack of crates and planks.
    let y = 600;
    for (let row = 0; row < 5; row++) {
      const w = 220 - row * 24;
      const plank = makeBox(640, y - 8, w, 14, 0, 'wood');
      world.addBody(plank);
      const crate = makeBox(640, y - 42, 60, 52, 0, 'wood', { userData: { crate: true } });
      world.addBody(crate);
      y -= 68;
    }
    // Wrecking ball on a long rope from a high anchor, swinging in.
    // Anchor (250, 90), rope 420: the ball's arc crosses the tower's middle.
    const anchor = { x: 250, y: 90 };
    const ball = makeCircle(500, 300, 34, 'metal', { userData: { wrecking: true } });
    ball.vx = 560; ball.vy = 0;
    world.addBody(ball);
    world.addConstraint(makeConstraint('rope', ball, { x: 0, y: 0 }, null, anchor, { maxLen: 420 }));
    game.runSteps(130);
    game.spawnBurst(600, 420, 18, '#c9a06a');
  },

  // The tower challenge, won: the tower touches the star, confetti falls.
  challenge(game) {
    game.loadChallenge('tower');
    const world = game.state.world;
    // A tidy tower of planks and crates reaching the star at (640, 150).
    const rng = mulberry32(31);
    let y = 600;
    for (let row = 0; row < 7; row++) {
      const w = 210;
      const plank = makeBox(640, y - 8, w, 14, 0, 'wood');
      world.addBody(plank);
      if (row < 6) {
        const crate = makeBox(640, y - 42, 64, 52, 0, 'wood', { userData: { crate: true } });
        world.addBody(crate);
      }
      y -= 66;
    }
    const tip = makeCircle(640, 170, 16, 'rubber');
    world.addBody(tip);
    game.runSteps(100);
    game.state.star.lit = true;
    game.state.banner = { won: true, text: 'Bintang tersentuh! Menara berdiri!' };
    // Confetti over the scene.
    for (let i = 0; i < 40; i++) {
      game.particles.push({
        x: 300 + rng() * 680, y: 60 + rng() * 200,
        vx: (rng() - 0.5) * 40, vy: 20 + rng() * 40,
        life: 2, maxLife: 2, size: 4 + rng() * 4,
        color: ['#ffd23f', '#d84a4a', '#37b24d', '#4a90d8'][i % 4],
        gravity: 30,
      });
    }
  },
};

export function isShotMode() {
  return new URLSearchParams(window.location.search).get('shot');
}
