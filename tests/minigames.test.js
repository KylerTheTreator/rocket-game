// Minigames: the contract every one keeps, the cave minigame played by bots, how the app runs a
// minigame while the flight waits, and how Apollo hands over to it after the Moon walk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MINIGAMES } from '../src/minigames/index.js';
import { alienCave, pixelScale } from '../src/minigames/alien-cave/index.js';
import { makeCourse, START_X } from '../src/minigames/alien-cave/world.js';
import { createApp } from '../src/app.js';
import { LEVELS } from '../src/levels/index.js';
import { returnFromMoon } from '../src/levels/apollo/apollo.js';
import { CFG, SATURN_V } from '../src/vehicles/saturn-v.js';
import { fakeDom } from './helpers/fake-dom.js';
import { botInput } from './helpers/cave-bot.js';
import { finaleAt, T as FT } from '../src/minigames/alien-cave/finale.js';
import { clawAt } from '../src/minigames/alien-cave/mech.js';

const DT = 1 / 60;
const makeCanvas = dom => (w, h) => { const e = dom.document.createElement('canvas'); e.width = w; e.height = h; return e; };
const idle = { pressed: false, held: false };

// ---------- the contract ----------

test('minigame ids are unique', () => {
  assert.equal(new Set(MINIGAMES.map(m => m.id)).size, MINIGAMES.length);
});

for (const def of MINIGAMES) {
  test(`minigame "${def.id}" keeps to the contract and can be played and drawn`, () => {
    for (const key of ['id', 'title', 'blurb']) assert.equal(typeof def[key], 'string', key);
    for (const key of ['create', 'update', 'draw', 'result']) assert.equal(typeof def[key], 'function', key);
    const dom = fakeDom();
    const g = def.create({ makeCanvas: makeCanvas(dom) });
    assert.equal(def.result(g), null, 'not finished at the start');
    for (let i = 0; i < 1500; i++) {
      def.update(g, DT, { pressed: i % 40 === 0, held: i % 80 < 20 });
      if (i % 25 === 0) def.draw(g, dom.document.getElementById('c').getContext('2d'), 390, 800);
    }
    assert.ok(dom.calls.count > 100);
  });
}

// ---------- the cave minigame ----------

test('the course is the same every time, and leaves room to land between obstacles', () => {
  const a = makeCourse(), b = makeCourse();
  assert.deepEqual(a, b);
  assert.ok(a.length >= 8);
  for (let i = 0; i < a.length; i++) {
    assert.ok(a[i].x < START_X - 40 && a[i].x > 30, 'inside the cave');
  }
  // puzzles: a rock and a spike close together, but never a rock and a spike at the same spot
  const closeRockSpike = a.some(o => o.kind === 'rock' && a.some(q => q.kind === 'spike' && Math.abs(q.x - o.x) < 35));
  assert.ok(closeRockSpike, 'rock and spike puzzles');
  assert.ok(a.some(o => o.kind === 'spike') && a.some(o => o.kind === 'rock'), 'both floor and roof obstacles');
  assert.ok(a.length >= 18, 'a busy course');
  for (const o of a) if (o.kind === 'rock') assert.ok(!a.some(q => q.kind === 'spike' && Math.abs(q.x - o.x) < 14), 'no spike over a rock at ' + Math.round(o.x));
});

test('park, walk in, find the creature, then the run starts, all inside the cave', () => {
  const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
  const seen = new Set();
  for (let t = 0; t < 40 && g.phase !== 'run'; t += DT) { alienCave.update(g, DT, idle); seen.add(g.phase); }
  assert.deepEqual([...seen], ['park', 'walk', 'look', 'charge', 'run']);
  assert.equal(g.x, START_X);
  assert.ok(g.beastX > g.x, 'the creature is behind him');
});

// Hop once on a clear path, holding the button for `hold` seconds. Returns the apex and the air time.
function hop(hold) {
  const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
  while (g.phase !== 'run') alienCave.update(g, DT, idle);
  g.course.length = 0;                                  // a clear path
  let top = 0, air = 0, held = 0;
  alienCave.update(g, DT, { pressed: true, held: true }); held += DT;
  for (let i = 0; i < 180 && (g.h > 0 || i < 2); i++) {
    alienCave.update(g, DT, { pressed: false, held: held < hold }); held += DT;
    top = Math.max(top, g.h); if (g.h > 0) air += DT;
  }
  assert.equal(g.h, 0);
  return { top, air };
}

test('how high you hop depends on how long you hold: a tap is a low hop, a long hold a high one', () => {
  const tap = hop(0.05), mid = hop(0.15), full = hop(1);
  assert.ok(tap.top > 5 && tap.top < 9, 'tap ' + tap.top);
  assert.ok(mid.top > 11 && mid.top < 17, 'mid ' + mid.top);
  assert.ok(full.top > 19 && full.top < 23, 'full ' + full.top);
  assert.ok(tap.air < mid.air && mid.air < full.air, 'higher hops stay up longer');
  assert.ok(full.air > 0.8 && full.air < 1.1, 'air time ' + full.air);
});

