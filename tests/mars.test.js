// The solar system and the Mars level: the world's numbers, nested orbits, the way to Mars and
// the way down, flown with the real engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, update, openChute, shipHalf, tryDocking, dockingChance } from '../src/engine/flight.js';
import { nextFocus } from '../src/engine/camera.js';
import { predict } from '../src/engine/predict.js';
import { coast } from '../src/engine/rails.js';
import { dynamicTime, atmosphere, density } from '../src/engine/physics.js';
import { createSolarSystem, departureBurn, captureBurn, returnBurn, MARS_R, SUN_MU, EARTH_ORBIT, HOHMANN_LEAD, RETURN_LEAD, RETURN_BURN_POINT, TRANSFER_TIME } from '../src/worlds/solar-system.js';
import { EARTH_R, EARTH_MU } from '../src/worlds/earth-moon.js';
import { ARES, CFG } from '../src/vehicles/ares.js';
import { createApp } from '../src/app.js';
import { fakeDom } from './helpers/fake-dom.js';
import { isLand } from '../src/worlds/earth-map.js';
import { mars, marsLanding, marsReturn, solarSandbox } from '../src/levels/mars/mars.js';

const DT = 1 / 60;
const IDLE = { left: false, right: false, thrust: false };
// The tug's fuel and the speed it has given (m/s) since the tank was full, by the rocket equation.
const TUG = ARES.tanks[0];
const tugSpent = fuel => -TUG.dv * Math.log(1 - (1 - fuel) * (1 - 1 / TUG.ratio)) / Math.log(TUG.ratio);
const tugFuelAfter = dv => 1 - (1 - TUG.ratio ** (-dv / TUG.dv)) / (1 - 1 / TUG.ratio);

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
  assert.ok(ARES.tanks[0].dv > b.dv + captureBurn(MARS_R + 370) + returnBurn(MARS_R + 370).dv + 30, 'the tug can do out, in and home with 30 m/s to spare');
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
  f.m.docked = false; f.craft.length = 0;   // free of the station, on its own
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
  f.fuel[0] = tugFuelAfter(departureBurn(EARTH_R + 500).dv * best);   // the burn's fuel is spent (the station filled the tank)
  // Coast at high warp until Mars's pull takes over.
  let frames = 0;
  while (frames++ < 3000 && f.system.near(f.ship.x, f.ship.y).id !== 'mars') { f.warp = 11; update(f, IDLE, DT); }   // the player keeps asking for more
  assert.equal(f.system.near(f.ship.x, f.ship.y).id, 'mars', 'reached Mars');
  assert.ok(f.t > 1500 && f.t < 4000, 'in about the 2,500 s the Sun-assisted trip takes, not ' + f.t);
  assert.ok(f.warps[f.warp] < f.warps[f.warps.length - 1], 'warp came down on the way in: ' + f.warps[f.warp]);
  // Brake at the low point of the pass.
  const marsB = () => f.system.at(f.t).body('mars');
  const dist = () => Math.hypot(f.ship.x - marsB().x, f.ship.y - marsB().y);
  let prev = dist(), n = 0;
  while (n++ < 60 * 400) {
    f.warp = 11;                                     // the engine slows this as Mars gets close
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
  const spent = tugSpent(f.fuel[0]);
  assert.ok(spent < ARES.tanks[0].dv - 50, 'out and in used ' + spent.toFixed(1) + ' m/s of ' + ARES.tanks[0].dv + ', leaving enough to get home');
});

// ---------- the way down ----------

const altitude = f => { const m = f.system.at(f.t).body('mars'); return Math.hypot(f.ship.x - m.x, f.ship.y - m.y) - MARS_R - shipHalf(f); };
const speed = f => { const m = f.system.at(f.t).body('mars'); return Math.hypot(f.ship.vx - m.vx, f.ship.vy - m.vy); };
const vertical = f => { const m = f.system.at(f.t).body('mars'), d = Math.hypot(f.ship.x - m.x, f.ship.y - m.y); return ((f.ship.vx - m.vx) * (f.ship.x - m.x) + (f.ship.vy - m.vy) * (f.ship.y - m.y)) / d; };

