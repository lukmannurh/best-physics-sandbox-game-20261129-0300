// Tumbleworks — challenges: goals beyond free play. Each challenge sets up
// its own static scenery and decides when the player has won or lost.

import { makeBox, makeCircle } from './physics.js';
import { WORLD } from './config.js';

// A star is a sensor zone: any dynamic body touching it counts.
export function makeStarZone(x, y, r = 34) {
  return { x, y, r, lit: false, litTime: 0 };
}

export function pointInStarZone(body, star) {
  const dx = body.x - star.x, dy = body.y - star.y;
  const reach = star.r + (body.kind === 'circle' ? body.r : Math.max(body.w, body.h) / 2);
  return dx * dx + dy * dy < reach * reach;
}

export const CHALLENGES = [
  {
    id: 'sandbox',
    name: 'Pasir Bebas',
    goal: 'Bangun apa saja. Runtuhkan, lalu bangun lagi yang lebih baik.',
    setup(world) {
      // Flat ground, nothing else: pure free play.
      return { star: null };
    },
    check() { return { status: 'playing' }; },
  },
  {
    id: 'tower',
    name: 'Menara Bintang',
    goal: 'Bangun menara dari tanah sampai menyentuh bintang di atas.',
    setup(world) {
      const star = makeStarZone(640, 150);
      // Two low ledges to rest planks on, left and right of centre.
      world.addBody(makeBox(430, 580, 90, 26, 0, 'stone', { static: true }));
      world.addBody(makeBox(850, 580, 90, 26, 0, 'stone', { static: true }));
      return { star };
    },
    check(world, state) {
      if (!state.star) return { status: 'playing' };
      let touching = false;
      for (const b of world.bodies) {
        if (!b.static && !b.removed && pointInStarZone(b, state.star)) { touching = true; break; }
      }
      if (touching) {
        state.star.litTime += 1 / 60;
        if (state.star.litTime > 1) return { status: 'won', text: 'Bintang tersentuh! Menara berdiri!' };
      } else {
        state.star.litTime = 0;
      }
      return { status: 'playing' };
    },
  },
  {
    id: 'bridge',
    name: 'Jembatan Jurang',
    goal: 'Bentangkan jembatan di atas jurang, lalu gelindingkan bola ke seberang.',
    setup(world) {
      // The ground has a gap in the middle for this challenge; main.js
      // rebuilds the floor accordingly. Ball spawns on the left cliff.
      const ball = makeCircle(170, 500, 22, 'rubber');
      world.addBody(ball);
      const flag = { x: 1150, y: 540, r: 60 };
      return { star: null, ball, flag };
    },
    check(world, state) {
      if (!state.ball) return { status: 'playing' };
      if (state.ball.removed) return { status: 'lost', text: 'Bola jatuh ke jurang. Coba lagi!' };
      const dx = state.ball.x - state.flag.x;
      const dy = state.ball.y - state.flag.y;
      if (dx * dx + dy * dy < state.flag.r * state.flag.r) {
        return { status: 'won', text: 'Bola sampai di seberang! Jembatan kuat!' };
      }
      return { status: 'playing' };
    },
  },
  {
    id: 'egg',
    name: 'Lindungi Telur',
    goal: 'Bangun pelindung di atas telur sebelum palu besi jatuh.',
    setup(world) {
      const egg = makeCircle(640, 552, 20, 'glass', { userData: { egg: true } });
      world.addBody(egg);
      const pedestal = makeBox(640, 588, 110, 24, 0, 'stone', { static: true });
      world.addBody(pedestal);
      // The hammer waits above, held in the air until the drop timer fires.
      const hammer = makeBox(640, 120, 130, 34, 0, 'metal', { userData: { hammer: true } });
      hammer.held = true;
      world.addBody(hammer);
      return { star: null, egg, hammer, dropAt: 6, dropped: false };
    },
    check(world, state) {
      if (!state.dropped && world.time >= state.dropAt) {
        state.dropped = true;
        // Release the hammer: it now falls under gravity.
        state.hammer.held = false;
        state.hammer.vy = 0;
      }
      if (!state.dropped) return { status: 'playing', countdown: Math.ceil(state.dropAt - world.time) };
      if (state.egg.removed || state.egg.cracked) {
        return { status: 'lost', text: 'Telur pecah! Perisai kurang kuat.' };
      }
      // Survived 5 seconds after the drop: the player wins.
      if (world.time > state.dropAt + 5) {
        return { status: 'won', text: 'Telur selamat! Perisai menahan palu!' };
      }
      return { status: 'playing' };
    },
  },
];

export function getChallenge(id) {
  return CHALLENGES.find((c) => c.id === id) || CHALLENGES[0];
}
