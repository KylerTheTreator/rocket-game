// Heating: every craft, the ones you leave behind and the dropped parts too, on every planet with air.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, update, addDebris } from '../src/engine/flight.js';
import { apollo, sandbox } from '../src/levels/apollo/apollo.js';
import { heatFlux, skinTemperature, COLD } from '../src/engine/physics.js';
import { mars, marsLanding, solarSandbox } from '../src/levels/mars/mars.js';
import { CFG } from '../src/vehicles/ares.js';
import { CFG as SATURN } from '../src/vehicles/saturn-v.js';

const DT = 1 / 60, IDLE = { left: false, right: false, thrust: false };
// Drawing the path ahead is slow and has no say in the heating: give the flight an empty one.
const step = f => { f.pred = { at: {}, rel: {}, encounters: [] }; f.frameNo = 0; update(f, IDLE, DT); };

// Put o into the air of a planet at the top, at `speed` times the speed of a low orbit, on a path
// that would pass `low` of the air's height above the ground if there were no air.
function dive(f, o, planet, half, low, speed = 1) {
  const b = f.system.at(f.t).body(planet), H = b.atmosphere.height, r = b.radius + H + half, rp = b.radius + half + low * H;
  const v = speed * Math.sqrt(b.mu / r), vp = Math.sqrt(v * v - 2 * b.mu / r + 2 * b.mu / rp), c = rp * vp / (r * v), s = Math.sqrt(1 - c * c);
  Object.assign(o, { x: b.x, y: b.y + r, vx: b.vx + v * c, vy: b.vy - v * s, landed: null });
}
// Fly configuration cfg of a level through the air. Returns its flight, the peak of the heat bar and
// of the fire, and
// how long it all took from the first heat.
function enter(level, planet, cfg, low, speed) {
  const f = createFlight(level), ship = f.ship;
  f.craft = []; f.m.docked = false;
  ship.cfg = cfg; ship.ang = Math.PI;
  dive(f, ship, planet, level.vehicle.configs[cfg].len / 2, low, speed);
  let peak = 0, fire = 0, since = 0;
  for (let i = 0; i < 60 * 90 && !ship.dead && !ship.landed; i++) {
    step(f);
    if (!since && ship.heatH > 0.05) since = f.t;
    peak = Math.max(peak, ship.heatH); fire = Math.max(fire, f.heat);
  }
  return { f, peak, fire, took: f.t - since };
}

test('no craft gets down without a heat shield: from low orbit at Earth, or arriving at Mars', () => {
  const bare = [[mars, 'mars', [CFG.STACK, CFG.TUG, CFG.LANDER, CFG.ASCENT]], [mars, 'earth', [CFG.STACK, CFG.TUG, CFG.LANDER, CFG.ASCENT]],
                [apollo, 'earth', [SATURN.STACK, SATURN.S2, SATURN.S3, SATURN.CSM_LM, SATURN.LM, SATURN.LM_ASCENT, SATURN.CSM]]];
  for (const [level, planet, cfgs] of bare) for (const cfg of cfgs) {
    const { f, took } = enter(level, planet, cfg, planet === 'mars' ? 0.07 : 0.2, planet === 'mars' ? 1.38 : 1);
    assert.match(f.ship.dead ?? 'alive', /Burned up/, level.vehicle.configs[cfg].id + ' at ' + planet);
    assert.ok(took > 0.8 && took < 40, 'slowly enough to watch the bar fill: ' + took);
  }
});

test('heat shields hold, and the heat bar shows it', () => {
  for (const [level, planet, cfg] of [[mars, 'mars', CFG.ENTRY], [mars, 'earth', CFG.CM], [apollo, 'earth', SATURN.CM]]) {
    const { f, peak, fire } = enter(level, planet, cfg, 0.2);
    assert.doesNotMatch(f.ship.dead ?? '', /Burned/);
    assert.ok(peak > 0.2 && peak < 0.9, 'the bar rises, but does not fill: ' + peak);
    if (planet === 'earth') assert.ok(fire > 0.8, 'a fireball at Earth'); else assert.ok(fire < 0.3, 'only a glow at Mars: ' + fire);
  }
  const fast = enter(apollo, 'earth', SATURN.CM, 0.45, 1.38);   // straight home from the Moon
  assert.doesNotMatch(fast.f.ship.dead ?? '', /Burned/);
});