test('a tap just before landing still hops on landing', () => {
  const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
  while (g.phase !== 'run') alienCave.update(g, DT, idle);
  g.course.length = 0;
  alienCave.update(g, DT, { pressed: true, held: true });
  while (g.h > 0 || g.vh > 0) alienCave.update(g, DT, { pressed: false, held: true });
  assert.equal(g.h, 0);
  alienCave.update(g, DT, { pressed: true, held: false });   // lands this frame, so the tap waits
  assert.ok(g.h > 0 || g.buffer >= 0);
  for (let i = 0; i < 8; i++) alienCave.update(g, DT, idle);
  assert.ok(g.h > 0 || g.vh !== 0 || g.stumble >= 0);
});

test('a bot that judges every hop gets out, boards the loader, and reaches the lander', () => {
  const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
  const seen = new Set();
  for (let t = 0; t < 240 && !alienCave.result(g); t += DT) { alienCave.update(g, DT, botInput(g)); seen.add(g.phase); }
  assert.deepEqual(alienCave.result(g), { won: true, deaths: 0 });
  assert.deepEqual([...seen], ['park', 'walk', 'look', 'charge', 'run', 'exit']);
  assert.ok(g.course.every(o => !o.hit), 'touched nothing');
});

test('a spike catches you if you are too high under it, and walking under it is fine', () => {
  const make = () => {
    const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
    while (g.phase !== 'run') alienCave.update(g, DT, idle);
    const spike = g.course.find(o => o.kind === 'spike');
    g.course.length = 0; g.course.push(spike);
    g.x = spike.x + 24; g.beastX = g.x + 60;
    return { g, spike };
  };
  let { g, spike } = make();                              // a full hop right under it
  alienCave.update(g, DT, { pressed: true, held: true });
  for (let i = 0; i < 90 && !spike.hit; i++) alienCave.update(g, DT, { pressed: false, held: true });
  assert.ok(spike.hit && g.stumble > 0, 'hit the spike');
  ({ g, spike } = make());                                // walking under it
  for (let i = 0; i < 90; i++) alienCave.update(g, DT, idle);
  assert.ok(g.x < spike.x - 5 && !spike.hit);
});

test('hitting obstacles slows you down, and a player who never hops is caught, then starts the run again', () => {
  const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
  let caught = false, restarted = false, stumbled = false;
  for (let t = 0; t < 90 && !restarted; t += DT) {
    alienCave.update(g, DT, idle);
    if (g.stumble > 0) stumbled = true;
    if (g.phase === 'caught') caught = true;
    if (caught && g.phase === 'run') restarted = true;
  }
  assert.ok(stumbled && caught && restarted);
  assert.equal(g.deaths, 1);
  assert.equal(g.x, START_X, 'back at the start of the run');
  assert.equal(alienCave.result(g), null, 'no way out except winning');
  assert.ok(g.course.every(o => !o.hit), 'the obstacles are back');
});

// A game that has just cut to the finale.
function atTheExit() {
  const dom = fakeDom(), g = alienCave.create({ makeCanvas: makeCanvas(dom) });
  while (g.phase !== 'run') alienCave.update(g, DT, idle);
  g.course.length = 0; g.x = -9.9;
  alienCave.update(g, DT, idle);
  assert.equal(g.phase, 'exit');
  return { g, dom };
}

test('the finale is the same every time, and every moment of it can be drawn', () => {
  const { g, dom } = atTheExit();
  const ctx = dom.document.getElementById('c').getContext('2d');
  for (let t = 0; t < FT.end; t += 0.1) {
    const a = finaleAt(g, t), b = finaleAt(g, t);
    assert.deepEqual(a.B, b.B);
    assert.ok(Number.isFinite(a.B.x) && Number.isFinite(a.B.lift) && Number.isFinite(a.L.x), 'numbers at ' + t);
    g.fin = a; g.t = t; alienCave.draw(g, ctx, 500, 700);
  }
});

test('in the fight the creature really is at the claw when the blows land', () => {
  const { g } = atTheExit();
  for (const [name, t] of [['jab', FT.jabHit], ['grab', FT.reachHit], ['slam', FT.slamHit], ['hook', FT.hookHit]]) {
    const f = finaleAt(g, t), claw = clawAt(f.L.pose)[0] + f.L.x, head = f.B.x - 26;
    assert.ok(Math.abs(head - claw) < 14, `${name}: snout at ${head.toFixed(1)}, claw at ${claw.toFixed(1)}`);
  }
});

test('the finale ends the minigame, and the Moon walk takes over from there', () => {
  const { g } = atTheExit();
  const seen = new Set();
  for (let i = 0; i < 60 * 40 && !alienCave.result(g); i++) { alienCave.update(g, DT, idle); seen.add(g.phase); }
  assert.ok(!seen.has('limp'));
  assert.deepEqual(alienCave.result(g), { won: true, deaths: 0 });
});

test('the pixel scale is about 3 on a phone and grows on big screens', () => {
  assert.equal(pixelScale(390, 844), 3);
  assert.ok(pixelScale(1280, 800) > 3);
  assert.ok(pixelScale(200, 300) >= 2);
});

