// The test lab: its numbers reach the game and go back, and every place and re-entry it offers works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, tune, tuneAir, clean } from '../src/lab/params.js';
import { teleport, simulate, PLACES, ENTRIES } from '../src/lab/place.js';
import { createFlight, update } from '../src/engine/flight.js';
import { DRAG } from '../src/engine/physics.js';
import { apollo } from '../src/levels/apollo/apollo.js';
import { mars } from '../src/levels/mars/mars.js';
import { SATURN_V, CFG, BARE_HEATING } from '../src/vehicles/saturn-v.js';
import { createApp } from '../src/app.js';
import { fakeDom } from './helpers/fake-dom.js';

test('every number starts inside its limits, and putting them all in place changes nothing', () => {
  for (const p of PARAMS) assert.ok(p.base >= p.min && p.base <= p.max, p.id);
  const now = () => JSON.stringify([DRAG, SATURN_V.tanks, mars.vehicle.tanks, SATURN_V.configs, mars.vehicle.configs], (k, v) => typeof v === 'number' ? +v.toPrecision(9) : v);
  const before = now(), f = createFlight(mars), air = { ...f.system.body('mars').atmosphere };
  tune({}); tuneAir(f, {});
  assert.equal(now(), before);
  for (const [k, v] of Object.entries(f.system.body('mars').atmosphere)) if (typeof v === 'number') assert.ok(Math.abs(v - air[k]) <= 1e-3 * Math.abs(air[k]) + 1e-9, k);
});

test('a changed number counts, and goes back', () => {
  const limit = BARE_HEATING.limit, drag = DRAG;
  tune(clean({ 'bare.limit': 1000, drag: 28, 'no.such': 3, 'saturn.0.thrust': 1e9 }));
  assert.equal(BARE_HEATING.limit, 1273);
  assert.ok(Math.abs(DRAG / drag - 0.25) < 1e-9);
  assert.equal(SATURN_V.tanks[0].thrust, 40, 'kept inside its limits');
  tune({});
  assert.equal(BARE_HEATING.limit, limit);
  assert.ok(Math.abs(DRAG - drag) < 1e-12);
});

test('every craft can be put in every place', () => {
  for (const level of [apollo, mars]) for (const body of level.world().bodies.map(b => b.id).filter(id => id !== 'sun')) {
    for (const place of Object.keys(PLACES)) level.vehicle.configs.forEach((c, cfg) => {
      const f = teleport(level, null, { body, cfg, place, alt: 500 });
      for (let i = 0; i < 20; i++) update(f, {}, 1 / 60);
      assert.equal(f.ship.dead, null, [level.id, body, place, c.id].join(' '));
      assert.equal(f.system.at(f.t).near(f.ship.x, f.ship.y).id, body);
      if (place === 'ground') assert.equal(f.ship.landed, body);
    });
  }
});

test('a simulated re-entry: skimming comes out again, a bare ship going deep burns, the capsule gets down', () => {
  const run = (cfg, low, chute) => simulate(apollo, null, { body: 'earth', cfg, from: 0, low }, chute);
  assert.equal(run(CFG.CSM, 430).kind, 'out');
  assert.equal(run(CFG.CSM, 200).kind, 'burned');
  const home = run(CFG.CM, 200, 120);
  assert.equal(home.kind, 'down');
  assert.ok(home.heat > 0.4 && home.heat < 1 && home.track.length > 50);
  for (const [body, list] of Object.entries(ENTRIES)) list.forEach((e, from) => assert.ok(simulate(mars, null, { body, cfg: 0, from, low: 200 }).track.length > 5, body + ' from ' + e.name));
});

test('the panel: every tab draws and every button in it can be tapped; off, everything is as before', () => {
  const dom = fakeDom(), app = createApp(dom.document, dom.window), lab = app.lab;
  assert.equal(lab.on, false);
  const card = dom.el('menu').children.find(c => c.dataset.tool === 'lab');
  dom.fire(card.id, 'click');
  assert.ok(lab.on && lab.open && !app.menuOpen);
  const all = e => [e, ...e.children.flatMap(all)];
  const tap = text => { const b = all(dom.el('labHead')).concat(all(dom.el('labBody'))).find(e => e.textContent.includes(text)); assert.ok(b, 'a button "' + text + '"'); dom.fire(b.id, 'click'); };
  const t = app.flight.t; app.step(0.1); assert.equal(app.flight.t, t, 'paused while it is open');
  tap('Drag and heat'); tap('+');
  assert.equal(Object.keys(lab.changed).length, 1);
  tap('Reset all'); assert.equal(Object.keys(lab.changed).length, 0);
  tap('Teleport'); tap('Mars ship'); tap('Lander in shield'); tap('Mars'); tap('Go there');
  assert.equal(lab.open, false);
  app.step(1 / 60); app.render();
  dom.fire('labBtn', 'click');
  tap('Unbreakable'); assert.equal(app.flight.rules.indestructible, true); assert.equal(mars.rules.indestructible, false, 'the mission itself is untouched');
  tap('Re-entry'); tap('Simulate'); tap('Compare depths'); tap('Fly it');
  app.step(1 / 60); app.render();
  assert.ok(app.flight.ship.vx !== 0);
  dom.fire('labBtn', 'click'); tap('Turn the lab off');
  assert.equal(app.flight.rules.indestructible, false);
});
