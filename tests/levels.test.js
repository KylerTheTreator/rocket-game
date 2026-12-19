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
      for (const key of ['len', 'halfWidth', 'flame', 'drag']) assert.equal(typeof c[key], 'number', `config ${i} ${key}`);
      assert.ok(c.tank >= -1 && c.tank < v.tanks.length, `config ${i} tank`);
      assert.equal(typeof c.heating.rate, 'number', `config ${i} heating`);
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
  dom.fire('reset', 'pointerdown');
  assert.equal(app.level, LEVELS[1], 'Reset restarts the same level');
});
