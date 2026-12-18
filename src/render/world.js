// The backdrop and the bodies: stars, atmospheres, planets and moons, their orbits, and the
// regions where each moon's pull dominates.
import { ctx, W, H, SX, SY } from './view.js';
import { density } from '../engine/physics.js';
import { lcg } from '../lib/math.js';

// Stars drift slowly as the view moves, which gives a sense of speed without real parallax.
const rnd = lcg(12345);
const STARS = [];
for (let i = 0; i < 160; i++) STARS.push({ u: rnd(), v: rnd(), b: 0.3 + 0.7 * rnd(), z: rnd() < 0.15 ? 1.6 : 1 });

// D is the screen's diagonal: the view is turned, so the stars fill a square that size.
export function drawStars(cam, D) {
  for (const st of STARS) {
    const x = (W - D) / 2 + (((st.u * D - cam.x * 0.02) % D) + D) % D;
    const y = (H - D) / 2 + (((st.v * D + cam.y * 0.02) % D) + D) % D;
    ctx.fillStyle = 'rgba(255,255,255,' + st.b + ')';
    ctx.fillRect(x, y, st.z, st.z);
  }
}

export function drawBodies(f, D) {
  const sys = f.system.at(f.t), s = f.cam.s, P = sys.primary;
  for (const b of sys.bodies) {
    const bx = SX(b.x), by = SY(b.y);
    if (b.orbit) {
      // The orbit, and the region where the body's pull dominates.
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(SX(P.x), SY(P.y), b.orbit.distance * s, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,205,225,.35)'; ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.arc(bx, by, b.soi * s, 0, 2 * Math.PI); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (b.atmosphere) drawAtmosphere(b, bx, by, s);
    b.art.draw(b, bx, by, s);
    b.art.drawSurface?.(b, bx, by, s, D);
    f.level.drawOnBody?.(f, b);
  }
}

// The haze's opacity follows the same density curve the physics uses. The real edge is
// invisible; a faint floor and a bright rim make it easy to see.
function drawAtmosphere(b, bx, by, s) {
  const atm = b.atmosphere, top = (b.radius + atm.height) * s;
  const grad = ctx.createRadialGradient(bx, by, b.radius * s, bx, by, top);
  for (let i = 0; i <= 10; i++) grad.addColorStop(i / 10, 'rgba(' + atm.tint + ',' + (0.14 + 0.71 * density(atm, i / 10 * atm.height)).toFixed(3) + ')');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(bx, by, top, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = atm.rim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(bx, by, top, 0, 2 * Math.PI); ctx.stroke();
}
