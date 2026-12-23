// Apollo's rules, played out headless: landing, boulders, splashdown, parachute, staging.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, update, openChute, tryDocking } from '../src/engine/flight.js';
import { apollo, returnFromMoon, sandbox } from '../src/levels/apollo/apollo.js';
import { CFG, SATURN_V } from '../src/vehicles/saturn-v.js';
import { isLand } from '../src/worlds/earth-map.js';
import { boulderUnder } from '../src/worlds/moon-surface.js';

const DT = 1 / 60;
const idle = { left: false, right: false, thrust: false };
const run = (f, seconds, until = () => false) => {
  for (let t = 0; t < seconds && !until(); t += DT) update(f, idle, DT);
};
const half = cfg => SATURN_V.configs[cfg].len / 2;

// Put the ship `height` m above the ground of a body at angle a, coming straight down at `speed`.
function dropOnto(f, bodyId, a, height, speed, cfg) {
  const b = f.system.at(f.t).body(bodyId), r = b.radius + half(cfg) + height;
  Object.assign(f.ship, { cfg, landed: null, ang: a, x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r,
                          vx: b.vx - Math.cos(a) * speed, vy: b.vy - Math.sin(a) * speed });
  f.pred = null;
}

test('a gentle Moon landing is safe, a hard one is a crash', () => {
  const soft = createFlight(returnFromMoon);
  dropOnto(soft, 'moon', Math.PI / 2, 0.5, 6.5, CFG.LM);
  run(soft, 2, () => soft.ship.landed);
  assert.equal(soft.ship.landed, 'moon');
  assert.equal(soft.ship.dead, null);
  assert.equal(soft.m.moonLanded, true);
  assert.ok(soft.m.eva, 'the Moon walk starts');

  const hard = createFlight(returnFromMoon);
  dropOnto(hard, 'moon', Math.PI / 2, 0.5, 7.2, CFG.LM);
  run(hard, 2, () => hard.ship.dead);
  assert.match(hard.ship.dead, /^Hit the Moon at 7\.\d m\/s$/);
});

test('a lander foot on a boulder tips it over', () => {
  const f = createFlight(returnFromMoon), moon = f.system.body('moon'), b = moon.boulders[5];
  assert.ok(boulderUnder(moon, b.a, 3.8));
  dropOnto(f, 'moon', b.a, 0.5, 1, CFG.LM);
  run(f, 3, () => f.ship.dead || f.ship.landed);
  assert.match(f.ship.dead, /boulder/);
});

test('the capsule must come down in the sea', () => {
  const angles = Array.from({ length: 720 }, (_, i) => i / 720 * 2 * Math.PI);
  const sea = angles.find(a => !isLand(a)), land = angles.find(a => isLand(a));

  const wet = createFlight(apollo);
  dropOnto(wet, 'earth', sea, 0.5, 2, CFG.CM);
  run(wet, 2, () => wet.m.splash);
  assert.ok(wet.m.splash, 'splashdown');
  run(wet, 10, () => wet.done);
  assert.equal(wet.done, true);
  assert.equal(wet.ship.dead, null);

  const dry = createFlight(apollo);
  dropOnto(dry, 'earth', land, 0.5, 2, CFG.CM);
  run(dry, 2, () => dry.ship.dead);
  assert.match(dry.ship.dead, /on land/);
});

test('the parachute needs air, and rips off if opened too fast', () => {
  const space = createFlight(apollo);
  dropOnto(space, 'earth', 1, 2000, 0, CFG.CM);
  openChute(space);
  assert.equal(space.ship.chute, 0);
  assert.match(space.flashText, /No air/);

  const fast = createFlight(apollo);
  dropOnto(fast, 'earth', 1, 300, 70, CFG.CM);
  openChute(fast);
  assert.equal(fast.ship.chute, 1);
  update(fast, idle, DT);
  assert.equal(fast.ship.chute, 2);
});

test('stages can be dropped at any time: in flight with fuel left in them', () => {
  const f = createFlight(apollo);
  dropOnto(f, 'earth', 1, 2000, 0, CFG.STACK);
  for (const [cfg, n] of [[CFG.S2, 1], [CFG.S3, 2], [CFG.CSM_LM, 3], [CFG.LM, 3], [CFG.LM_ASCENT, 4]]) {
    f.level.stage(f); update(f, idle, DT);
    assert.equal(f.ship.cfg, cfg);
    assert.equal(f.debris.length, n);
    assert.equal(f.ship.dead, null);
  }
  assert.deepEqual(f.debris.map(d => d.kind), ['S1', 'S2', 'S3', 'LMD']);
});

