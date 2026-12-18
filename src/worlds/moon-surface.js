// The Moon's face (craters) and the boulders lying on its surface, which a lander must not
// put a foot on.
import { ctx, W, H } from '../render/view.js';
import { lcg, wrapAngle } from '../lib/math.js';

// Craters, as fractions of the radius from the centre.
const rndC = lcg(2388333668);
const CRATERS = [];
for (let i = 0; i < 14; i++) CRATERS.push({ a: rndC() * 2 * Math.PI, d: 0.9 * Math.sqrt(rndC()), r: 14 + 40 * rndC() });

// Boulders lie in clusters all round the Moon, with clear ground between them. Each has an
// angle round the Moon, a size r in metres, and a lumpy outline. The top of the Moon (where the
// Return from the Moon mission starts) is kept clear.
export function makeBoulders(radius) {
  const br = lcg(777), boulders = [];
  for (let c = 0; c < 35; c++) {
    const ca = br() * 2 * Math.PI, n = 2 + Math.floor(br() * 6), spread = 6 + br() * 14;
    for (let i = 0; i < n; i++) {
      const a = ca + (br() - 0.5) * 2 * spread / radius, big = br();
      const r = big < 0.55 ? 0.5 + br() * 0.9 : big < 0.85 ? 1.3 + br() * 1.2 : 2.4 + br() * 1.2;
      const da = wrapAngle(a - Math.PI / 2);
      if (Math.abs(da) * radius < 14 + r) continue;
      const pts = [], m = 7 + Math.floor(br() * 4);
      for (let k = 0; k < m; k++) pts.push([k / m * 2 * Math.PI + br() * 0.4, 0.72 + 0.28 * br()]);
      boulders.push({ a, r, sq: 0.6 + 0.3 * br(), pts });
    }
  }
  return boulders;
}

// A boulder under a footprint of half-width halfW at angle a round the body, if there is one.
export function boulderUnder(body, a, halfW) {
  for (const b of body.boulders) {
    const d = wrapAngle(b.a - a) * body.radius;
    if (Math.abs(d) < halfW + b.r * 0.8) return b;
  }
  return null;
}

// The disc and its craters, centred at (sx, sy) on screen, s pixels per metre.
export function drawMoon(body, sx, sy, s) {
  const R = body.radius;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, Math.max(R * s, 2.5), 0, 2 * Math.PI);
  ctx.fillStyle = '#b9bcc4'; ctx.fill(); ctx.clip();
  ctx.fillStyle = '#989ba5';
  for (const c of CRATERS) {
    ctx.beginPath();
    ctx.arc(sx + Math.cos(c.a) * c.d * R * s, sy - Math.sin(c.a) * c.d * R * s, c.r * s, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

// Soft, rounded boulders lit from the upper left, sunk a little into the dust. Only drawn close
// in, and only the ones on screen (D is the screen's diagonal).
export function drawBoulders(body, sx, sy, s, D) {
  if (s <= 0.6) return;
  const R = body.radius;
  for (const b of body.boulders) {
    const c = Math.cos(b.a), sn = Math.sin(b.a), px = sx + c * R * s, py = sy - sn * R * s;
    if (Math.hypot(px - W / 2, py - H / 2) > D / 2 + b.r * 2 * s) continue;
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 2 - b.a); ctx.scale(s, s);
    ctx.beginPath(); ctx.rect(-4 * b.r, -4 * b.r, 8 * b.r, 4 * b.r); ctx.clip();   // nothing below the ground
    const p = b.pts.map(([t, m]) => [Math.cos(t) * b.r * m, -Math.sin(t) * b.r * m * b.sq - b.r * b.sq * 0.55]), n = p.length;
    ctx.fillStyle = '#8a8d96'; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const q = p[(i + 1) % n], u = p[(i + 2) % n];
      if (i === 0) ctx.moveTo((p[0][0] + q[0]) / 2, (p[0][1] + q[1]) / 2);
      ctx.quadraticCurveTo(q[0], q[1], (q[0] + u[0]) / 2, (q[1] + u[1]) / 2);
    }
    ctx.closePath(); ctx.fill(); ctx.clip();
    ctx.fillStyle = '#a6a9b2'; ctx.beginPath(); ctx.ellipse(-b.r * 0.3, -b.r * b.sq * 1.1, b.r * 0.75, b.r * b.sq * 0.6, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#737680'; ctx.fillRect(-b.r * 1.2, -b.r * 0.12, b.r * 2.4, b.r * 0.2);
    ctx.restore();
  }
}
