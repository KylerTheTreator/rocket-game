// Coasting "on rails": at high warp, a craft on a safe orbit round one body follows that body's
// exact ellipse instead of being stepped through every pull. Waiting in orbit then costs nothing,
// however fast time goes. flight.js uses it only when asked for more warp than stepping allows,
// so at ordinary warps every pull (and the slow wobble of the tides) is still there.
//
// Safe means: round a satellite (not the primary), bound, clear of the ground and the air, and
// small enough that nothing else matters much: well inside the body's Hill radius (the parent's
// tide is then a few per cent of the body's pull at most) and clear of its own moons.

const RAILS_HILL = 0.3;        // the far point must be within this share of the Hill radius
const MOON_CLEARANCE = 1.5;    // and this many of a moon's spheres of influence short of its orbit
const GROUND_CLEARANCE = 5;    // m: the near point must be this far above the top of the air

// The body o (with half-length half) can coast round on rails, with the orbit's period (s), or null.
export function railsOrbit(sys, o, half) {
  const b = sys.near(o.x, o.y);
  if (b === sys.primary) return null;
  const rx = o.x - b.x, ry = o.y - b.y, vx = o.vx - b.vx, vy = o.vy - b.vy;
  const r = Math.hypot(rx, ry), energy = (vx * vx + vy * vy) / 2 - b.mu / r;
  if (energy >= 0) return null;
  const a = -b.mu / (2 * energy), hm = rx * vy - ry * vx;
  const e = Math.sqrt(Math.max(0, 1 - hm * hm / (b.mu * a)));
  if (a * (1 - e) < b.radius + (b.atmosphere ? b.atmosphere.height : 0) + half + GROUND_CLEARANCE) return null;
  const far = a * (1 + e);
  if (far > RAILS_HILL * b.hill) return null;
  for (const m of sys.satellites) {
    if (m.parent === b && far > m.orbit.distance - MOON_CLEARANCE * m.soi) return null;
  }
  return { body: b, period: 2 * Math.PI * Math.sqrt(a * a * a / b.mu) };
}

// Move s = { x, y, vx, vy }, relative to a body of pull mu, on along its ellipse for dt seconds.
export function coast(s, mu, dt) {
  const rx = s.x, ry = s.y, vx = s.vx, vy = s.vy;
  const r0 = Math.hypot(rx, ry), a = 1 / (2 / r0 - (vx * vx + vy * vy) / mu);
  const n = Math.sqrt(mu / (a * a * a)), sa = Math.sqrt(a);
  // e cos E0 and e sin E0, from where the craft is now: this form needs no periapsis, so a
  // circle (where there is none) is no trouble.
  const ec = 1 - r0 / a, es = (rx * vx + ry * vy) / Math.sqrt(mu) / sa;
  // Only the part of dt past whole orbits matters.
  const M = (n * dt) % (2 * Math.PI), t = M / n;
  // Kepler's equation for the change in eccentric anomaly, by Newton's method.
  let x = M;
  for (let i = 0; i < 30; i++) {
    const sn = Math.sin(x), c = Math.cos(x);
    const dx = (x - ec * sn + es * (1 - c) - M) / (1 - ec * c + es * sn);
    x -= dx;
    if (Math.abs(dx) < 1e-13) break;
  }
  const sn = Math.sin(x), c = Math.cos(x), r = a * (1 - ec * c + es * sn);
  const F = 1 - a / r0 * (1 - c), G = t + (sn - x) / n;
  const Fd = -Math.sqrt(mu * a) / (r * r0) * sn, Gd = 1 - a / r * (1 - c);
  s.x = F * rx + G * vx; s.y = F * ry + G * vy;
  s.vx = Fd * rx + Gd * vx; s.vy = Fd * ry + Gd * vy;
}
