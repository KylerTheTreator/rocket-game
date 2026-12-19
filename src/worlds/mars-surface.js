// How Mars looks: rusty sand with darker plains, a pale cap at the top and a few craters.
import { ctx } from '../render/view.js';
import { lcg } from '../lib/math.js';

// Dark plains and craters, as fractions of the radius from the centre. Their own seed.
const rnd = lcg(4242);
const PLAINS = [], CRATERS = [];
for (let i = 0; i < 7; i++) PLAINS.push({ a: rnd() * 2 * Math.PI, d: 0.85 * Math.sqrt(rnd()), r: 0.18 + 0.22 * rnd(), sq: 0.5 + 0.4 * rnd(), t: rnd() * Math.PI });
for (let i = 0; i < 10; i++) CRATERS.push({ a: rnd() * 2 * Math.PI, d: 0.9 * Math.sqrt(rnd()), r: 0.03 + 0.07 * rnd() });

export const MARS_SAND = '#c2623a';

// The disc centred at (sx, sy) on screen, s pixels per metre.
export function drawMars(body, sx, sy, s) {
  const R = Math.max(body.radius * s, 2.5);
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, R, 0, 2 * Math.PI);
  ctx.fillStyle = MARS_SAND; ctx.fill(); ctx.clip();
  ctx.fillStyle = '#8f4528';
  for (const p of PLAINS) {
    ctx.beginPath();
    ctx.ellipse(sx + Math.cos(p.a) * p.d * R, sy - Math.sin(p.a) * p.d * R, p.r * R, p.r * R * p.sq, p.t, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = '#a9532f';
  for (const c of CRATERS) {
    ctx.beginPath(); ctx.arc(sx + Math.cos(c.a) * c.d * R, sy - Math.sin(c.a) * c.d * R, c.r * R, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.fillStyle = '#f0e6dc';                                   // the pale cap at the top
  ctx.beginPath(); ctx.ellipse(sx, sy - R * 0.98, R * 0.42, R * 0.2, 0, 0, 2 * Math.PI); ctx.fill();
  ctx.restore();
}
