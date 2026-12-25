// Gravity, air, integration and ground contact for any planetary system (see system.js).

import { clamp01 } from '../lib/math.js';

export const G0 = 9.81;   // m/s^2: Earth's surface gravity

// How strongly the air slows a craft: slowdown (m/s^2) = DRAG * density * speed^2. It is the same
// for every craft, ship, other craft and dropped part alike (the player's choice: one number to
// tune); only an open parachute has its own, larger one. Set by the speed at which a craft falls
// steadily near Earth's ground: drag then equals its weight.
const FALL_SPEED = 14;    // m/s
export let DRAG = G0 / (FALL_SPEED * FALL_SPEED);
export function setDrag(fallSpeed) { DRAG = G0 / (fallSpeed * fallSpeed); }   // for the test lab

// An atmosphere. height: where it ends. cushion: the depth of the thick layer at the bottom, over which density
// only eases down to `cushionTop` times that at the ground. scaleHeight: above the cushion it falls by a factor e
// every this many metres. tint ('r,g,b' of the haze) and rim (colour of the line at its edge): how it looks.
// surface: the density at the ground compared with Earth's.
// sound: the speed (m/s) from which a craft pushes a hot shock wave ahead of it (see heatFlux); 25 is Earth's.
export function atmosphere({ height, scaleHeight, cushion = 0, cushionTop = 1, tint, rim, surface = 1, sound = 25 }) {
  return { height, scaleHeight, cushion, cushionTop, tint, rim, surface, sound,
           top: cushionTop * Math.exp(-(height - cushion) / scaleHeight) };
}

// Air density at height h, as a fraction of Earth's at the ground: atm.surface at the ground, and
// exactly 0 at the top of the atmosphere.
export function density(atm, h) {
  if (h >= atm.height) return 0;
  h = Math.max(0, h);
  const d = h < atm.cushion ? atm.cushionTop ** (h / atm.cushion)
                            : atm.cushionTop * Math.exp(-(h - atm.cushion) / atm.scaleHeight);
  return (d - atm.top) / (1 - atm.top) * atm.surface;
}

// ---------- heating ----------
// The heat a fast craft takes from the air, by the engineers' rule for real entries (Sutton and
// Graves): flux = K * sqrt(density / nose radius) * speed^3, in W/m^2, all in real units. The planets
// here are shrunk so that every orbital speed, at Earth and at Mars alike, is 1/80 of the real
// one, so speeds are multiplied back by 80 first.
const HEAT_K = 1.74e-4, REAL_SPEED = 80;
// kg/m^3, the air at Earth's ground as the heating sees it. Really it is 1.225. But a craft crosses these small worlds'
// air in a far shorter distance, so here it has to brake far harder for the heat it takes. This lower
// value makes up for that, so that skimming the air to lose speed (aerobraking) works, as it does in reality.
let SEA_LEVEL = 0.025;
export function setHeating(times) { SEA_LEVEL = 0.025 * times * times; }     // for the test lab: 2 is twice the heat
const RADIATE = 0.85 * 5.67e-8;   // W/m^2/K^4: hot skin sheds heat by glowing, this times its temperature^4
export const COLD = 290;          // K: a craft that is not being heated
// The rule is for speeds far above sound. Slower than sound there is no shock wave and no such heat; in between
// it comes in smoothly. In reality things fall at about the speed of sound, so that is what Earth's is here.
export function heatFlux(atm, rho, v, nose = 1) {
  if (v <= atm.sound) return 0;
  const real = v * REAL_SPEED;
  return HEAT_K * Math.sqrt(rho * SEA_LEVEL / nose) * real * real * real * (1 - (atm.sound / v) ** 2);
}
// The skin temperature (K) after `seconds` under a flux, from temperature T.
// skin is how much heat it takes to warm it (J/m^2/K). It heads for the
// temperature at which it glows away as much as it takes in, the slower the thicker the skin.
export function skinTemperature(T, flux, seconds, skin = 3000) {
  const settle = Math.pow(flux / RADIATE + COLD ** 4, 0.25);
  const rate = RADIATE * (settle ** 4 - T ** 4) / skin, step = rate * seconds;
  return step > 0 ? Math.min(settle, T + step) : Math.max(settle, T + step);
}

const NO_AIR = Object.freeze({ body: null, r: 0, rho: 0 });
// The air a craft is in with its centre at (x, y), whatever its length, so that dropping a part does not change it: the body whose atmosphere it is in,
// its distance from that body's centre, and the relative density there.
export function airAt(sys, x, y) {
  for (const b of sys.bodies) {
    if (!b.atmosphere) continue;
    const r = Math.hypot(x - b.x, y - b.y), rho = density(b.atmosphere, r - b.radius);
    if (rho > 0) return { body: b, r, rho };
  }
  return NO_AIR;
}

// How quickly things change round (x, y), in seconds: the shortest of sqrt(d^3 / mu) over the
// bodies, d being the distance to each. Near a planet it is short, far from everything long. The
// time step and the fastest safe time warp follow it.
export function dynamicTime(sys, x, y) {
  let t = Infinity;
  for (const b of sys.bodies) { const d = Math.hypot(x - b.x, y - b.y); t = Math.min(t, Math.sqrt(d * d * d / b.mu)); }
  return t;
}