test('stages can be dropped on the pad too: the rest stands on them, and flies from there', () => {
  const f = createFlight(apollo), R = f.system.primary.radius;
  const bottom = () => Math.hypot(f.ship.x, f.ship.y) - R - half(f.ship.cfg);
  f.level.stage(f); run(f, 1);
  assert.equal(f.ship.cfg, CFG.S2);
  assert.equal(f.ship.dead, null);
  assert.ok(Math.abs(bottom() - 17) < 0.1, 'on top of stage 1: ' + bottom());
  f.level.stage(f); run(f, 1);
  assert.ok(Math.abs(bottom() - 28) < 0.1, 'on top of both: ' + bottom());
  assert.ok(f.debris.every(d => d.fixed), 'the dropped parts stay put');
  f.level.stage(f); f.level.stage(f);
  assert.equal(f.ship.cfg, CFG.CSM_LM, 'but the lander rides upside down on the nose: not on the ground');
  const g = createFlight(apollo);
  g.level.stage(g);
  const burn = seconds => { for (let i = 0; i < seconds * 60; i++) update(g, { ...idle, thrust: true }, DT); };
  burn(1);
  assert.ok(g.ship.landed && g.ship.stand > 0, 'full, stage 2 is too heavy for its engine and stays put');
  burn(4);
  assert.equal(g.ship.stand, 0, 'lighter after burning some fuel, it flies off, clear of stage 1');
  assert.equal(g.ship.dead, null);
  assert.equal(g.ship.landed, null);
});

test('undocked too early, the lander can go back to the command module and be whole again', () => {
  const f = createFlight(apollo);
  Object.assign(f.ship, { cfg: CFG.CSM_LM, landed: null, x: 0, y: 2500, vx: 62, vy: 0, ang: 0 });
  f.level.stage(f); update(f, idle, DT);
  const csm = f.craft[0], fuel = f.fuel[4];
  assert.equal(csm.home, 'earth');
  run(f, 5);
  assert.equal(f.m.dock, null, 'undocking does not dock again at once');
  Object.assign(f.ship, { x: csm.x + 30, y: csm.y, vx: csm.vx, vy: csm.vy }); update(f, idle, DT);
  Object.assign(f.ship, { x: csm.x + 9, y: csm.y, vx: csm.vx, vy: csm.vy }); update(f, idle, DT);
  assert.equal(f.m.dock, null, 'nothing happens by itself');
  tryDocking(f);
  assert.ok(f.m.dock);
  run(f, 8, () => !f.m.dock);
  assert.equal(f.ship.cfg, CFG.CSM_LM);
  assert.equal(f.craft.length, 0);
  assert.equal(f.debris.length, 0);
  assert.equal(f.fuel[4], fuel);
});

test('undocking leaves the command module waiting in orbit', () => {
  const f = createFlight(apollo);
  Object.assign(f.ship, { cfg: CFG.CSM_LM, landed: null, x: 0, y: 2500, vx: 60, vy: 0 });
  f.level.stage(f);
  assert.equal(f.ship.cfg, CFG.LM);
  assert.equal(f.craft.length, 1);
  assert.equal(f.craft[0].id, 'csm');
});

test('the sandbox has endless fuel and nothing breaks', () => {
  const f = createFlight(sandbox);
  f.ship.landed = null;
  for (let i = 0; i < 120; i++) update(f, { ...idle, thrust: true }, DT);
  assert.equal(f.fuel[0], 1);
  dropOnto(f, 'earth', Math.PI / 2, 0.5, 40, CFG.S2);
  run(f, 1, () => f.ship.landed);
  assert.equal(f.ship.dead, null);
});

test('launching burns fuel and climbs', () => {
  const f = createFlight(apollo);
  for (let i = 0; i < 120; i++) update(f, { ...idle, thrust: true }, DT);
  assert.ok(f.fuel[0] < 1);
  assert.ok(f.ship.y > f.system.primary.radius + half(CFG.STACK) + 1);
  assert.equal(f.ship.landed, null);
});

test('releasing the capsule leaves the path and the landing point as they were', () => {
  for (const ang of [0, Math.PI / 2, Math.PI]) {
    const f = createFlight(apollo), r = 1700, v = Math.sqrt(f.system.primary.mu / r) * 0.86;
    Object.assign(f.ship, { cfg: CFG.CSM, landed: null, x: 0, y: r, vx: v, vy: 0, ang });
    const lands = () => { f.pred = null; update(f, idle, 1e-6); return f.pred.at.earth.impact; };
    const before = lands();
    f.level.stage(f);
    assert.equal(f.ship.cfg, CFG.CM);
    const after = lands();
    assert.ok(Math.abs(Math.atan2(after.y, after.x) - Math.atan2(before.y, before.x)) * 1000 < 0.5, 'within half a metre');
  }
});
