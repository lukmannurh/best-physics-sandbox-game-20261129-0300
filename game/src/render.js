// Tumbleworks — everything the player sees, drawn on one canvas: the sky,
// the ground, every body with its material look, ropes, particles, the build
// toolbar, the top bar and the win/lose banners.

import { WORLD, MATERIALS, TOOLS } from './config.js';
import { boxVertices } from './physics.js';

export const TOOLBAR_H = 64;
export const TOPBAR_H = 46;

const TOOL_W = 96;
const TOOLBAR_Y = WORLD.height - TOOLBAR_H;

export function toolbarHit(x, y) {
  if (y >= TOOLBAR_Y && y < WORLD.height) {
    const idx = Math.floor(x / TOOL_W);
    if (idx >= 0 && idx < TOOLS.length) return { type: 'tool', id: TOOLS[idx].id };
    // Action buttons on the right side of the toolbar.
    const actions = ['drop', 'wind', 'clear'];
    const ax = WORLD.width - actions.length * 92;
    if (x >= ax) {
      const aIdx = Math.floor((x - ax) / 92);
      if (aIdx >= 0 && aIdx < actions.length) return { type: 'action', id: actions[aIdx] };
    }
  }
  if (y >= 0 && y < TOPBAR_H) {
    // Top-right buttons: pause, sound, help, challenge.
    const buttons = ['pause', 'sound', 'help', 'challenge'];
    const bx = WORLD.width - buttons.length * 46;
    if (x >= bx) {
      const bIdx = Math.floor((x - bx) / 46);
      if (bIdx >= 0 && bIdx < buttons.length) return { type: 'top', id: buttons[bIdx] };
    }
  }
  return null;
}

