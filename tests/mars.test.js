// The solar system and the Mars level: the world's numbers, nested orbits, the way to Mars and
// the way down, flown with the real engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, update, openChute, shipHalf } from '../src/engine/flight.js';
import { predict } from '../src/engine/predict.js';
import { dynamicTime, atmosphere, density } from '../src/engine/physics.js';
import { createSolarSystem, departureBurn, captureBurn, MARS_R, SUN_MU, EARTH_ORBIT, HOHMANN_LEAD, TRANSFER_TIME } from '../src/worlds/solar-system.js';
import { EARTH_R, EARTH_MU } from '../src/worlds/earth-moon.js';
import { ARES, CFG } from '../src/vehicles/ares.js';
import { mars, marsLanding, solarSandbox } from '../src/levels/mars/mars.js';

const DT = 1 / 60;
const IDLE = { left: false, right: false, thrust: false };

// ---------- the world ----------

test('the solar system: the Moon circles Earth, Earth and Mars circle the Sun', () => {
  const sys = createSolarSystem().at(0), sun = sys.primary, earth = sys.body('earth'), moon = sys.body('moon'), marsB = sys.body('mars');
  assert.equal(sun.id, 'sun');
  assert.equal(moon.parent, earth);
  assert.equal(earth.parent, sun);
  assert.ok(sys.nested);
  // The Moon stays 7 Earth radii from Earth while Earth is a thousand radii from the Sun.
  for (const t of [0, 1000, 12345]) {
    sys.at(t);
    assert.ok(Math.abs(Math.hypot(moon.x - earth.x, moon.y - earth.y) - 7 * EARTH_R) < 1e-6);
    assert.ok(Math.abs(Math.hypot(earth.x, earth.y) - 100 * EARTH_R) < 1e-6);
  }
  // The Moon moves with Earth.
  sys.at(500);
  assert.ok(Math.abs(Math.hypot(earth.vx, earth.vy) - Math.sqrt(SUN_MU / EARTH_ORBIT)) < 1e-6);
  const round = Math.hypot(moon.vx - earth.vx, moon.vy - earth.vy);
  assert.ok(Math.abs(round - Math.sqrt(EARTH_MU / (7 * EARTH_R))) < 0.1, 'and round it, at ' + round + ' m/s');
  // Spheres of influence: Earth's holds the Moon's orbit, and a craft is "near" the smallest it is in.
  assert.ok(Math.abs(earth.soi / EARTH_R - 20) < 0.1);
  assert.ok(Math.abs(marsB.soi / MARS_R - 23.4) < 0.1);
  assert.ok(earth.soi > 7 * EARTH_R + moon.soi);
  sys.at(0);
  assert.equal(sys.near(moon.x + 100, moon.y), moon);
  assert.equal(sys.near(earth.x + 3000, earth.y), earth);
  assert.equal(sys.near(earth.x + 40000, earth.y), sun);
  assert.equal(sys.near(marsB.x, marsB.y + 5000), marsB);
});

test('the cheapest trip: the numbers the level is built on', () => {
  const b = departureBurn(EARTH_R + 500);
  assert.ok(Math.abs(b.dv - 30.3) < 0.3, 'departure burn ' + b.dv);
  assert.ok(b.dv < Math.sqrt(2 * EARTH_MU / (EARTH_R + 500)) - Math.sqrt(EARTH_MU / (EARTH_R + 500)), 'less than a clean escape: the Sun helps');
  assert.ok(Math.abs(captureBurn(MARS_R + 370) - 14.6) < 0.3);
  assert.ok(Math.abs(TRANSFER_TIME - 6014) < 5);
  assert.ok(b.angle < 0 && b.angle > -Math.PI / 2);
  // The ship has the fuel for both, with room for corrections.
  assert.ok(ARES.tanks[0].dv > b.dv + 10);
  assert.ok(ARES.tanks[1].dv > captureBurn(MARS_R + 370) + 15);
});

test('air that is thin has the density of Earth\'s times its surface factor', () => {
  const thick = atmosphere({ height: 300, scaleHeight: 60, tint: '0,0,0', rim: '#000' });
  const thin = atmosphere({ height: 300, scaleHeight: 60, tint: '0,0,0', rim: '#000', surface: 0.016 });
  assert.equal(density(thick, 0), 1);
  assert.ok(Math.abs(density(thin, 0) - 0.016) < 1e-12);
  assert.ok(Math.abs(density(thin, 100) / density(thick, 100) - 0.016) < 1e-12);
  assert.equal(density(thin, 300), 0);
});