// From orbit: undock the lander, a short burn against the motion to dip into the air, then fall.
// `fly` is what the player does on the way down.
function descend(fly) {
  const f = createFlight(marsLanding), ship = f.ship, mb = () => f.system.at(f.t).body('mars');
  const lowest = () => { const p = f.pred.rel.mars; let m = 1e9; for (let i = 0; i < p.length; i += 2) m = Math.min(m, Math.hypot(p[i], p[i + 1])); return m - MARS_R; };
  const retro = () => { ship.ang = Math.atan2(ship.vy - mb().vy, ship.vx - mb().vx) + Math.PI; };
  update(f, IDLE, DT);
  mars.stage(f);
  assert.equal(ship.cfg, CFG.ENTRY);
  assert.ok(f.craft.some(c => c.id === 'csm'), 'the tug and command module wait in orbit');
  update(f, IDLE, DT);
  let n = 0;
  while (lowest() > 60 && n++ < 1200) { retro(); update(f, { left: false, right: false, thrust: true }, DT); }
  n = 0;
  while (altitude(f) > 330 && n++ < 60 * 300) update(f, IDLE, DT);
  for (let i = 0; i < 60 * 300 && !ship.dead && !ship.landed; i++) update(f, fly(f) || IDLE, DT);
  return f;
}

test('the way down: heat shield, parachute, drop the shield, brake, land', () => {
  let chute = false, shield = false, hot = 0;
  const f = descend(f => {
    hot = Math.max(hot, f.temp); assert.ok(f.heat < 0.3, 'no big fireball at Mars');
    if (!chute && altitude(f) < 250) { openChute(f); chute = f.ship.chute === 1; }
    if (chute && !shield && altitude(f) < 60) { mars.stage(f); shield = true; }
    if (shield) {
      f.ship.ang = Math.atan2(f.ship.y - f.system.body('mars').y, f.ship.x - f.system.body('mars').x);
      return { left: false, right: false, thrust: altitude(f) < 30 && -vertical(f) > 3 };
    }
  });
  assert.equal(f.ship.dead, null);
  assert.equal(f.ship.landed, 'mars', 'touched down');
  assert.ok(f.m.marsLanded && f.m.flagAt !== undefined, 'the flag goes up');
  assert.equal(f.done, false, 'the trip is not over until you are home');
  assert.equal(f.ship.cfg, CFG.LANDER);
  assert.ok(hot > 450, 'the heat shield gets hot: ' + hot);
  assert.ok(f.fuel[1] > 0.1, 'fuel left');
});