function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shakeMag = 0;
    this.clouds = [
      { x: 120, y: 90, s: 1.0 }, { x: 480, y: 60, s: 0.7 },
      { x: 820, y: 110, s: 1.2 }, { x: 1120, y: 70, s: 0.8 },
    ];
  }

  shake(mag) { this.shakeMag = Math.max(this.shakeMag, mag); }

  draw(state) {
    const ctx = this.ctx;
    const W = WORLD.width, H = WORLD.height;
    ctx.save();
    if (this.shakeMag > 0.3) {
      ctx.translate((Math.random() - 0.5) * this.shakeMag, (Math.random() - 0.5) * this.shakeMag);
      this.shakeMag *= 0.88;
    } else {
      this.shakeMag = 0;
    }
    this.drawSky(ctx, W, H, state);
    this.drawGround(ctx, W, H, state);
    if (state.star) this.drawStar(ctx, state.star, state.time);
    if (state.flag) this.drawFlag(ctx, state.flag, state.time);
    for (const c of state.world.constraints) this.drawConstraint(ctx, c);
    for (const b of state.world.bodies) {
      if (!b.removed) this.drawBody(ctx, b, state);
    }
    this.drawParticles(ctx, state.particles);
    if (state.ghost) this.drawGhost(ctx, state.ghost);
    this.drawTopBar(ctx, state);
    this.drawToolbar(ctx, state);
    if (state.showHelp) this.drawHelp(ctx);
    if (state.banner) this.drawBanner(ctx, state.banner);
    if (state.countdown != null) this.drawCountdown(ctx, state.countdown);
    ctx.restore();
  }

  drawSky(ctx, W, H, state) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7ec8f2');
    g.addColorStop(0.55, '#bfe6f7');
    g.addColorStop(1, '#ffe8b3');
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    // Sun.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(1080, 100, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.25)';
    ctx.beginPath(); ctx.arc(1080, 100, 62, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const c of this.clouds) {
      const cx = ((c.x + state.time * 6) % (W + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 46 * c.s, 18 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * c.s, c.y + 6, 32 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 32 * c.s, c.y + 7, 28 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#8fc98a';
    ctx.beginPath();
    ctx.moveTo(-20, 560);
    for (let x = 0; x <= W + 20; x += 40) {
      ctx.lineTo(x, 540 + Math.sin(x * 0.006 + 1.2) * 26);
    }
    ctx.lineTo(W + 20, 720); ctx.lineTo(-20, 720); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6db368';
    ctx.beginPath();
    ctx.moveTo(-20, 600);
    for (let x = 0; x <= W + 20; x += 40) {
      ctx.lineTo(x, 590 + Math.sin(x * 0.009 + 4.0) * 20);
    }
    ctx.lineTo(W + 20, 720); ctx.lineTo(-20, 720); ctx.closePath(); ctx.fill();
  }

  drawGround(ctx, W, H, state) {
    const gy = WORLD.groundY;
    ctx.fillStyle = '#7a5230';
    if (state.gap) {
      // Bridge challenge: two cliffs with a gap between them.
      ctx.fillRect(-20, gy, state.gap.x0 + 20, H - gy + 20);
      ctx.fillRect(state.gap.x1, gy, W - state.gap.x1 + 20, H - gy + 20);
    } else {
      ctx.fillRect(-20, gy, W + 40, H - gy + 20);
    }
    ctx.fillStyle = '#5da24a';
    if (state.gap) {
      ctx.fillRect(-20, gy, state.gap.x0 + 20, 12);
      ctx.fillRect(state.gap.x1, gy, W - state.gap.x1 + 20, 12);
    } else {
      ctx.fillRect(-20, gy, W + 40, 12);
    }
    // Dirt speckles.
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = 20; x < W; x += 57) {
      ctx.fillRect(x, gy + 22, 10, 5);
      ctx.fillRect(x + 28, gy + 38, 8, 4);
    }
  }

  drawStar(ctx, star, time) {
    const pulse = 1 + Math.sin(time * 3) * 0.08;
    ctx.save();
    ctx.translate(star.x, star.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255, 210, 63, 0.3)';
    ctx.beginPath(); ctx.arc(0, 0, star.r + 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 2;
    starPath(ctx, 0, 0, star.r);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawFlag(ctx, flag, time) {
    ctx.save();
    ctx.translate(flag.x, flag.y);
    ctx.strokeStyle = '#5b4636';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(0, -60); ctx.stroke();
    const wave = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#37b24d';
    ctx.beginPath();
    ctx.moveTo(0, -60);
    ctx.quadraticCurveTo(28, -58 + wave, 52, -48 + wave);
    ctx.quadraticCurveTo(28, -40 + wave, 0, -34);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawBody(ctx, b, state) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const mat = MATERIALS[b.material] || MATERIALS.wood;
    if (b.kind === 'circle') {
      this.drawCircleBody(ctx, b, mat, state);
    } else {
      this.drawBoxBody(ctx, b, mat, state);
    }
    ctx.restore();
    // Pin markers sit in world space, on top of the body.
    if (b.pinned) {
      ctx.fillStyle = '#333';
      ctx.beginPath(); ctx.arc(b.pinned.x, b.pinned.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ddd';
      ctx.beginPath(); ctx.arc(b.pinned.x - 1.5, b.pinned.y - 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawCircleBody(ctx, b, mat, state) {
    const r = b.r;
    if (b.userData.egg) {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#e8ddc4');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.85, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b8a67e'; ctx.lineWidth = 2; ctx.stroke();
      if (b.cracked) {
        ctx.strokeStyle = '#7a6a4a';
        ctx.beginPath();
        ctx.moveTo(-6, -14); ctx.lineTo(2, -4); ctx.lineTo(-4, 4); ctx.lineTo(5, 12);
        ctx.stroke();
      }
      return;
    }
    if (b.userData.bomb) {
      ctx.fillStyle = '#22242a';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ff5a3c';
      const flick = 3 + Math.sin(state.time * 20) * 2;
      ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.55, flick, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(Math.max(0, b.userData.fuse ?? 0).toFixed(1), 0, 1);
      return;
    }
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, mat.fill);
    grad.addColorStop(1, mat.edge);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = mat.edge; ctx.lineWidth = 2; ctx.stroke();
    if (b.material === 'rubber') {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
    }
    if (b.userData.wheel) {
      ctx.fillStyle = '#3a3f47';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c9d1d9'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
        ctx.stroke();
      }
    }
  }

  drawBoxBody(ctx, b, mat, state) {
    const hw = b.w / 2, hh = b.h / 2;
    if (b.material === 'glass') {
      ctx.fillStyle = 'rgba(191,230,239,0.75)';
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = mat.edge; ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.moveTo(-hw + 6, -hh + 6); ctx.lineTo(hw - 10, hh - 6); ctx.stroke();
      return;
    }
    const grad = ctx.createLinearGradient(0, -hh, 0, hh);
    grad.addColorStop(0, mat.fill);
    grad.addColorStop(1, mat.edge);
    ctx.fillStyle = grad;
    ctx.fillRect(-hw, -hh, b.w, b.h);
    ctx.strokeStyle = mat.edge; ctx.lineWidth = 2;
    ctx.strokeRect(-hw, -hh, b.w, b.h);
    if (b.material === 'wood') {
      ctx.strokeStyle = 'rgba(122,79,34,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh / 3); ctx.lineTo(hw - 4, -hh / 3);
      ctx.moveTo(-hw + 4, hh / 3); ctx.lineTo(hw - 4, hh / 3);
      ctx.stroke();
      ctx.fillStyle = '#7a4f22';
      ctx.beginPath(); ctx.arc(-hw + 8, 0, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hw - 8, 0, 2, 0, Math.PI * 2); ctx.fill();
    }
    if (b.material === 'metal') {
      ctx.fillStyle = '#c9d1d9';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.arc(sx * (hw - 8), -hh + 8, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx * (hw - 8), hh - 8, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (b.userData.crate) {
      ctx.strokeStyle = 'rgba(122,79,34,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh); ctx.lineTo(hw, hh);
      ctx.moveTo(hw, -hh); ctx.lineTo(-hw, hh);
      ctx.stroke();
    }
    if (b.userData.hammer) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PALU', 0, 0);
    }
  }

  drawConstraint(ctx, c) {
    if (c.broken) return;
    const a = c.a;
    const pa = {
      x: a.x + Math.cos(a.angle) * c.aLocal.x - Math.sin(a.angle) * c.aLocal.y,
      y: a.y + Math.sin(a.angle) * c.aLocal.x + Math.cos(a.angle) * c.aLocal.y,
    };
    const pb = c.b ? {
      x: c.b.x + Math.cos(c.b.angle) * c.bLocal.x - Math.sin(c.b.angle) * c.bLocal.y,
      y: c.b.y + Math.sin(c.b.angle) * c.bLocal.x + Math.cos(c.b.angle) * c.bLocal.y,
    } : c.bLocal;
    if (c.type === 'rope') {
      const midX = (pa.x + pb.x) / 2;
      const midY = (pa.y + pb.y) / 2 + 14;
      ctx.strokeStyle = '#8a6d3b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(midX, midY, pb.x, pb.y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#444';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.fillStyle = '#333';
      ctx.beginPath(); ctx.arc(pb.x, pb.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (ghost.kind === 'plank') {
      const dx = ghost.x2 - ghost.x1, dy = ghost.y2 - ghost.y1;
      const len = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      ctx.translate((ghost.x1 + ghost.x2) / 2, (ghost.y1 + ghost.y2) / 2);
      ctx.rotate(angle);
      ctx.fillStyle = '#b07a3e';
      ctx.fillRect(-len / 2, -7, len, 14);
      ctx.strokeRect(-len / 2, -7, len, 14);
    } else if (ghost.kind === 'rect') {
      ctx.fillStyle = '#b07a3e';
      ctx.fillRect(ghost.x1, ghost.y1, ghost.x2 - ghost.x1, ghost.y2 - ghost.y1);
      ctx.strokeRect(ghost.x1, ghost.y1, ghost.x2 - ghost.x1, ghost.y2 - ghost.y1);
    } else {
      ctx.fillStyle = '#d84a4a';
      ctx.beginPath(); ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(ghost.label || '', 12, TOOLBAR_Y - 10);
  }

  drawTopBar(ctx, state) {
    ctx.fillStyle = 'rgba(20, 28, 38, 0.82)';
    ctx.fillRect(0, 0, WORLD.width, TOPBAR_H);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('TUMBLEWORKS', 14, TOPBAR_H / 2 + 1);
    ctx.fillStyle = '#e8f1f8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`${state.challenge.name} — ${state.challenge.goal}`, 200, TOPBAR_H / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfe3ef';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`Benda: ${state.world.bodies.filter((b) => !b.static && !b.removed).length}   Skor: ${state.score}`, WORLD.width - 4 * 46 - 16, TOPBAR_H / 2 + 1);
    const states = [state.paused ? '▶' : 'II', state.sounds.muted ? '✕' : '♪', '?', '★'];
    for (let i = 0; i < 4; i++) {
      const x = WORLD.width - (4 - i) * 46;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 4, 6, 38, TOPBAR_H - 12);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(states[i], x + 23, TOPBAR_H / 2 + 1);
    }
  }

  drawToolbar(ctx, state) {
    ctx.fillStyle = 'rgba(20, 28, 38, 0.88)';
    ctx.fillRect(0, TOOLBAR_Y, WORLD.width, TOOLBAR_H);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, TOOLBAR_Y, WORLD.width, 2);
    TOOLS.forEach((tool, i) => {
      const x = i * TOOL_W;
      const selected = state.tool === tool.id;
      if (selected) {
        ctx.fillStyle = 'rgba(255,210,63,0.25)';
        ctx.fillRect(x + 3, TOOLBAR_Y + 3, TOOL_W - 6, TOOLBAR_H - 6);
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, TOOLBAR_Y + 3, TOOL_W - 6, TOOLBAR_H - 6);
      }
      this.drawToolIcon(ctx, tool.id, x + TOOL_W / 2, TOOLBAR_Y + 22);
      ctx.fillStyle = selected ? '#ffd23f' : '#e8f1f8';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tool.label, x + TOOL_W / 2, TOOLBAR_Y + 46);
      ctx.fillStyle = '#9fb4c4';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(tool.key, x + TOOL_W - 12, TOOLBAR_Y + 12);
    });
    const actions = [
      { id: 'drop', label: 'Jatuhkan' },
      { id: 'wind', label: 'Angin' },
      { id: 'clear', label: 'Bersihkan' },
    ];
    actions.forEach((a, i) => {
      const x = WORLD.width - (actions.length - i) * 92;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 4, TOOLBAR_Y + 6, 84, TOOLBAR_H - 12);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(a.label, x + 46, TOOLBAR_Y + TOOLBAR_H / 2);
    });
  }

  drawToolIcon(ctx, id, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineWidth = 2;
    switch (id) {
      case 'grab':
        ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(7, -7); ctx.stroke();
        break;
      case 'plank':
        ctx.fillStyle = '#b07a3e';
        ctx.rotate(-0.5);
        ctx.fillRect(-14, -4, 28, 8);
        ctx.strokeStyle = '#7a4f22'; ctx.strokeRect(-14, -4, 28, 8);
        break;
      case 'crate':
        ctx.fillStyle = '#b07a3e';
        ctx.fillRect(-9, -9, 18, 18);
        ctx.strokeStyle = '#7a4f22'; ctx.strokeRect(-9, -9, 18, 18);
        ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); ctx.moveTo(9, -9); ctx.lineTo(-9, 9); ctx.stroke();
        break;
      case 'ball':
        ctx.fillStyle = '#d84a4a';
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8f2a2a'; ctx.stroke();
        break;
      case 'wheel':
        ctx.fillStyle = '#3a3f47';
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c9d1d9';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
        break;
      case 'rope':
        ctx.strokeStyle = '#d8c08a';
        ctx.beginPath(); ctx.moveTo(-12, -8); ctx.quadraticCurveTo(0, 8, 12, -8); ctx.stroke();
        break;
      case 'pin':
        ctx.fillStyle = '#ddd';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, 12); ctx.stroke();
        break;
      case 'bomb':
        ctx.fillStyle = '#22242a';
        ctx.beginPath(); ctx.arc(0, 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff5a3c';
        ctx.beginPath(); ctx.arc(6, -7, 3, 0, Math.PI * 2); ctx.fill();
        break;
      case 'erase':
        ctx.strokeStyle = '#ff8a7a';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke();
        break;
      default:
        break;
    }
    ctx.restore();
  }

  drawBanner(ctx, banner) {
    ctx.fillStyle = banner.won ? 'rgba(20, 60, 25, 0.88)' : 'rgba(70, 20, 20, 0.88)';
    const w = 560, h = 110;
    const x = (WORLD.width - w) / 2, y = 170;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = banner.won ? '#7be495' : '#ff8a7a';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(banner.won ? 'TANTANGAN SELESAI!' : 'GAGAL — COBA LAGI', WORLD.width / 2, y + 34);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(banner.text, WORLD.width / 2, y + 70);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#cfe3ef';
    ctx.fillText('Tekan N untuk tantangan berikut  •  R untuk mengulang', WORLD.width / 2, y + 94);
  }

  drawCountdown(ctx, seconds) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`Palu jatuh dalam ${seconds}…`, WORLD.width / 2, 110);
  }

  drawHelp(ctx) {
    const w = 620, h = 330;
    const x = (WORLD.width - w) / 2, y = 130;
    ctx.fillStyle = 'rgba(15, 22, 30, 0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Cara Bermain', x + 20, y + 30);
    const lines = [
      '1–9  Pilih alat di toolbar bawah',
      'Seret mouse  Letakkan papan (panjang & sudut ikut seretan)',
      'Klik  Letakkan peti / bola / roda / bom',
      'Seret benda  Pegang & lempar benda (alat Pegang)',
      'Tali  Klik dua benda untuk mengikatnya',
      'Paku  Klik benda untuk memakunya ke dunia',
      'Spasi  Jeda / lanjut simulasi      G  Gravitasi on/off',
      'T  Jatuhkan bola penghancur      W  Hembusan angin',
      'C  Bersihkan semua benda      M  Suara on/off',
      'N  Tantangan berikut      R  Ulangi tantangan',
      'H  Tutup bantuan ini',
    ];
    ctx.fillStyle = '#e8f1f8';
    ctx.font = '15px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, x + 20, y + 62 + i * 24));
  }
}
