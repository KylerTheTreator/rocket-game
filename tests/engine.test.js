// The engine on its own: orbits, air and path prediction, in a plain system with no moons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSystem } from '../src/engine/system.js';
import { atmosphere, density, airAt, rk4, groundContact, DRAG } from '../src/engine/physics.js';
import { predict } from '../src/engine/predict.js';
import { engine } from '../src/engine/flight.js';
import { SATURN_V } from '../src/vehicles/saturn-v.js';
import { ARES } from '../src/vehicles/ares.js';

const R = 1000, MU = 9.81 * R * R;
const planet = (withAir = false) => createSystem({
  primary: { id: 'p', name: 'Planet', groundName: 'ground', radius: R, mu: MU, safeLanding: 8,
             atmosphere: withAir ? atmosphere({ height: 375, scaleHeight: 75, tint: '0,0,0', rim: '#000' }) : null },
  satellites: [],
  escapeRadius: 15 * R,
});
const circular = r => ({ x: 0, y: r, vx: Math.sqrt(MU / r), vy: 0 });

test('a circular orbit keeps its height for a whole turn', () => {
  const sys = planet(), s = circular(1600), period = 2 * Math.PI * Math.sqrt(1600 ** 3 / MU), h = 1 / 120;
  for (let t = 0; t < period; t += h) rk4(sys, s, h, 0, 0, t, 0, 0);
  assert.ok(Math.abs(Math.hypot(s.x, s.y) - 1600) < 0.01);
  assert.ok(Math.hypot(s.x, s.y - 1600) < 2, 'back where it started');
});

test('air is thickest at the ground and ends at the top of the atmosphere', () => {
  const atm = planet(true).primary.atmosphere;
  assert.equal(density(atm, 0), 1);
  assert.equal(density(atm, -5), 1);
  assert.equal(density(atm, 375), 0);
  assert.ok(density(atm, 100) > density(atm, 200));
  assert.equal(airAt(planet(false), 0, R + 10, 0).rho, 0, 'no atmosphere, no air');
});

test('the cushion: the air at the bottom thins only a little, then it halves and halves', () => {
  const air = atmosphere({ height: 400, scaleHeight: 20 / Math.LN2, cushion: 80, cushionTop: 0.7 });
  assert.equal(density(air, 0), 1);
  assert.ok(Math.abs(density(air, 80) - 0.7) < 1e-3);
  assert.ok(Math.abs(density(air, 100) - 0.35) < 1e-3);
  assert.equal(density(air, 400), 0);
  for (let h = 0; h < 400; h += 5) assert.ok(density(air, h + 5) < density(air, h));
});

test('drag slows a craft moving through air', () => {
  const sys = planet(true), s = { x: 0, y: R + 50, vx: 100, vy: 0 }, h = 1 / 120;
  for (let t = 0; t < 1; t += h) rk4(sys, s, h, 0, 0, t, 9.81 / 3600, 0);
  assert.ok(s.vx < 99);
});

test('every craft falls steadily at 14 m/s near Earth\'s ground', () => {
  const sys = planet(true), v = 17, s = { x: 0, y: R + 2, vx: 0, vy: -v }, h = 1 / 120;
  for (let t = 0; t < 20; t += h) { rk4(sys, s, h, 0, 0, t, DRAG, 0); s.y = R; s.x = 0; }
  assert.ok(Math.abs(-s.vy - 14) < 0.1, 'falls at ' + -s.vy);
});

test('ground contact stops a craft and reports how fast it hit', () => {
  const sys = planet(), o = { x: 0, y: R + 1, vx: 0, vy: -12 };
  const hit = groundContact(sys, o, 2, 1 / 120);
  assert.equal(hit.body.id, 'p');
  assert.equal(hit.speed, 12);
  assert.equal(o.y, R + 2);
  assert.equal(o.vy, 0);
});

test('the predicted path of a circular orbit closes, with matching high and low points', () => {
  const sys = planet(), pred = predict(sys, circular(1600), 0, 0, 0), at = pred.at.p;
  assert.equal(at.closed, true);
  assert.equal(at.impact, null);
  assert.equal(pred.escape, false);
  assert.ok(Math.abs(pred.minR - 1600) < 0.5 && Math.abs(pred.maxR - 1600) < 0.5);
});

test('an elliptical path marks its high and low points, and a low path hits the ground', () => {
  const sys = planet(), s = circular(1600);
  s.vx *= 1.1;
  const at = predict(sys, s, 0, 0, 0).at.p;
  assert.ok(at.ap.r > 1900 && Math.abs(at.pe.r - 1600) < 5, `high ${at.ap.r}, low ${at.pe.r}`);
  s.vx *= 0.6;
  const low = predict(sys, s, 0, 0, 0).at.p;
  assert.ok(low.impact, 'hits the ground');
  assert.ok(Math.abs(Math.hypot(low.impact.x, low.impact.y) - R) < 1e-9);
});

test('a fast enough path escapes', () => {
  const sys = planet(), s = circular(1600);
  s.vx *= 1.5;   // above escape speed (sqrt 2 = 1.41 times circular)
  assert.equal(predict(sys, s, 0, 0, 0).escape, true);
});

test('a moon moves on its orbit and has a sphere of influence', () => {
  const sys = createSystem({
    primary: { id: 'p', radius: R, mu: MU },
    satellites: [{ id: 'm', radius: 100, mu: MU / 100, orbit: { distance: 5000, phase: 0 } }],
    escapeRadius: 15 * R,
  });
  const m = sys.at(0).body('m');
  assert.equal(m.x, 5000); assert.equal(m.y, 0);
  assert.ok(m.vy > 0, 'moving anticlockwise');
  assert.ok(m.soi > 100 && m.soi < 5000);
  assert.equal(sys.near(5000, m.soi / 2), m);
  assert.equal(sys.near(0, 2000), sys.primary);
});

test('the push grows as a tank empties, and a full tank gives the speed it says', () => {
  for (const T of [...SATURN_V.tanks, ...ARES.tanks]) {
    assert.ok(Math.abs(engine(T, 1).push - T.thrust) < 1e-9, T.name + ' starts at its stated push');
    assert.ok(Math.abs(engine(T, 0).push - T.thrust * (T.ratio || 1)) < 1e-9, T.name + ' ends as much stronger as the craft is lighter');
    let fuel = 1, speed = 0, last = 0;
    const h = 1 / 1000;
    while (fuel > 0) {
      const e = engine(T, fuel);
      assert.ok(e.push >= last - 1e-9, T.name + ' never weakens');
      last = e.push; speed += e.push * h; fuel -= e.flow * h;
    }
    assert.ok(Math.abs(speed - T.dv) < 0.1, T.name + ' gave ' + speed.toFixed(2) + ' of ' + T.dv);
  }
});