test('the parachute alone is not enough, and neither is falling without one', () => {
  let chute = false;
  const withChuteOnly = descend(f => {
    if (!chute && speed(f) < 55 && altitude(f) < 250) { openChute(f); chute = f.ship.chute === 1; }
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
  assert.match(f.ship.dead ?? '', /heat shield/i);
});

// ---------- the engine, for a level with big distances ----------

test('warp comes down near a planet and goes up far from everything', () => {
  const f = createFlight(solarSandbox);
  f.warp = f.warps.length - 1;
  update(f, IDLE, DT);
  // In a safe orbit it coasts on rails, which allows more, but still not all of it.
  const period = 2 * Math.PI * Math.sqrt(Math.hypot(f.ship.x - f.system.body('earth').x, f.ship.y - f.system.body('earth').y) ** 3 / EARTH_MU);
  assert.ok(f.warps[f.warp] <= 8 * period, 'in orbit: ' + f.warps[f.warp]);
  assert.ok(f.warps[f.warp] < f.warps[f.warps.length - 1]);
  // Thrusting, it is back to stepping through every pull.
  update(f, { left: false, right: false, thrust: true }, DT);
  update(f, IDLE, DT);
  f.warp = f.warps.length - 1;
  update(f, { left: false, right: false, thrust: true }, DT);
  assert.equal(f.warp, 0, 'firing the engine stops the warp');
  // Out at Earth's distance from the Sun, away from everything but the Sun.
  const g = createFlight(solarSandbox);
  Object.assign(g.ship, { x: -1e6, y: 0, vx: 0, vy: -Math.sqrt(SUN_MU / 1e6) });
  g.warp = g.warps.length - 1;
  update(g, IDLE, DT);
  assert.equal(g.warp, g.warps.length - 1, 'full warp in deep space');
});

test('a low Mars orbit stays put while you wait for Earth, and the wait goes quickly on rails', () => {
  const f = createFlight(marsLanding), ship = f.ship;
  update(f, IDLE, DT);
  const alt = () => { const m = f.system.at(f.t).body('mars'); return Math.hypot(ship.x - m.x, ship.y - m.y) - MARS_R; };
  let lo = 1e9, hi = 0, top = 0;
  for (let i = 0; i < 2000 && f.t < 25000; i++) {
    f.warp = f.warps.length - 1; update(f, IDLE, DT);
    lo = Math.min(lo, alt()); hi = Math.max(hi, alt()); top = Math.max(top, f.warps[f.warp]);
  }
  assert.ok(f.t >= 25000, 'longer than the wait for Earth in 2000 frames: ' + f.t.toFixed(0));
  assert.ok(top >= 1000, 'on rails: ' + top);
  assert.ok(hi - lo < 2, 'the orbit holds: ' + lo.toFixed(1) + '..' + hi.toFixed(1));
});

test('without rails, at ordinary warp, a low Mars orbit still stays put: Earth\'s pull is balanced', () => {
  const f = createFlight(marsLanding), ship = f.ship;
  update(f, IDLE, DT);
  const alt = () => { const m = f.system.at(f.t).body('mars'); return Math.hypot(ship.x - m.x, ship.y - m.y) - MARS_R; };
  let lo = 1e9, hi = 0;
  f.warp = f.warps.indexOf(100);
  for (let i = 0; i < 1200; i++) { update(f, IDLE, DT); lo = Math.min(lo, alt()); hi = Math.max(hi, alt()); }
  assert.ok(f.t > 1900, 'about 12 orbits (unbalanced, it would be swinging by 100 m): ' + f.t.toFixed(0));
  assert.ok(hi - lo < 2, 'the orbit holds: ' + lo.toFixed(1) + '..' + hi.toFixed(1));
});

test('high Mars orbits are still pulled about by the Sun\'s tide, and the highest are lost', () => {
  const swing = k => {
    const f = createFlight(solarSandbox); f.hasThrusted = true;
    const m = f.system.at(f.t).body('mars'), r = k * MARS_R, v = Math.sqrt(m.mu / r), t0 = f.t;
    Object.assign(f.ship, { x: m.x + r, y: m.y, vx: m.vx, vy: m.vy + v, landed: null });
    let lo = 1e9, hi = 0;
    while (f.t - t0 < 8000) {
      f.warp = f.warps.length - 1; update(f, IDLE, DT);
      const b = f.system.at(f.t).body('mars'), d = Math.hypot(f.ship.x - b.x, f.ship.y - b.y) / MARS_R;
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    return hi / lo;
  };
  assert.ok(swing(2) < 1.001, 'low: steady');
  assert.ok(swing(10) > 1.3, 'at 10 Mars radii it swings');
  assert.ok(swing(15) > 5, 'at 15 it is pulled away');
});

test('coasting on rails follows the ellipse exactly', () => {
  const mu = 1e6, s0 = { x: 900, y: 0, vx: 0, vy: 1.2 * Math.sqrt(mu / 900) };   // an ellipse, starting at its near point
  const a = 1 / (2 / 900 - s0.vy ** 2 / mu), period = 2 * Math.PI * Math.sqrt(a ** 3 / mu);
  const s = { ...s0 }; coast(s, mu, period);
  assert.ok(Math.hypot(s.x - s0.x, s.y - s0.y) < 1e-6, 'back where it started after one orbit');
  const one = { ...s0 }; coast(one, mu, 0.37 * period); coast(one, mu, 0.21 * period);
  const two = { ...s0 }; coast(two, mu, 0.58 * period);
  assert.ok(Math.hypot(one.x - two.x, one.y - two.y) < 1e-6, 'two steps make one');
  // The far point and the speed there, from the conserved energy and angular momentum.
  const far = { ...s0 }; coast(far, mu, period / 2);
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - (2 * a - 900)) < 1e-6);
  assert.ok(Math.abs(Math.hypot(far.vx, far.vy) * (2 * a - 900) - 900 * s0.vy) < 1e-6);
  // And it agrees with stepping through the same single pull.
  const step = { ...s0 }, n = 20000, h = 0.58 * period / n;
  const acc = (x, y) => { const r = Math.hypot(x, y); return [-mu * x / r ** 3, -mu * y / r ** 3]; };
  for (let i = 0; i < n; i++) {
    const [ax, ay] = acc(step.x, step.y); step.vx += ax * h / 2; step.vy += ay * h / 2;
    step.x += step.vx * h; step.y += step.vy * h;
    const [bx, by] = acc(step.x, step.y); step.vx += bx * h / 2; step.vy += by * h / 2;
  }
  assert.ok(Math.hypot(step.x - two.x, step.y - two.y) < 0.5, 'matches stepping: ' + Math.hypot(step.x - two.x, step.y - two.y));
});

test('waiting on the ground for the way home goes quickly too: the lander rides along with Mars, the tug coasts above', () => {
  const f = createFlight(marsReturn), ship = f.ship;
  update(f, IDLE, DT);
  assert.equal(ship.landed, 'mars');
  const tug = f.craft.find(c => c.id === 'csm');
  const on = () => { const m = f.system.at(f.t).body('mars'); return [ship.x - m.x, ship.y - m.y]; }, start = on();
  let top = 0;
  for (let i = 0; i < 600; i++) { f.warp = f.warps.length - 1; update(f, IDLE, DT); top = Math.max(top, f.warps[f.warp]); }
  assert.ok(top >= 1000, 'on rails: ' + top);
  assert.equal(ship.dead, null);
  assert.equal(ship.landed, 'mars');
  assert.ok(Math.hypot(on()[0] - start[0], on()[1] - start[1]) < 0.5, 'still where it landed');
  const m = f.system.at(f.t).body('mars'), alt = Math.hypot(tug.x - m.x, tug.y - m.y) - MARS_R;
  assert.ok(alt > 300 && alt < 500, 'the tug is still in orbit: ' + alt.toFixed(0));
  assert.ok(f.t > 5000, 'a long wait: ' + f.t.toFixed(0));
});

test('no rails through air: an orbit dipping into Mars\'s air is stepped, at a warp that lets it be watched', () => {
  const f = createFlight(solarSandbox); f.hasThrusted = true;
  const m = f.system.at(f.t).body('mars'), r = MARS_R + 1500, v = Math.sqrt(m.mu * 2 * (MARS_R + 250) / (r * (r + MARS_R + 250)));
  Object.assign(f.ship, { x: m.x + r, y: m.y, vx: m.vx, vy: m.vy + v, landed: null });   // the near point is in the air
  f.warp = f.warps.length - 1; update(f, IDLE, DT);
  assert.ok(f.warps[f.warp] <= 5 * dynamicTime(f.system, f.ship.x, f.ship.y), 'stepped: ' + f.warps[f.warp]);
});

test('a ship on a circle round the Sun stays on it at the fastest warp', () => {
  const f = createFlight(solarSandbox), r = 1e6, v = Math.sqrt(SUN_MU / r);   // far out, where the planets' pulls are small
  Object.assign(f.ship, { x: -r, y: 0, vx: 0, vy: -v, landed: null });
  f.warp = f.warps.length - 1;
  for (let i = 0; i < 400; i++) update(f, IDLE, DT);
  assert.ok(f.t > 20000, 'a good stretch of time passed: ' + f.t);
  assert.ok(Math.abs(Math.hypot(f.ship.x, f.ship.y) / r - 1) < 1e-2, 'radius ' + Math.hypot(f.ship.x, f.ship.y));
});

test('every Mars level starts alive, with a goal', () => {
  for (const level of [mars, marsLanding, marsReturn, solarSandbox]) {
    const f = createFlight(level);
    update(f, IDLE, DT);
    assert.equal(f.ship.dead, null, level.id);
    assert.ok(f.pred || f.ship.landed, level.id + ' has a path or is on the ground');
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
  assert.ok(f.wind > 0, 'and there is wind');
});

// ---------- the station, the way up, the way home ----------

test('the mission starts docked to a station: refuel, then undock, and only then can you fly', () => {
  const f = createFlight(mars), ship = f.ship, st = f.craft.find(c => c.id === 'station');
  update(f, IDLE, DT);
  assert.ok(st && f.m.docked);
  assert.equal(ship.cfg, CFG.STACK);
  assert.ok(f.fuel[0] < 0.2, 'the tug starts nearly empty');
  assert.equal(mars.stageLabel(f), 'Refuel');
  assert.ok(mars.locked(f), 'no flying while docked');
  const gap = Math.hypot(ship.x - st.x, ship.y - st.y);
  assert.ok(gap > 0.5 * (ARES.configs[CFG.STACK].len + ARES.configs[CFG.STATION].len) && gap < 150, 'side by side: ' + gap);
  mars.stage(f);
  for (let i = 0; i < 60 * 8 && !f.m.refueled; i++) update(f, IDLE, DT);
  assert.equal(f.fuel[0], 1);
  assert.equal(mars.stageLabel(f), 'Undock');
  mars.stage(f); update(f, IDLE, DT);
  assert.equal(f.m.docked, false);
  assert.equal(mars.locked(f), false);
  assert.equal(mars.stageLabel(f), null, 'the button goes back to the ship\'s own');
  // Docked or not, ship and station stay on the same orbit while they wait.
  const apart = () => Math.hypot(ship.x - st.x, ship.y - st.y);
  const d0 = apart();
  for (let i = 0; i < 60 * 30; i++) update(f, IDLE, DT);
  assert.ok(Math.abs(apart() - d0) < 0.5, 'still together: ' + d0 + ' then ' + apart());
});

// Lift off from Mars in the ascent vehicle: straight up, then over.
function liftOff() {
  const f = createFlight(marsReturn), ship = f.ship, mb = () => f.system.at(f.t).body('mars');
  update(f, IDLE, DT);
  assert.equal(ship.cfg, CFG.LANDER);
  mars.stage(f); update(f, IDLE, DT);   // drop the descent stage
  assert.equal(ship.cfg, CFG.ASCENT);
  assert.ok(f.debris.some(d => d.kind === 'DESCENT'));
  for (let n = 0; n < 60 * 60 && !ship.dead; n++) {
    const up = Math.atan2(ship.y - mb().y, ship.x - mb().x), h = Math.hypot(ship.x - mb().x, ship.y - mb().y) - MARS_R - 6;
    ship.ang = up + 1.4 * Math.min(1, Math.max(0, (h - 10) / 100));
    const at = f.pred && f.pred.at.mars;
    if (at && at.closed && at.pe && at.pe.r - MARS_R > 330) break;
    update(f, { left: false, right: false, thrust: f.fuel[2] > 0 }, DT);
  }
  return f;
}

test('lift off from Mars: the ascent vehicle reaches orbit with fuel to spare', () => {
  const f = liftOff();
  assert.equal(f.ship.dead, null);
  assert.ok(f.pred.at.mars.closed, 'in orbit');
  assert.ok(f.fuel[2] > 0.08, 'with fuel left: ' + f.fuel[2]);
});

test('docking: close and slow enough and the tug takes over, the ascent vehicle cast off', () => {
  const f = createFlight(marsReturn), ship = f.ship, mb = () => f.system.at(f.t).body('mars');
  update(f, IDLE, DT); mars.stage(f); update(f, IDLE, DT);
  const tug = f.craft.find(c => c.id === 'csm'), up = Math.atan2(tug.y - mb().y, tug.x - mb().x), tx = -Math.sin(up), ty = Math.cos(up);
  f.fuel[0] = 0.6;
  Object.assign(ship, { landed: null, x: tug.x - tx * 50, y: tug.y - ty * 50, vx: tug.vx + tx, vy: tug.vy + ty, ang: tug.ang });
  let docking = false;
  for (let i = 0; i < 60 * 60 && !(docking && !f.m.dock); i++) { update(f, IDLE, DT); if (!docking) tryDocking(f); docking = docking || !!f.m.dock; }
  assert.ok(docking, 'the docking played');
  assert.equal(ship.cfg, CFG.TUG);
  assert.equal(f.craft.length, 0, 'the tug is the ship now');
  assert.ok(f.debris.some(d => d.kind === 'ASCENT'));
  assert.ok(Math.abs(f.fuel[0] - 0.6) < 1e-9, 'the tug\'s fuel carries over');
});

test('parts come off at any point of the trip, not only when the plan says so', () => {
  // Out on the way, far from Mars: the lander undocks, and can come back to the tug and be whole again.
  const f = createFlight(solarSandbox), ship = f.ship;
  update(f, IDLE, DT);
  mars.stage(f); update(f, IDLE, DT);
  assert.equal(ship.cfg, CFG.ENTRY);
  const tug = f.craft[0];
  assert.equal(tug.home, 'earth', 'the tug waits round Earth');
  for (let i = 0; i < 120; i++) update(f, IDLE, DT);
  assert.equal(f.m.dock, null, 'undocking does not dock again at once');
  Object.assign(ship, { x: tug.x + 50, y: tug.y, vx: tug.vx, vy: tug.vy }); update(f, IDLE, DT);
  Object.assign(ship, { x: tug.x + 22, y: tug.y, vx: tug.vx, vy: tug.vy }); update(f, IDLE, DT);
  assert.equal(f.m.dock, null, 'nothing happens by itself');
  assert.ok(dockingChance(f), 'but the Dock button is there'); tryDocking(f);
  assert.ok(f.m.dock, 'the lander docks with the tug');
  for (let i = 0; i < 600 && f.m.dock; i++) update(f, IDLE, DT);
  assert.equal(ship.cfg, CFG.STACK);
  assert.equal(f.craft.length, 0); assert.equal(f.debris.length, 0);
  // Shield, then descent stage, in space.
  mars.stage(f); mars.stage(f); assert.equal(ship.cfg, CFG.LANDER);
  mars.stage(f); assert.equal(ship.cfg, CFG.ASCENT);
  assert.deepEqual(f.debris.map(d => d.kind), ['SHIELD', 'DESCENT']);
  update(f, IDLE, DT);
  // And the capsule leaves the tug wherever it is.
  const g = createFlight(marsLanding);
  g.ship.cfg = CFG.TUG; update(g, IDLE, DT); mars.stage(g);
  assert.equal(g.ship.cfg, CFG.CM);
  assert.match(g.flashText, /no engine/);
  assert.match(mars.goal(g, g.system.near(g.ship.x, g.ship.y)), /does not lead home/);
});

test('undocking the lander on a path into the air says that the tug will burn', () => {
  const f = createFlight(marsLanding), m = f.system.at(0).body('mars');
  f.ship.vx = m.vx + (f.ship.vx - m.vx) * 0.9; f.ship.vy = m.vy + (f.ship.vy - m.vy) * 0.9;
  update(f, IDLE, DT); mars.stage(f);
  assert.match(f.flashText, /tug is on a path into the air/);
});

test('the ascent vehicle stands on the descent stage on Mars, and on the ground without it', () => {
  const f = createFlight(marsReturn), bottom = () => altitude(f);
  update(f, IDLE, DT); mars.stage(f);
  for (let i = 0; i < 60; i++) update(f, IDLE, DT);
  assert.ok(Math.abs(bottom() - 2.6) < 0.05, 'on the platform: ' + bottom());
  const g = createFlight(marsLanding), m = g.system.at(0).body('mars');
  Object.assign(g.ship, { cfg: CFG.ASCENT, x: m.x, y: m.y + MARS_R + 5.2, vx: m.vx, vy: m.vy - 2, ang: Math.PI / 2 });
  for (let i = 0; i < 60; i++) update(g, IDLE, DT);
  assert.equal(g.ship.landed, 'mars');
  assert.ok(Math.abs(altitude(g)) < 0.05, 'on the ground: ' + altitude(g));
});

test('the tug can dock with the station again and fill up', () => {
  const f = createFlight(mars), ship = f.ship, st = f.craft[0];
  f.m.docked = false; f.m.refueled = true; f.fuel[0] = 0.4;
  update(f, IDLE, DT);
  assert.ok(st.circle && dockingChance(f), 'next to the station');
  tryDocking(f);
  assert.ok(f.m.docked);
  for (let i = 0; i < 240; i++) update(f, IDLE, DT);
  assert.ok(Math.abs(Math.hypot(ship.x - st.x, ship.y - st.y) - 39.4) < 1, 'in its berth: ' + Math.hypot(ship.x - st.x, ship.y - st.y));
  assert.equal(mars.stageLabel(f), 'Refuel');
});

test('too fast does not dock', () => {
  const f = createFlight(marsReturn), ship = f.ship;
  update(f, IDLE, DT); mars.stage(f); update(f, IDLE, DT);
  const tug = f.craft.find(c => c.id === 'csm');
  Object.assign(ship, { landed: null, x: tug.x - 30, y: tug.y, vx: tug.vx + 15, vy: tug.vy, ang: tug.ang });
  for (let i = 0; i < 60 && !f.m.dock; i++) { update(f, IDLE, DT); tryDocking(f); }
  assert.equal(f.m.dock, null);
  assert.match(f.flashText, /Too fast to dock/);
});

test('the way home: the burn at the stated moment meets Earth, and the capsule splashes down', () => {
  const f = createFlight(marsReturn), ship = f.ship; update(f, IDLE, DT);
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const lead = t => { const sy = f.system.at(t), e = sy.body('earth'), m = sy.body('mars'); return wrap(Math.atan2(e.y, e.x) - Math.atan2(m.y, m.x)); };
  let bt = 0, best = 9;
  for (let t = 0; t < 40000; t += 2) { const d = Math.abs(wrap(lead(t) - RETURN_LEAD)); if (d < best) { best = d; bt = t; } }
  f.t = bt;
  const m = f.system.at(bt).body('mars'), r = MARS_R + 370, v = Math.sqrt(m.mu / r), b = returnBurn(r), th = Math.atan2(m.vy, m.vx) + Math.PI / 2 + RETURN_BURN_POINT;
  Object.assign(ship, { x: m.x + r * Math.cos(th), y: m.y + r * Math.sin(th), vx: m.vx - v * Math.sin(th), vy: m.vy + v * Math.cos(th), ang: th + Math.PI / 2, landed: null, cfg: CFG.TUG });
  f.fuel[0] = 0.6; f.craft.length = 0;
  const used0 = f.fuel[0];
  for (let n = 0; n < 60 * 120 && tugSpent(f.fuel[0]) - tugSpent(used0) < b.dv; n++) {
    const mm = f.system.at(f.t).body('mars'); ship.ang = Math.atan2(ship.vy - mm.vy, ship.vx - mm.vx);
    update(f, { left: false, right: false, thrust: true }, DT);
  }
  assert.ok(f.pred.encounters.some(e => e.body === 'earth'), 'on course for Earth');
  let n = 0;
  while (f.system.at(f.t).near(ship.x, ship.y).id !== 'earth' && n++ < 60 * 20000 && !ship.dead) { f.warp = 11; update(f, IDLE, DT); }
  const eb = () => f.system.at(f.t).body('earth');
  assert.equal(f.system.at(f.t).near(ship.x, ship.y).id, 'earth');
  f.warp = 0;
  // Nudge the path until it skims the air, as the player would with small burns.
  const dir = Math.atan2(ship.vy - eb().vy, ship.vx - eb().vx) + Math.PI / 2;
  for (let i = 0; i < 400; i++) {
    update(f, IDLE, 1e-6);
    const at = f.pred.at.earth, pe = at.pe ? at.pe.r - EARTH_R : -1;
    if (!at.impact && pe > 120 && pe < 330) break;
    const sgn = at.impact || pe < 120 ? 1 : -1; ship.vx += Math.cos(dir) * 0.05 * sgn; ship.vy += Math.sin(dir) * 0.05 * sgn;
  }
  const alt = () => Math.hypot(ship.x - eb().x, ship.y - eb().y) - EARTH_R;
  n = 0; while (alt() > 900 && n++ < 60 * 20000 && !ship.dead) { f.warp = alt() > 6000 ? 11 : alt() > 2500 ? 4 : 1; update(f, IDLE, DT); }
  f.warp = 0;
  assert.equal(ship.dead, null);
  mars.stage(f); update(f, IDLE, DT);
  assert.equal(ship.cfg, CFG.CM, 'the capsule is cast off the tug');
  assert.ok(f.debris.some(d => d.kind === 'TUG'));
  // Aim for the sea, as the player does when told the capsule is coming down on land: small changes of
  // speed move the splash point round the globe, well clear of the coast. When none of them reaches
  // the sea, skim the air, go round and try again from the next high point.
  const seaAround = a => !isLand(a) && !isLand(a + 0.26) && !isLand(a - 0.26);
  const aim = () => {
    const { vx, vy } = ship, ev = [vx - eb().vx, vy - eb().vy], speed = Math.hypot(...ev);
    for (let dv = 0; dv <= 12; dv += 0.25) {
      ship.vx = vx - ev[0] * dv / speed; ship.vy = vy - ev[1] * dv / speed;
      update(f, IDLE, 1e-6); update(f, IDLE, 1e-6);   // the path is worked out every other frame
      const imp = f.pred.at.earth.impact;
      if (imp && seaAround(Math.atan2(imp.rel.earth.y, imp.rel.earth.x))) return true;
    }
    ship.vx = vx; ship.vy = vy;
    return false;
  };
  const climbing = () => (ship.x - eb().x) * (ship.vx - eb().vx) + (ship.y - eb().y) * (ship.vy - eb().vy) > 0;
  let aimed = aim(), laps = 0;
  while (!aimed && laps++ < 6 && !ship.dead) {
    for (n = 0; !climbing() && !ship.dead && n < 60 * 600; n++) update(f, IDLE, DT);
    for (n = 0; climbing() && !ship.dead && n < 60 * 600; n++) update(f, IDLE, DT);
    aimed = aim();
  }
  assert.ok(aimed, `the splash point can be moved to the sea (${laps} laps, ${ship.dead ?? 'alive'})`);
  let chute = false;
  for (let i = 0; i < 60 * 600 && !ship.dead && !f.m.splash; i++) {
    const ev = [ship.vx - eb().vx, ship.vy - eb().vy]; ship.ang = Math.atan2(ev[1], ev[0]) + Math.PI;
    if (!chute && Math.hypot(...ev) < 38 && alt() < 200) { openChute(f); chute = ship.chute === 1; }
    update(f, IDLE, DT);
  }
  assert.equal(ship.dead, null);
  assert.ok(f.m.splash, 'came down in the sea');
});

test('the level is lost the way it should be: the lander cannot land on Earth, the shield must be off on Mars', () => {
  const f = createFlight(marsLanding), m = f.system.at(0).body('mars');
  Object.assign(f.ship, { cfg: CFG.LANDER, x: m.x, y: m.y + MARS_R + 4.5, vx: m.vx, vy: m.vy - 2, ang: Math.PI / 2 });
  for (let i = 0; i < 300 && !f.ship.dead && !f.ship.landed; i++) update(f, IDLE, DT);
  assert.equal(f.ship.dead, null);
  assert.equal(f.ship.landed, 'mars');
  mars.stage(f);
  assert.equal(f.ship.cfg, CFG.ASCENT);
});

test('the parachute is gone once down, and the capsule gets a fresh one at Earth', () => {
  const f = createFlight(marsLanding), m = f.system.at(0).body('mars');
  Object.assign(f.ship, { cfg: CFG.LANDER, x: m.x, y: m.y + MARS_R + 4.5, vx: m.vx, vy: m.vy - 2, ang: Math.PI / 2, chute: 1 });
  for (let i = 0; i < 300 && !f.ship.landed; i++) update(f, IDLE, DT);
  update(f, IDLE, DT);
  assert.equal(f.ship.landed, 'mars');
  assert.equal(f.ship.chute, 0, 'landed: the parachute is dropped');
  // A craft with no parachute never holds one open, wherever the flag was left.
  Object.assign(f.ship, { cfg: CFG.TUG, landed: null, chute: 1, dead: null, y: m.y + MARS_R + 800, vx: m.vx, vy: m.vy });
  update(f, IDLE, DT);
  assert.equal(f.ship.chute, 0);
  // Releasing the capsule near Earth starts it with the parachute stowed, even if it was ripped off at Mars.
  const g = createFlight(mars), e = g.system.at(0).body('earth');
  g.m.docked = false; g.craft.length = 0;
  Object.assign(g.ship, { cfg: CFG.TUG, x: e.x + 5000, y: e.y, vx: e.vx, vy: e.vy, chute: 2 });
  mars.stage(g);
  assert.equal(g.ship.cfg, CFG.CM);
  assert.equal(g.ship.chute, 0);
});

test('the station is scenery: no focus stop, no marker', () => {
  const f = createFlight(mars);
  const ids = [];
  for (let i = 0; i < f.system.bodies.length + 2; i++) { nextFocus(f); ids.push(f.cam.focus); }
  assert.ok(!ids.includes('station'));
  assert.equal(f.craft.find(c => c.id === 'station').marker, false);
});

test('an open parachute can be drawn, the lander\'s at Mars and the capsule\'s at Earth', () => {
  for (const [planet, cfg] of [['mars', CFG.ENTRY], ['earth', CFG.CM]]) {
    const dom = fakeDom(), app = createApp(dom.document, dom.window);
    app.start(mars); app.setMenu(false);
    const f = app.flight, b = f.system.at(0).body(planet);
    f.m.docked = false; f.craft.length = 0;
    Object.assign(f.ship, { cfg, landed: null, x: b.x, y: b.y + b.radius + 60, vx: b.vx, vy: b.vy - 12 });
    f.cam.zoom = 6;
    app.step(DT);
    dom.fire('chute', 'pointerdown');
    assert.equal(f.ship.chute, 1);
    for (let i = 0; i < 10; i++) { app.step(DT); app.render(); }
    assert.equal(f.ship.chute, 1);
  }
});
