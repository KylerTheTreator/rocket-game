// Apollo's rules, played out headless: landing, boulders, splashdown, parachute, staging.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, update, openChute } from '../src/engine/flight.js';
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
  dropOnto(fast, 'earth', 1, 300, 60, CFG.CM);
  openChute(fast);
  assert.equal(fast.ship.chute, 1);
  update(fast, idle, DT);
  assert.equal(fast.ship.chute, 2);
});

test('staging drops the spent stage, but not on the pad', () => {
  const f = createFlight(apollo);
  f.level.stage(f);
  assert.equal(f.ship.cfg, CFG.STACK);
  assert.match(f.flashText, /Lift off first/);
  f.ship.landed = null;
  f.level.stage(f);
  assert.equal(f.ship.cfg, CFG.S2);
  assert.deepEqual(f.debris.map(d => d.kind), ['S1']);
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