// ---------- prediction with a moon inside a planet's pull ----------

test('a path round the Moon, in a system where the Moon circles Earth, is seen as an orbit of the Moon', () => {
  const sys = createSolarSystem().at(0), moon = sys.body('moon');
  const r = 500, v = Math.sqrt(moon.mu / r);
  const s = { x: moon.x + r, y: moon.y, vx: moon.vx, vy: moon.vy + v };
  const p = predict(sys, s, 0, 0, 0);
  assert.ok(p.at.moon.closed, 'closed round the Moon');
  assert.equal(p.at.earth.closed, false);
  const q = predict(sys.at(0), { x: moon.x + r, y: moon.y, vx: moon.vx, vy: moon.vy - 5 }, 0, 0, 0);
  assert.ok(q.at.moon.impact, 'falling into the Moon is an impact');
});

test('a path from Earth that runs into the Moon\'s pull, inside Earth\'s, is drawn in the Moon\'s view', () => {
  const sys = createSolarSystem().at(0), earth = sys.body('earth'), moon = sys.body('moon');
  // Rising from 4500 m at 50 m/s reaches the Moon's height; try aims until one meets it.
  let hit = null;
  for (let off = -0.6; off <= 0.6 && !hit; off += 0.01) {
    sys.at(0);
    const a = Math.atan2(moon.y - earth.y, moon.x - earth.x) + off;
    const s = { x: earth.x + 4500 * Math.cos(a), y: earth.y + 4500 * Math.sin(a), vx: earth.vx + 50 * Math.cos(a), vy: earth.vy + 50 * Math.sin(a) };
    const p = predict(sys, s, 0, 0, 0);
    if (p.encounters.some(e => e.body === 'moon')) hit = p;
  }
  assert.ok(hit, 'some aim meets the Moon');
  assert.equal(hit.encounter.body, 'moon');
  assert.ok(hit.rel.moon.length > 20);
});

// ---------- the way to Mars ----------

// Mars sits `lead` radians ahead of Earth; the ship burns `k` times the cheapest burn from the
// start of the Mars level, on the burn point.
function departed(lead, k) {
  const f = createFlight(mars), sys = f.system.at(0), earth = sys.body('earth');
  sys.body('mars').orbit.phase = lead;
  const r = EARTH_R + 500, b = departureBurn(r), a = b.angle, v = Math.sqrt(earth.mu / r) + b.dv * k;
  Object.assign(f.ship, { x: earth.x + r * Math.cos(a), y: earth.y + r * Math.sin(a),
                          vx: earth.vx - v * Math.sin(a), vy: earth.vy + v * Math.cos(a), ang: a + Math.PI / 2 });
  return f;
}
// How close, from Mars's centre, the predicted path comes.
function missBy(f) {
  const p = predict(f.system.at(0), f.ship, 0, 0, 0), q = p.rel.mars;
  let least = Infinity;
  for (let i = 0; i < q.length; i += 2) least = Math.min(least, Math.hypot(q[i], q[i + 1]));
  return least;
}

test('the cheapest burn, at the right moment, is predicted to meet Mars', () => {
  const f = departed(HOHMANN_LEAD, 1);
  update(f, IDLE, DT);
  assert.ok(f.pred.encounters.some(e => e.body === 'mars'), 'meets Mars');
});

test('the wrong moment misses Mars by far', () => {
  const f = departed(HOHMANN_LEAD + 0.5, 1);
  update(f, IDLE, DT);
  assert.equal(f.pred.encounters.some(e => e.body === 'mars'), false);
  assert.ok(missBy(f) > 30000);
});