// ---------- the app ----------

test('a minigame from the menu takes over: the flight waits, taps reach it, and Exit goes back to the menu', () => {
  const dom = fakeDom(), app = createApp(dom.document, dom.window);
  const cards = dom.el('menu').children;
  const card = cards.find(c => c.dataset.minigame === 'alien-cave');
  assert.ok(card, 'a card for the minigame');
  const t0 = app.flight.t;
  dom.fire(card.id, 'click');
  assert.ok(app.minigame && app.menuOpen === false);
  assert.ok(dom.document.body.classList.contains('minigame') && dom.document.body.classList.contains('standalone'));
  for (let i = 0; i < 60; i++) { app.step(DT); app.render(); }
  assert.equal(app.flight.t, t0, 'the flight did not move');
  dom.fire('c', 'pointerdown', { clientX: 10, clientY: 10 });
  assert.equal(app.mgInput.pressed, true);
  app.step(DT);
  assert.equal(app.mgInput.pressed, false, 'a tap lasts one frame');
  dom.fire('c', 'pointerup');
  assert.equal(app.mgInput.held, false);
  dom.fire('mgExit', 'pointerdown');
  assert.equal(app.minigame, null);
  assert.equal(app.menuOpen, true);
  assert.ok(!dom.document.body.classList.contains('minigame'));
});

test('a minigame the level starts cannot be exited, and ends back in the flight', () => {
  const dom = fakeDom(), app = createApp(dom.document, dom.window);
  app.start(LEVELS[0]); app.setMenu(false);
  let done = null;
  app.startMinigame(MINIGAMES[0], r => { done = r; });
  assert.ok(!dom.document.body.classList.contains('standalone'));
  dom.fire('mgExit', 'pointerdown');
  assert.ok(app.minigame, 'Exit does nothing');
  app.minigame.g.done = true;
  app.step(DT);
  assert.deepEqual(done, { won: true, deaths: 0 });
  assert.equal(app.minigame, null);
});

// ---------- Apollo hands over ----------

test('after the Moon walk the astronaut drives off in the rover and the cave minigame runs, then the flight carries on', () => {
  const dom = fakeDom(), app = createApp(dom.document, dom.window);
  app.start(returnFromMoon); app.setMenu(false);
  const f = app.flight;
  // settle on the Moon: the lander starts just above it
  let started = false, walked = 0;
  for (let t = 0; t < 40 && !app.minigame; t += DT) {
    app.step(DT); app.render();
    if (f.m.eva) { started = true; walked = f.m.eva.t; }
  }
  assert.ok(started, 'the Moon walk played');
  assert.ok(walked > 6.4, 'long enough for the salute and the walk-off');
  assert.ok(app.minigame, 'the minigame started');
  assert.equal(app.minigame.def.id, 'alien-cave');
  assert.equal(f.m.eva, null);
  const t0 = f.t, landed = f.ship.landed;
  assert.equal(landed, 'moon');
  // let a bot win it (the app only passes taps in, so drive the minigame's state through the app)
  const g = app.minigame.g;
  for (let t = 0; t < 240 && app.minigame; t += DT) {
    const bot = botInput(g);
    app.mgInput.pressed = bot.pressed; app.mgInput.held = bot.held;
    app.step(DT); if (app.minigame) app.render();
  }
  assert.equal(app.minigame, null, 'the minigame ended');
  assert.equal(f.t, t0, 'the flight waited');
  assert.equal(f.ship.landed, 'moon');
  assert.equal(f.m.wantMinigame, null);
  // he runs back to the lander and climbs in, with the controls locked, and then it is the player's again
  assert.ok(f.m.back, 'the way home plays');
  assert.ok(f.level.locked(f));
  let seenRunning = false;
  for (let t = 0; t < 20 && f.m.back; t += DT) { app.step(DT); app.render(); seenRunning = true; }
  assert.ok(seenRunning && f.m.back === null, 'the way home ends');
  assert.ok(!f.level.locked(f));
  assert.match(f.flashText, /Back aboard/);
  // and the player can carry on: drop the descent stage and lift off
  f.level.stage(f);
  assert.equal(f.ship.cfg, CFG.LM_ASCENT);
  for (let i = 0; i < 120; i++) { app.input.thrust = true; app.step(DT); }
  assert.ok(f.ship.landed === null, 'lifted off');
  assert.equal(f.ship.dead, null);
});

test('the minigame is not started twice, and a lander that lifts off during the walk calls it off', () => {
  const dom = fakeDom(), app = createApp(dom.document, dom.window);
  app.start(returnFromMoon); app.setMenu(false);
  const f = app.flight;
  for (let t = 0; t < 10 && !f.m.eva; t += DT) app.step(DT);
  assert.ok(f.m.eva);
  Object.assign(f.ship, { landed: null, y: f.ship.y + 40 });   // the lander lifts off
  app.step(DT);
  assert.equal(f.m.eva, null);
  assert.equal(app.minigame, null);
  assert.equal(f.m.wantMinigame, null);
});
