// How the Sun looks: a warm disc with a few darker spots and a soft glow round it.
import { ctx } from '../render/view.js';
import { lcg } from '../lib/math.js';

// Spots as fractions of the radius from the centre. Their own seed, so adding scenery elsewhere
// never moves them.
const rnd = lcg(90210);
const SPOTS = [];
for (let i = 0; i < 9; i++) SPOTS.push({ a: rnd() * 2 * Math.PI, d: 0.8 * Math.sqrt(rnd()), r: 0.04 + 0.08 * rnd() });

// The disc centred at (sx, sy) on screen, s pixels per metre.
export function drawSun(body, sx, sy, s) {
  const R = Math.max(body.radius * s, 2.5);
  const glow = ctx.createRadialGradient(sx, sy, R * 0.9, sx, sy, R * 2.6);
  glow.addColorStop(0, 'rgba(255,200,80,.45)'); glow.addColorStop(1, 'rgba(255,170,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(sx, sy, R * 2.6, 0, 2 * Math.PI); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, R, 0, 2 * Math.PI);
  ctx.fillStyle = '#ffc93c'; ctx.fill(); ctx.clip();
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(sx - R * 0.15, sy - R * 0.15, R * 0.7, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = '#e8a21e';
  for (const p of SPOTS) {
    ctx.beginPath(); ctx.arc(sx + Math.cos(p.a) * p.d * R, sy - Math.sin(p.a) * p.d * R, p.r * R, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.restore();
}