test('flying the whole way: leave Earth, cross, and be captured by Mars with fuel to spare', () => {
  // Find a burn that passes Mars about 500 m above its ground.
  let best = null;
  for (let k = 0.99; k <= 1.01; k += 0.0002) {
    const f = departed(HOHMANN_LEAD, k), miss = missBy(f) - MARS_R;
    if (miss > 250 && miss < 900) { best = k; break; }
  }
  assert.ok(best, 'a burn within 1% of the stated one passes Mars between 250 and 900 m up');
  const f = departed(HOHMANN_LEAD, best);
  f.fuel[0] = 1 - (departureBurn(EARTH_R + 500).dv * best - 0) / ARES.tanks[0].dv;   // the burn's fuel is spent
  // Coast at high warp until Mars's pull takes over.
  let frames = 0;
  while (frames++ < 3000 && f.system.near(f.ship.x, f.ship.y).id !== 'mars') { f.warp = 9; update(f, IDLE, DT); }   // the player keeps asking for more
  assert.equal(f.system.near(f.ship.x, f.ship.y).id, 'mars', 'reached Mars');
  assert.ok(f.t > 1500 && f.t < 4000, 'in about the 2,500 s the Sun-assisted trip takes, not ' + f.t);
  assert.ok(f.warps[f.warp] < f.warps[f.warps.length - 1], 'warp came down on the way in: ' + f.warps[f.warp]);
  // Switch to the cruise stage, and brake at the low point of the pass.
  f.ship.cfg = CFG.CRUISE; f.fuel[1] = 1;
  const marsB = () => f.system.at(f.t).body('mars');
  const dist = () => Math.hypot(f.ship.x - marsB().x, f.ship.y - marsB().y);
  let prev = dist(), n = 0;
  while (n++ < 60 * 400) {
    f.warp = 9;                                     // the engine slows this as Mars gets close
    update(f, IDLE, DT);
    const d = dist();
    if (d > prev && !f.ship.dead) break;     // past the low point
    prev = d;
  }
  assert.equal(f.ship.dead, null, 'still alive at the low point');
  const alt = dist() - MARS_R;
  assert.ok(alt > 100 && alt < 1200, 'low point ' + alt);
  n = 0;
  const input = { left: false, right: false, thrust: true };
  while (n++ < 60 * 60 && !(f.pred && f.pred.at.mars.closed)) {
    const m = marsB();
    f.ship.ang = Math.atan2(f.ship.vy - m.vy, f.ship.vx - m.vx) + Math.PI;    // against the motion
    update(f, input, DT);
  }
  assert.ok(f.pred.at.mars.closed, 'in orbit round Mars');
  const used = (1 - f.fuel[1]) * ARES.tanks[1].dv;
  assert.ok(used < ARES.tanks[1].dv - 15, 'the capture used ' + used.toFixed(1) + ' m/s of ' + ARES.tanks[1].dv);
});

// ---------- the way down ----------

const altitude = f => { const m = f.system.at(f.t).body('mars'); return Math.hypot(f.ship.x - m.x, f.ship.y - m.y) - MARS_R - shipHalf(f); };
const speed = f => { const m = f.system.at(f.t).body('mars'); return Math.hypot(f.ship.vx - m.vx, f.ship.vy - m.vy); };
const vertical = f => { const m = f.system.at(f.t).body('mars'), d = Math.hypot(f.ship.x - m.x, f.ship.y - m.y); return ((f.ship.vx - m.vx) * (f.ship.x - m.x) + (f.ship.vy - m.vy) * (f.ship.y - m.y)) / d; };

// From orbit: a short burn against the motion to dip into the air, drop the cruise stage above
// the air, then fall. `fly` is what the player does on the way down.
function descend(fly) {
  const f = createFlight(marsLanding), ship = f.ship, mb = () => f.system.at(f.t).body('mars');
  const lowest = () => { const p = f.pred.rel.mars; let m = 1e9; for (let i = 0; i < p.length; i += 2) m = Math.min(m, Math.hypot(p[i], p[i + 1])); return m - MARS_R; };
  const retro = () => { ship.ang = Math.atan2(ship.vy - mb().vy, ship.vx - mb().vx) + Math.PI; };
  update(f, IDLE, DT);
  let n = 0;
  while (lowest() > 60 && n++ < 600) { retro(); update(f, { left: false, right: false, thrust: true }, DT); }
  n = 0;
  while (altitude(f) > 330 && n++ < 60 * 300) update(f, IDLE, DT);
  mars.stage(f);
  assert.equal(ship.cfg, CFG.ENTRY);
  for (let i = 0; i < 60 * 300 && !ship.dead && !ship.landed; i++) update(f, fly(f) || IDLE, DT);
  return f;
}

test('the way down: heat shield, parachute, drop the shield, brake, land', () => {
  let chute = false, shield = false, glow = 0;
  const f = descend(f => {
    glow = Math.max(glow, f.heat);
    if (!chute && speed(f) < 30 && altitude(f) < 250) { openChute(f); chute = f.ship.chute === 1; }
    if (chute && !shield && altitude(f) < 60) { mars.stage(f); shield = true; }
    if (shield) {
      f.ship.ang = Math.atan2(f.ship.y - f.system.body('mars').y, f.ship.x - f.system.body('mars').x);
      return { left: false, right: false, thrust: altitude(f) < 30 && -vertical(f) > 3 };
    }
  });
  assert.equal(f.ship.dead, null);
  assert.ok(f.done, 'touched down');
  assert.equal(f.ship.cfg, CFG.LANDER);
  assert.ok(glow > 0.5, 'the entry glows: ' + glow);
  assert.ok(f.fuel[2] > 0, 'fuel left');
});

