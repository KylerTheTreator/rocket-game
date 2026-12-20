// A planetary system: one primary body fixed at the origin (Earth, or the Sun) and any number of
// satellites on circular orbits (the Moon round Earth, or Earth and Mars round the Sun).
//
// World units are metres, y is up. Each body is plain data:
//   id, name          'moon', 'Moon'
//   groundName        what you hit: 'ground' for Earth, 'Moon' for the Moon
//   radius, mu        size and gravitational parameter (g = mu / r^2)
//   safeLanding       m/s: touching down faster than this is a crash
//   atmosphere        null, or { height, scaleHeight, surface, tint, rim } (see physics.js)
//   orbit             satellites only: { distance, phase, around? } (phase in radians at t = 0).
//                     It circles the primary, or the body named by `around`, which must be listed
//                     before it (the Moon round Earth, in a system where Earth circles the Sun)
//   minPx             optional: drawn as a dot at least this many pixels wide when too small to see
//   art               { draw(body, sx, sy, s), drawSurface?(body, sx, sy, s, D) }
// The system adds x, y, vx, vy (where the body is now) and, for satellites, parent and soi: the
// body it circles and the radius inside which its pull dominates that body's.
//
// Every body pulls on the ship at once (see physics.js). The spheres of influence only decide
// which body's view a path is drawn in and which body the HUD measures from, and, in a world
// with `indirect` set, where the pulls a body's track leaves out are balanced (see physics.js).
// hill is the radius out to which the body can hold on to things against its parent's tide.

export function createSystem({ primary, satellites = [], escapeRadius, predK, maxRingPx = Infinity, indirect = false }) {
  Object.assign(primary, { x: 0, y: 0, vx: 0, vy: 0, parent: null });
  let nested = false;
  for (const b of satellites) {
    const o = b.orbit, d = o.distance;
    const parent = o.around ? [primary, ...satellites].find(p => p.id === o.around) : primary;
    if (!parent) throw new Error(b.id + ' circles ' + o.around + ', which is not in the system (list it first)');
    if (parent !== primary) nested = true;
    b.parent = parent;
    o.w = Math.sqrt(parent.mu / (d * d * d));            // angular speed, rad/s
    b.soi = d * Math.pow(b.mu / parent.mu, 0.4);
    b.hill = d * Math.cbrt(b.mu / (3 * parent.mu));
    Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0 });
  }
  // For each satellite, the bodies its track takes no notice of: all but itself and those it circles.
  if (indirect) {
    for (const b of satellites) {
      const chain = [];
      for (let c = b; c; c = c.parent) chain.push(c);
      b.ignores = [primary, ...satellites].filter(o => !chain.includes(o));
    }
  }
  const R = primary.radius;
  const sys = {
    primary,
    satellites,
    bodies: [primary, ...satellites],
    nested,                                              // some satellite circles another satellite
    indirect,                                            // balance the pulls the tracks leave out (physics.js)
    escapeRadius,                                        // paths reaching this far have escaped
    maxRingPx,                                           // orbits drawn bigger than this on screen are left out (they look like straight lines)
    predK: predK ?? 0.05 * Math.sqrt(primary.mu / (R * R * R)),  // step size for path prediction
    // Move the satellites to where they are at time t.
    at(t) {
      for (const b of satellites) {
        const o = b.orbit, a = o.phase + o.w * t, p = b.parent;
        b.x = p.x + o.distance * Math.cos(a); b.y = p.y + o.distance * Math.sin(a);
        b.vx = p.vx - o.w * (b.y - p.y); b.vy = p.vy + o.w * (b.x - p.x);
      }
      return sys;
    },
    body: id => sys.bodies.find(b => b.id === id),
    // The body whose pull dominates at (x, y): the smallest sphere of influence it is inside
    // (a moon, not the planet the moon circles), else the primary.
    near(x, y) {
      let best = primary, bestSoi = Infinity;
      for (const b of satellites) {
        if (b.soi < bestSoi && Math.hypot(x - b.x, y - b.y) < b.soi) { best = b; bestSoi = b.soi; }
      }
      return best;
    },
  };
  return sys;
}
