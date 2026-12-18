// A planetary system: one primary body fixed at the origin (Earth, or Mars) and any number of
// satellites on circular orbits around it (the Moon, or Phobos and Deimos).
//
// World units are metres, y is up. Each body is plain data:
//   id, name          'moon', 'Moon'
//   groundName        what you hit: 'ground' for Earth, 'Moon' for the Moon
//   radius, mu        size and gravitational parameter (g = mu / r^2)
//   safeLanding       m/s: touching down faster than this is a crash
//   atmosphere        null, or { height, scaleHeight, tint, rim } (see physics.js)
//   orbit             satellites only: { distance, phase } (radians at t = 0)
//   art               { draw(body, sx, sy, s), drawSurface?(body, sx, sy, s, D) }
// The system adds x, y, vx, vy (where the body is now) and, for satellites, soi: the radius
// inside which its pull dominates.

export function createSystem({ primary, satellites = [], escapeRadius }) {
  Object.assign(primary, { x: 0, y: 0, vx: 0, vy: 0 });
  for (const b of satellites) {
    const o = b.orbit, d = o.distance;
    o.w = Math.sqrt(primary.mu / (d * d * d));          // angular speed, rad/s
    b.soi = d * Math.pow(b.mu / primary.mu, 0.4);
    Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0 });
  }
  const R = primary.radius;
  const sys = {
    primary,
    satellites,
    bodies: [primary, ...satellites],
    escapeRadius,                                        // paths reaching this far have escaped
    predK: 0.05 * Math.sqrt(primary.mu / (R * R * R)),  // step size for path prediction
    // Move the satellites to where they are at time t.
    at(t) {
      for (const b of satellites) {
        const o = b.orbit, a = o.phase + o.w * t;
        b.x = o.distance * Math.cos(a); b.y = o.distance * Math.sin(a);
        b.vx = -o.w * b.y; b.vy = o.w * b.x;
      }
      return sys;
    },
    body: id => sys.bodies.find(b => b.id === id),
    // The body whose pull dominates at (x, y): a satellite when inside its sphere, else the primary.
    near(x, y) {
      for (const b of satellites) if (Math.hypot(x - b.x, y - b.y) < b.soi) return b;
      return primary;
    },
  };
  return sys;
}