// Acceleration on a craft at (x, y) moving at (vx, vy): every body's gravity (inverse square),
// air drag (k * density * v^2, against the motion through the air) and thrust (tx, ty).
// k is the drag strength (DRAG, or an open parachute's).
// The result is left in A, to keep the integrator free of allocations.
const A = { x: 0, y: 0 };
function accel(sys, x, y, vx, vy, tx, ty, t, k) {
  sys.at(t);
  const bodies = sys.bodies;
  let ax = 0, ay = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i], dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy), g = -b.mu / (d * d * d);
    ax += g * dx; ay += g * dy;
  }
  if (sys.indirect) { balance(sys, x, y); ax += A.x; ay += A.y; }
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (!b.atmosphere) continue;
    const rvx = vx - b.vx, rvy = vy - b.vy;
    const dr = k * density(b.atmosphere, Math.hypot(x - b.x, y - b.y) - b.radius) * Math.hypot(rvx, rvy);
    ax -= dr * rvx; ay -= dr * rvy;
  }
  A.x = ax + tx; A.y = ay + ty;
}

// The bodies move on fixed tracks, and a planet's track feels only the body it circles: Mars
// takes no notice of Earth. A craft near Mars feels Earth's pull all the same, and that pull,
// with nothing balancing it, would stretch every orbit round Mars until it hit the ground. In
// reality Earth pulls on Mars too, almost as hard. So near a body (inside its sphere of
// influence) take away the pull that the bodies its track ignores have on the body itself:
// only their tide on the craft is left. Just outside the sphere this fades out, so there is no
// sudden change in the pull; past that the craft is back in the plain view of the primary.
// The result is left in A.
const BALANCE_EDGE = 1.3;   // the fade ends at this many sphere-of-influence radii
function balance(sys, x, y) {
  let host = null, best = Infinity;
  for (const b of sys.satellites) {
    if (b.soi < best && Math.hypot(x - b.x, y - b.y) < b.soi * BALANCE_EDGE) { host = b; best = b.soi; }
  }
  A.x = 0; A.y = 0;
  if (!host) return;
  const w = clamp01((BALANCE_EDGE - Math.hypot(x - host.x, y - host.y) / host.soi) / (BALANCE_EDGE - 1));
  pullsOn(host, w);
  if (host.parent !== sys.primary) pullsOn(host.parent, 1 - w);
}
// Add, weighted, minus the pull on body h of every body its track ignores.
function pullsOn(h, weight) {
  if (weight <= 0) return;
  for (const b of h.ignores) {
    const dx = h.x - b.x, dy = h.y - b.y, d = Math.hypot(dx, dy), g = weight * b.mu / (d * d * d);
    A.x += g * dx; A.y += g * dy;
  }
}

// One fourth-order Runge-Kutta step of length dt for s = { x, y, vx, vy }, from time t.
export function rk4(sys, s, dt, tx, ty, t, k) {
  const x = s.x, y = s.y, vx = s.vx, vy = s.vy, h = dt / 2;
  accel(sys, x, y, vx, vy, tx, ty, t, k);
  const a1x = A.x, a1y = A.y;
  const v2x = vx + a1x * h, v2y = vy + a1y * h;
  accel(sys, x + vx * h, y + vy * h, v2x, v2y, tx, ty, t + h, k);
  const a2x = A.x, a2y = A.y;
  const v3x = vx + a2x * h, v3y = vy + a2y * h;
  accel(sys, x + v2x * h, y + v2y * h, v3x, v3y, tx, ty, t + h, k);
  const a3x = A.x, a3y = A.y;
  const v4x = vx + a3x * dt, v4y = vy + a3y * dt;
  accel(sys, x + v3x * dt, y + v3y * dt, v4x, v4y, tx, ty, t + dt, k);
  s.x = x + dt / 6 * (vx + 2 * v2x + 2 * v3x + v4x);
  s.y = y + dt / 6 * (vy + 2 * v2y + 2 * v3y + v4y);
  s.vx = vx + dt / 6 * (a1x + 2 * a2x + 2 * a3x + A.x);
  s.vy = vy + dt / 6 * (a1y + 2 * a2y + 2 * a3y + A.y);
}

// If o (with half-length half) has reached the ground of any body, stop it there, with
// friction along the ground, and report which body it hit and how fast. h is the time step.
// The report is reused between calls: read it before the next call.
const HIT = { body: null, speed: 0 };
export function groundContact(sys, o, half, h) {
  for (const b of sys.bodies) if (settle(o, b, b.radius + half, h)) return HIT;
  return null;
}
function settle(o, b, groundR, h) {
  const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy);
  if (d > groundR) return false;
  const nx = dx / d, ny = dy / d;
  o.x = b.x + nx * groundR; o.y = b.y + ny * groundR;
  const rvx = o.vx - b.vx, rvy = o.vy - b.vy;
  HIT.body = b; HIT.speed = Math.hypot(rvx, rvy);
  let vr = rvx * nx + rvy * ny;
  let vtx = rvx - vr * nx, vty = rvy - vr * ny;
  if (vr < 0) vr = 0;
  const f = Math.exp(-6 * h);
  vtx *= f; vty *= f;
  if (Math.hypot(vtx, vty) < 0.05) { vtx = 0; vty = 0; }
  o.vx = b.vx + vr * nx + vtx; o.vy = b.vy + vr * ny + vty;
  return true;
}