test('the parachute alone is not enough, and neither is falling without one', () => {
  let chute = false;
  const withChuteOnly = descend(f => {
    if (!chute && speed(f) < 30 && altitude(f) < 250) { openChute(f); chute = f.ship.chute === 1; }
  });
  assert.ok(withChuteOnly.ship.dead, 'hit the ground at ' + speed(withChuteOnly).toFixed(1));
  assert.match(withChuteOnly.ship.dead, /Mars/);
  const bare = descend(() => null);
  assert.ok(bare.ship.dead);
});

test('only the lander can touch down on Mars', () => {
  const f = createFlight(marsLanding), m = f.system.at(0).body('mars');
  Object.assign(f.ship, { cfg: CFG.ENTRY, x: m.x, y: m.y + MARS_R + 3.5 + 0.5, vx: m.vx, vy: m.vy - 2, ang: Math.PI / 2 });
  for (let i = 0; i < 300 && !f.ship.dead; i++) update(f, IDLE, DT);
  assert.match(f.ship.dead ?? '', /lander/i);
});

// ---------- the engine, for a level with big distances ----------

test('warp comes down near a planet and goes up far from everything', () => {
  const f = createFlight(solarSandbox);
  f.warp = f.warps.length - 1;
  update(f, IDLE, DT);
  assert.ok(f.warps[f.warp] <= 5 * dynamicTime(f.system, f.ship.x, f.ship.y), 'in orbit: ' + f.warps[f.warp]);
  assert.ok(f.warps[f.warp] <= 100);
  // Out at Earth's distance from the Sun, away from everything but the Sun.
  const g = createFlight(solarSandbox);
  Object.assign(g.ship, { x: -1e6, y: 0, vx: 0, vy: -Math.sqrt(SUN_MU / 1e6) });
  g.warp = g.warps.length - 1;
  update(g, IDLE, DT);
  assert.equal(g.warp, g.warps.length - 1, 'full warp in deep space');
});

test('a ship on a circle round the Sun stays on it at the fastest warp', () => {
  const f = createFlight(solarSandbox), r = 1e6, v = Math.sqrt(SUN_MU / r);   // far out, where the planets' pulls are small
  Object.assign(f.ship, { x: -r, y: 0, vx: 0, vy: -v, landed: null });
  f.warp = f.warps.length - 1;
  for (let i = 0; i < 400; i++) update(f, IDLE, DT);
  assert.ok(f.t > 20000, 'a good stretch of time passed: ' + f.t);
  assert.ok(Math.abs(Math.hypot(f.ship.x, f.ship.y) / r - 1) < 1e-2, 'radius ' + Math.hypot(f.ship.x, f.ship.y));
});

test('every Mars level starts alive, in orbit, with a goal', () => {
  for (const level of [mars, marsLanding, solarSandbox]) {
    const f = createFlight(level);
    update(f, IDLE, DT);
    assert.equal(f.ship.dead, null, level.id);
    assert.ok(f.pred, level.id + ' has a path');
    assert.equal(typeof level.goal(f, f.system.near(f.ship.x, f.ship.y)), 'string');
  }
});

test('the flames, wind and chute follow the craft\'s motion through Mars\'s air, not through space', () => {
  const f = createFlight(marsLanding), m = f.system.at(0).body('mars');
  // Mars itself moves at 338 m/s round the Sun; the craft falls straight down through its air.
  Object.assign(f.ship, { cfg: CFG.ENTRY, x: m.x, y: m.y + MARS_R + 150, vx: m.vx, vy: m.vy - 35, ang: Math.PI / 2, landed: null });
  update(f, IDLE, DT);
  assert.ok(Math.abs(f.air.vx) < 1 && Math.abs(f.air.vy + 35) < 2, 'through the air: ' + f.air.vx + ', ' + f.air.vy);
  assert.ok(Math.hypot(f.air.bx, f.air.by) > 40, 'the air itself moves with Mars');
  assert.ok(f.heat > 0, 'and it glows');
  // The embers are left in the air, so they drift with Mars rather than fly off at 338 m/s.
  for (let i = 0; i < 30; i++) update(f, IDLE, DT);
  const sparks = f.particles.filter(p => p.spark);
  assert.ok(sparks.length > 0);
  for (const p of sparks) assert.ok(Math.hypot(p.vx - m.vx, p.vy - m.vy) < 80, 'ember speed in the air');
});