test('the heating rule: real numbers, and nothing for a slow craft', () => {
  const earth = createFlight(mars).system.body('earth').atmosphere, red = createFlight(mars).system.body('mars').atmosphere;
  assert.equal(heatFlux(earth, 1, 25), 0, 'a steady fall near the ground');
  assert.equal(heatFlux(red, 0.016, 15), 0, 'a slow craft low over Mars');
  assert.ok(Math.abs(heatFlux(earth, 0.04, 80) / heatFlux(earth, 0.01, 80) - 2) < 1e-9, 'four times the air, twice the heat');
  assert.ok(heatFlux(earth, 0.1, 80, 4) < heatFlux(earth, 0.1, 80, 1), 'blunt is cooler');
  const settle = v => skinTemperature(COLD, heatFlux(red, 0.003, v), 1e5);
  assert.ok(settle(36) > 750 && settle(36) < 1000, 'low orbit speed at Mars: ' + settle(36));
  assert.ok(Math.abs(skinTemperature(1500, 0, 1e6) - COLD) < 1, 'and it cools down again');
});

test('aerobraking: the tug can lose speed in Mars\'s high air, and the deeper it goes the hotter it gets', () => {
  const pass = low => {
    const f = createFlight(marsLanding), ship = f.ship, m = () => f.system.at(f.t).body('mars');
    ship.cfg = CFG.TUG;
    dive(f, ship, 'mars', 14, low, 1.38);
    const v0 = Math.hypot(ship.vx - m().vx, ship.vy - m().vy);
    let peak = 0;
    for (let i = 0; i < 60 * 90 && !ship.dead; i++) {
      step(f); peak = Math.max(peak, ship.heatH);
      if (i > 60 && Math.hypot(ship.x - m().x, ship.y - m().y) > m().radius + 14 + m().atmosphere.height + 1) break;
    }
    return { dead: ship.dead, peak, lost: v0 - Math.hypot(ship.vx - m().vx, ship.vy - m().vy) };
  };
  const high = pass(0.75), mid = pass(0.55), low = pass(0.47);
  assert.ok(!high.dead && high.peak < 0.5 && high.lost < 1, 'high up: safe, but little speed lost');
  assert.ok(!mid.dead && mid.peak > 0.4 && mid.lost > 2.5, 'lower: ' + JSON.stringify(mid));
  assert.ok(!low.dead && low.peak > 0.65 && low.lost > 6, 'lower still, risky: ' + JSON.stringify(low));
});

test('in the sandboxes the bar fills and nothing is destroyed', () => {
  for (const [level, planet, cfg] of [[solarSandbox, 'mars', CFG.TUG], [sandbox, 'earth', SATURN.CSM]]) {
    const { f, peak } = enter(level, planet, cfg, 0.07, 1.38);
    assert.equal(peak, 1); assert.equal(f.ship.dead, null);
  }
});

test('the tug left in orbit burns up too if its path goes into the air, and the mission is over', () => {
  const f = createFlight(marsLanding);
  update(f, IDLE, DT); mars.stage(f);
  const tug = f.craft[0];
  dive(f, tug, 'mars', tug.half, 0.07, 1.38);
  let hot = 0;
  for (let i = 0; i < 60 * 60 && !f.ship.dead; i++) { step(f); hot = Math.max(hot, tug.temp); }
  assert.match(f.ship.dead, /tug burned up/);
  assert.equal(f.craft.length, 0);
  assert.ok(hot > 700, 'and it is drawn glowing');
});

test('dropped parts burn up on the way in, without ending the mission', () => {
  const f = createFlight(apollo), ship = f.ship;
  Object.assign(ship, { landed: null, x: 0, y: 3000, vx: 57, vy: 0, cfg: SATURN.CM });
  addDebris(f, 'SM', 8, 0, 3000, null);
  dive(f, f.debris[0], 'earth', 4, 0.2);
  for (let i = 0; i < 60 * 30 && f.debris.length; i++) step(f);
  assert.equal(f.debris.length, 0);
  assert.ok(f.particles.length > 0, 'with a puff');
  assert.equal(ship.dead, null);
});

test('a launch heats like any other flight: climb out of the thick air first and it is fine, turn too early and it burns', () => {
  const launch = turnBy => {
    const f = createFlight(apollo), ship = f.ship;
    let peak = 0;
    for (let i = 0; i < 60 * 40 && !ship.dead; i++) {
      const h = Math.hypot(ship.x, ship.y) - 1000 - apollo.vehicle.configs[ship.cfg].len / 2;
      if (h > 375) break;
      ship.ang = Math.atan2(ship.y, ship.x) - Math.min(1, Math.max(0, (h - 15) / (turnBy - 15))) * Math.PI / 2;
      if (f.fuel[ship.cfg] <= 0) apollo.stage(f);
      f.pred = { at: {}, rel: {}, encounters: [] }; f.frameNo = 0;
      update(f, { ...IDLE, thrust: true }, DT);
      peak = Math.max(peak, ship.heatH);
    }
    return { dead: ship.dead, peak };
  };
  const steep = launch(600), flat = launch(150);
  assert.equal(steep.dead, null);
  assert.ok(steep.peak < 0.9, 'warm, not close to failing: ' + steep.peak);
  assert.match(flat.dead ?? 'alive', /Burned up/);
});
