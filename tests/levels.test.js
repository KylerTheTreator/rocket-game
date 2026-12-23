// Every level keeps to the level contract (src/levels/README.md), and every level can be
// played and drawn in the real app without errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/index.js';
import { createApp } from '../src/app.js';
import { fakeDom } from './helpers/fake-dom.js';

test('level ids are unique', () => {
  assert.equal(new Set(LEVELS.map(l => l.id)).size, LEVELS.length);
});

for (const level of LEVELS) {
  test(`level "${level.id}" has what the engine needs`, () => {
    for (const key of ['id', 'title', 'blurb']) assert.equal(typeof level[key], 'string', key);
    for (const key of ['world', 'start', 'stage', 'goal', 'endText']) assert.equal(typeof level[key], 'function', key);
    assert.ok(Array.isArray(level.intro));
    for (const key of ['unlimitedFuel', 'indestructible', 'goals']) assert.equal(typeof level.rules[key], 'boolean', key);
    const v = level.vehicle;
    assert.equal(typeof v.draw, 'function');
    v.configs.forEach((c, i) => {
      for (const key of ['len', 'halfWidth', 'flame']) assert.equal(typeof c[key], 'number', `config ${i} ${key}`);
      assert.ok(c.tank >= -1 && c.tank < v.tanks.length, `config ${i} tank`);
      for (const key of ['nose', 'limit']) assert.equal(typeof c.heating[key], 'number', `config ${i} heating ${key}`);
      assert.equal(typeof c.action, 'string', `config ${i} action`);
    });
    const sys = level.world();
    for (const b of sys.bodies) {
      for (const key of ['id', 'name', 'groundName']) assert.equal(typeof b[key], 'string', `${b.id} ${key}`);
      for (const key of ['radius', 'mu', 'safeLanding']) assert.equal(typeof b[key], 'number', `${b.id} ${key}`);
      assert.equal(typeof b.art.draw, 'function', `${b.id} art`);
    }
  });

  test(`level "${level.id}" plays and draws`, () => {
    const dom = fakeDom();
    const app = createApp(dom.document, dom.window);
    app.start(level);
    app.setMenu(false);
    app.input.thrust = true;
    for (let i = 0; i < 180; i++) { app.step(1 / 60); app.render(); }
    app.input.thrust = false;
    dom.fire('stage', 'pointerdown');
    dom.fire('focus', 'pointerdown');
    dom.fire('cam', 'pointerdown');
    dom.fire('c', 'wheel', { deltaY: 300, deltaMode: 0 });
    for (let i = 0; i < 60; i++) { app.step(1 / 60); app.render(); }
    assert.ok(dom.calls.count > 1000);
    assert.equal(app.flight.ship.dead, null);
  });
}

test('the menu has a card for every level, and a card starts its level', () => {
  const dom = fakeDom();
  const app = createApp(dom.document, dom.window);
  const cards = dom.el('menu').children;
  assert.deepEqual(cards.filter(c => c.dataset.level).map(c => c.dataset.level), LEVELS.map(l => l.id));
  dom.fire(cards[1].id, 'click');
  assert.equal(app.level, LEVELS[1]);
  assert.equal(app.menuOpen, false);
});

test('the menu offers Continue and Restart once a mission has started, and Restart asks first', () => {
  const dom = fakeDom();
  const app = createApp(dom.document, dom.window);
  const shown = id => dom.el(id).style.display !== 'none';
  dom.fire('menuBtn', 'pointerdown');
  assert.equal(shown('resume'), false, 'nothing to continue before a mission is picked');
  const cards = dom.el('menu').children;
  dom.fire(cards.find(c => c.dataset.level === LEVELS[1].id).id, 'click');
  for (let i = 0; i < 30; i++) app.step(1 / 60);
  const flight = app.flight, t = flight.t;

  // Menu, then Continue: the same flight carries on.
  dom.fire('menuBtn', 'pointerdown');
  assert.equal(app.menuOpen, true);
  assert.ok(shown('resume') && shown('restart') && !shown('sure'));
  app.step(1 / 60);
  assert.equal(flight.t, t, 'the flight waits while the menu is open');
  dom.fire('continue', 'click');
  assert.equal(app.menuOpen, false);
  assert.equal(app.flight, flight);

  // Restart asks first; Cancel keeps the flight.
  dom.fire('menuBtn', 'pointerdown');
  dom.fire('restart', 'click');
  assert.ok(shown('sure') && !shown('restart'));
  assert.equal(app.flight, flight);
  dom.fire('sureNo', 'click');
  assert.ok(!shown('sure') && shown('restart'));
  assert.equal(app.flight, flight);

  // Yes starts the same level over.
  dom.fire('restart', 'click');
  dom.fire('sureYes', 'click');
  assert.notEqual(app.flight, flight);
  assert.equal(app.level, LEVELS[1]);
  assert.equal(app.flight.t, 0);
  assert.equal(app.menuOpen, false);

  // Opening the menu again shows Restart, not the question.
  dom.fire('menuBtn', 'pointerdown');
  assert.ok(shown('restart') && !shown('sure'));
});

test('the power slider sets how hard the engine pushes and how fast it burns, and a new mission starts at full', () => {
  const dom = fakeDom(), app = createApp(dom.document, dom.window);
  app.start(LEVELS[0]); app.setMenu(false);
  const { left, right } = dom.el('throttle').getBoundingClientRect(), mid = (left + right) / 2;
  const burned = () => { const f = app.flight, before = f.fuel[0]; app.input.thrust = true; app.step(1 / 60); app.input.thrust = false; return before - f.fuel[0]; };
  const full = burned();
  dom.fire('throttle', 'pointerdown', { clientX: mid });
  app.render();
  assert.equal(dom.el('throttleText').textContent, '50%');
  assert.equal(app.input.thrust, false, 'sliding does not fire the engine');
  assert.ok(Math.abs(burned() / full - 0.5) < 0.01);
  dom.fire('throttle', 'pointermove', { clientX: left - 50 });
  assert.equal(app.input.throttle, 0.1, 'never quite off');
  dom.fire('throttle', 'pointerup');
  dom.fire('throttle', 'pointermove', { clientX: right });
  assert.equal(app.input.throttle, 0.1, 'let go: it stays');
  app.restart();
  assert.equal(app.input.throttle, 1);
});
