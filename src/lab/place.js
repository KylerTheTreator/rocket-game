// The test lab's flying: put a craft anywhere, set up a re-entry, and work one out ahead of time.
import { createFlight, update, openChute, shipDrag, shipHalf } from '../engine/flight.js';
import { setFocus, setCamFree, followZoom } from '../engine/camera.js';
import { airAt, G0 } from '../engine/physics.js';

const DT = 1 / 60;

// A fresh flight of `level` with nothing going on: no docking, no other craft.
function blank(level, prepare) {
  const f = createFlight(level);
  prepare?.(f);
  f.craft = []; f.debris = []; f.flashText = '';
  if ('docked' in f.m) Object.assign(f.m, { docked: false, refueling: false, refueled: true });
  f.fuel = f.fuel.map(() => 1);
  f.hasThrusted = true;   // no opening hints
  return f;
}
function put(f, body, cfg, r, a, vr, vt, ang, landed = null) {
  const c = Math.cos(a), s = Math.sin(a);
  Object.assign(f.ship, { x: body.x + r * c, y: body.y + r * s, vx: body.vx + vr * c - vt * s, vy: body.vy + vr * s + vt * c,
                          ang, cfg, landed, chute: 0, heatH: 0, dead: null, stand: 0 });
}
function look(f, body) {
  setFocus(f, body.id); f.cam.focusHome = body.id;
  if (f.cam.free) setCamFree(f, false);
  f.cam.zoom = Math.min(4, followZoom(f));
}

export const PLACES = { orbit: 'In orbit', ground: 'On the ground', drop: 'Falling from rest', dock: 'Near the docking target' };

// place: a key of PLACES; alt: metres above the ground. A lander also gets its ride home, waiting in orbit
// (level.waiting makes it; level.waitingOrbit is how high it flies).
export function teleport(level, prepare, { body: id, cfg, place, alt }) {
  const f = blank(level, prepare), b = f.system.at(0).body(id), half = level.vehicle.configs[cfg].len / 2;
  const a = Math.PI / 2, air = b.atmosphere?.height ?? 0;
  const orbit = r => Math.sqrt(b.mu / r);
  const wait = level.waiting && b.id === level.waiting.home, rw = b.radius + (level.waiting?.orbit ?? 0);
  if (wait && level.waiting.configs.includes(cfg)) {
    const w = place === 'dock' ? a + 120 / rw : a - 0.35, v = orbit(rw);
    f.craft.push(level.waiting.make({ x: b.x + rw * Math.cos(w), y: b.y + rw * Math.sin(w), vx: b.vx - v * Math.sin(w), vy: b.vy + v * Math.cos(w), ang: w + Math.PI / 2 }));
  }
  if (place === 'ground') put(f, b, cfg, b.radius + half, a, 0, 0, a, b.id);
  else if (place === 'drop') put(f, b, cfg, b.radius + half + alt, a, 0, 0, a);
  else {
    const r = place === 'dock' ? (wait ? rw : b.radius + air + 100) : b.radius + Math.max(alt, half + 1);
    put(f, b, cfg, r, a, 0, orbit(r), a + Math.PI / 2);
  }
  look(f, b);
  return f;
}

// Where a re-entry comes from. far: the high point of the orbit it left, metres above the ground; or
// fast: the speed (m/s) it still had far from the planet.
export const ENTRIES = {
  earth: [{ name: 'Low orbit', far: 500 }, { name: 'The Moon', far: 6000 }, { name: 'Mars', fast: 45 }],
  mars: [{ name: 'Low orbit', far: 370 }, { name: 'Earth', fast: 21 }],
};

// At the top of the air, on the way down a path that would pass `low` metres above the ground if there were no air.
export function startEntry(level, prepare, { body: id, cfg, from, low }) {
  const f = blank(level, prepare), b = f.system.at(0).body(id), E = ENTRIES[id][from];
  const r = b.radius + b.atmosphere.height + 1, rp = b.radius + low;
  const energy = E.fast ? E.fast ** 2 / 2 : -b.mu / (Math.max(b.radius + E.far, r + 20) + rp);
  const v = Math.sqrt(2 * (energy + b.mu / r)), vp = Math.sqrt(2 * (energy + b.mu / rp));
  const vt = Math.min(v, rp * vp / r), vr = -Math.sqrt(v * v - vt * vt), a = Math.PI / 2;
  put(f, b, cfg, r, a, vr, vt, a + Math.atan2(vt, vr) + Math.PI);   // tail first
  look(f, b);
  return f;
}

// How hard the air pushes on the ship now, in g.
export function airG(f) {
  const { rho } = airAt(f.system.at(f.t), f.ship.x, f.ship.y);
  return shipDrag(f) * rho * (f.air.vx ** 2 + f.air.vy ** 2) / G0;
}

const LONGEST = 150;   // s
// Fly it with the engine off, opening the parachute at `chuteAt` metres (0: never). Returns the track,
// ten points a second, and what happened.
export function simulate(level, prepare, entry, chuteAt = 0) {
  const f = startEntry(level, prepare, entry), ship = f.ship, top = f.system.at(0).body(entry.body).atmosphere.height;
  f.rules = { ...f.rules, indestructible: false };
  const track = [], half = shipHalf(f);
  const out = { track, heat: 0, g: 0, temp: 0, end: 'Still in the air after ' + LONGEST + ' s', kind: 'air', lost: 0, captured: false };
  let v0 = 0, v = 0;
  for (let i = 0; i < LONGEST * 60; i++) {
    f.pred = { at: {}, rel: {}, encounters: [] }; f.frameNo = 0;   // drawing the path ahead is slow, and not needed
    const last = v;
    update(f, { left: false, right: false, thrust: false }, DT);
    const b = f.system.at(f.t).body(entry.body), x = ship.x - b.x, y = ship.y - b.y, r = Math.hypot(x, y), h = r - b.radius;
    v = Math.hypot(ship.vx - b.vx, ship.vy - b.vy);
    if (!i) v0 = v;
    out.heat = Math.max(out.heat, ship.heatH); out.temp = Math.max(out.temp, f.temp);
    if (ship.dead || ship.landed) {
      const burned = ship.heatH >= 1;
      out.kind = burned ? 'burned' : 'down';
      out.end = burned ? 'Burned up at ' + Math.round(h) + ' m' : 'Reached the ground at ' + last.toFixed(0) + ' m/s';
      break;
    }
    const g = airG(f);
    out.g = Math.max(out.g, g);
    if (i % 6 === 0) track.push({ t: f.t, h, v, heat: ship.heatH, g });
    if (chuteAt && !ship.chute && h - half < chuteAt && level.vehicle.configs[ship.cfg].chute) openChute(f);
    if (h > top + 2) {
      out.captured = v * v / 2 < b.mu / r; out.lost = v0 - v; out.kind = 'out';
      out.end = 'Back out of the air, ' + out.lost.toFixed(1) + ' m/s slower, ' + (out.captured ? 'in orbit' : 'not captured');
      break;
    }
  }
  return out;
}
