// Heating: every craft, the ones you leave behind and the dropped parts too, on every planet with air.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, update, addDebris } from '../src/engine/flight.js';
import { apollo, sandbox } from '../src/levels/apollo/apollo.js';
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
// of the fire, the heat gained while no fire showed, and
// how long it all took from the first heat.
function enter(level, planet, cfg, low, speed) {
  const f = createFlight(level), ship = f.ship;
  f.craft = []; f.m.docked = false;
  ship.cfg = cfg; ship.ang = Math.PI;
  dive(f, ship, planet, level.vehicle.configs[cfg].len / 2, low, speed);
  let peak = 0, fire = 0, unseen = 0, since = 0;
  for (let i = 0; i < 60 * 90 && !ship.dead && !ship.landed; i++) {
    const before = ship.heatH;
    step(f);
    if (ship.heatH > before && f.heat < 0.02) unseen += ship.heatH - before;
    if (!since && ship.heatH > 0.05) since = f.t;
    peak = Math.max(peak, ship.heatH); fire = Math.max(fire, f.heat);
  }
  return { f, peak, fire, unseen, took: f.t - since };
}

test('no craft of any kind gets through at orbital speed without a heat shield, at Mars or at Earth', () => {
  const bare = [[mars, 'mars', [CFG.STACK, CFG.TUG, CFG.LANDER, CFG.ASCENT]], [mars, 'earth', [CFG.STACK, CFG.TUG, CFG.LANDER, CFG.ASCENT]],
                [apollo, 'earth', [SATURN.STACK, SATURN.S2, SATURN.S3, SATURN.CSM_LM, SATURN.LM, SATURN.LM_ASCENT, SATURN.CSM]]];
  for (const [level, planet, cfgs] of bare) for (const cfg of cfgs) {
    const { f, unseen, took } = enter(level, planet, cfg, 0.2);
    assert.match(f.ship.dead ?? 'alive', /Burned up/, level.vehicle.configs[cfg].id + ' at ' + planet);
    assert.ok(unseen < 0.05, 'and it is seen to burn');
    assert.ok(took > 1.2 && took < 10, 'slowly enough to watch the bar fill: ' + took);
  }
});

test('heat shields hold on a sensible path, and the heat bar shows it', () => {
  for (const [level, planet, cfg] of [[mars, 'mars', CFG.ENTRY], [mars, 'earth', CFG.CM], [apollo, 'earth', SATURN.CM]]) {
    const { f, peak, fire } = enter(level, planet, cfg, 0.2);
    assert.doesNotMatch(f.ship.dead ?? '', /Burned/);
    assert.ok(peak > 0.1 && peak < 0.85, 'the bar rises, but does not fill: ' + peak);
    assert.ok(fire > 0.5);
  }
  // Straight home from the Moon or from Mars is hotter, and still survivable.
  const fast = enter(apollo, 'earth', SATURN.CM, 0.45, 1.38);
  assert.doesNotMatch(fast.f.ship.dead ?? '', /Burned/);
  assert.ok(fast.peak > 0.5, 'the bar passes the middle: ' + fast.peak);
});

test('in the sandboxes the bar fills and nothing is destroyed', () => {
  for (const [level, planet, cfg] of [[solarSandbox, 'mars', CFG.TUG], [sandbox, 'earth', SATURN.CSM]]) {
    const { f, peak } = enter(level, planet, cfg, 0.2);
    assert.equal(peak, 1); assert.equal(f.ship.dead, null);
  }
});

test('the tug left in orbit burns up too if its path goes into the air, and the mission is over', () => {
  const f = createFlight(marsLanding);
  update(f, IDLE, DT); mars.stage(f);
  const tug = f.craft[0];
  dive(f, tug, 'mars', tug.half, 0.3);
  let fire = 0;
  for (let i = 0; i < 60 * 60 && !f.ship.dead; i++) { step(f); fire = Math.max(fire, tug.fire); }
  assert.match(f.ship.dead, /tug burned up/);
  assert.equal(f.craft.length, 0);
  assert.ok(fire > 0.3, 'and it is drawn burning');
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
