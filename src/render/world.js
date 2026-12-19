// The backdrop and the bodies: stars, atmospheres, planets and moons, their orbits, and the
// regions where each moon's pull dominates.
import { ctx, W, H, SX, SY, camera } from './view.js';
import { density } from '../engine/physics.js';
import { label } from './paths.js';
import { lcg } from '../lib/math.js';

// Stars drift slowly as the view moves, which gives a sense of speed without real parallax.
const rnd = lcg(12345);
const STARS = [];
for (let i = 0; i < 160; i++) STARS.push({ u: rnd(), v: rnd(), b: 0.3 + 0.7 * rnd(), z: rnd() < 0.15 ? 1.6 : 1 });

// D is the screen's diagonal: the view is turned, so the stars fill a square that size.
// Zoomed out on a very big world (`byScreen`), the view crosses vast distances at high warp; the
// drift then follows how far the view moves on the screen, not in metres, or the stars would race.
export function drawStars(cam, D, byScreen = false) {
  const k = byScreen ? 0.02 * Math.min(1, cam.s) : 0.02;
  for (const st of STARS) {
    const x = (W - D) / 2 + (((st.u * D - cam.x * k) % D) + D) % D;
    const y = (H - D) / 2 + (((st.v * D + cam.y * k) % D) + D) % D;
    ctx.fillStyle = 'rgba(255,255,255,' + st.b + ')';
    ctx.fillRect(x, y, st.z, st.z);
  }
}

export function drawBodies(f, D) {
  const sys = f.system.at(f.t), s = f.cam.s;
  for (const b of sys.bodies) {
    const bx = SX(b.x), by = SY(b.y);
    if (b.orbit) {
      // The orbit round the body it circles, and the region where this body's pull dominates.
      // Either is left out when too small to see.
      const C = b.parent;
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
      if (b.orbit.distance * s > 4 && b.orbit.distance * s < sys.maxRingPx) { ctx.beginPath(); ctx.arc(SX(C.x), SY(C.y), b.orbit.distance * s, 0, 2 * Math.PI); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(200,205,225,.35)'; ctx.setLineDash([2, 6]);
      if (b.soi * s > 6) { ctx.beginPath(); ctx.arc(bx, by, b.soi * s, 0, 2 * Math.PI); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    // Too small to see: a dot and the name.
    if (b.minPx && b.radius * s < b.minPx) { drawDot(b, bx, by); continue; }
    if (b.atmosphere) drawAtmosphere(b, bx, by, s);
    b.art.draw(b, bx, by, s);
    b.art.drawSurface?.(b, bx, by, s, D);
    f.level.drawOnBody?.(f, b);
  }
}

// The haze's opacity follows the same density curve the physics uses. The real edge is
// invisible; a faint floor and a bright rim make it easy to see.
function drawDot(b, bx, by) {
  ctx.fillStyle = b.dot ?? '#fff';
  ctx.beginPath(); ctx.arc(bx, by, b.minPx, 0, 2 * Math.PI); ctx.fill();
  ctx.save(); ctx.translate(bx, by); ctx.rotate(-camera().rot);   // keep the name upright when the view is turned
  label(b.name, b.minPx + 5, 4, 'rgba(255,255,255,.8)');
  ctx.restore();
}

function drawAtmosphere(b, bx, by, s) {
  const atm = b.atmosphere, top = (b.radius + atm.height) * s;
  const grad = ctx.createRadialGradient(bx, by, b.radius * s, bx, by, top);
  for (let i = 0; i <= 10; i++) grad.addColorStop(i / 10, 'rgba(' + atm.tint + ',' + (0.14 + 0.71 * (density(atm, i / 10 * atm.height) / atm.surface)).toFixed(3) + ')');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(bx, by, top, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = atm.rim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(bx, by, top, 0, 2 * Math.PI); ctx.stroke();
}
