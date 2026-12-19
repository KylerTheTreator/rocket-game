// Mars: leave Earth orbit at the right moment, cross to Mars, brake into orbit round it, fall
// through its thin air on the heat shield, open the parachute, and land. Also two variants: a
// sandbox of the whole solar system with endless fuel, and the landing on its own.
//
// The ship starts in a low orbit round Earth. The cheapest trip (see solar-system.js) leaves
// when Mars is 44 degrees ahead of Earth round the Sun, burning forward from the point of the
// orbit that faces away from the Sun, a little earlier than the point itself.
import { ARES, CFG } from '../../vehicles/ares.js';
import {
  createSolarSystem, departureBurn, HOHMANN_LEAD, MARS_R, MARS_AIR,
} from '../../worlds/solar-system.js';
import { EARTH_R } from '../../worlds/earth-moon.js';
import { addDebris, die, flash, shipConfig, shipHalf } from '../../engine/flight.js';
import { setFocus, followZoom } from '../../engine/camera.js';
import { at, box } from '../../render/view.js';
import { distance } from '../../render/hud.js';
import { wrapAngle } from '../../lib/math.js';

const PARKING = EARTH_R + 500;       // m from Earth's centre: 500 m up, clear of the air (375 m)
const MARS_PARKING = MARS_R + 370;   // m from Mars's centre: just above its air (300 m)
const SAFE_LANDING = 6;              // m/s on Mars
const FLAG = '#e8402f';

// ---------- starts ----------

// Put the ship in a circular orbit round `body` at radius r and angle a, going anticlockwise.
function inOrbit(f, body, r, a, cfg) {
  const v = Math.sqrt(body.mu / r), ship = f.ship;
  Object.assign(ship, { x: body.x + r * Math.cos(a), y: body.y + r * Math.sin(a),
                        vx: body.vx - v * Math.sin(a), vy: body.vy + v * Math.cos(a),
                        ang: a + Math.PI / 2, landed: null, cfg, chute: 0, heatH: 0, dead: null });
  setFocus(f, body.id);
  f.cam.focusHome = body.id;
  f.cam.zoom = followZoom(f);
}

// In orbit round Earth, a little before the point where the burn for Mars starts.
function startAtEarth(f) {
  const earth = f.system.at(f.t).body('earth');
  inOrbit(f, earth, PARKING, departureBurn(PARKING).angle - 0.5, CFG.STACK);
  f.m = { landed: false };
}

// In orbit round Mars, the departure stage long gone and the cruise stage half empty.
function startAtMars(f) {
  const mars = f.system.at(f.t).body('mars');
  inOrbit(f, mars, MARS_PARKING, Math.PI / 2, CFG.CRUISE);
  f.fuel[0] = 0; f.fuel[1] = 0.4;
  f.m = { landed: false };
}

// ---------- the Stage button ----------
// Drop the spent part, whichever the ship is flying as.
const DROPS = [
  { kind: 'DEP', len: 9, next: CFG.CRUISE },
  { kind: 'CRUISE', len: 6, next: CFG.ENTRY },
  { kind: 'SHIELD', len: 0.8, next: CFG.LANDER },
];

function stage(f) {
  const ship = f.ship;
  if (ship.dead || f.done) return;
  const c = ship.cfg, d = DROPS[c];
  if (!d) return;
  if (ship.landed) { flash(f, 'Lift off first.'); return; }
  const ax = Math.cos(ship.ang), ay = Math.sin(ship.ang), oldHalf = ARES.configs[c].len / 2, newHalf = ARES.configs[d.next].len / 2;
  // The dropped part is the bottom of the craft; what is left keeps flying from there.
  const off = -oldHalf + d.len / 2;
  addDebris(f, d.kind, d.len, ship.x + ax * off, ship.y + ay * off, null);
  const shift = -oldHalf + d.len + newHalf;
  ship.x += ax * shift; ship.y += ay * shift;
  ship.cfg = d.next;
  f.pred = null;
}

// ---------- rules ----------

// Touching down on Mars on the lander's legs, slowly enough, is the goal.
function onTouchdown(f, body) {
  if (body.id !== 'mars' || f.done) return;
  if (f.ship.cfg !== CFG.LANDER) { die(f, 'Only the lander can land. The capsule has to drop its heat shield first.', false); return; }
  f.done = true;
  f.m.landed = true;
  f.m.flagAt = Math.atan2(f.ship.y - body.y, f.ship.x - body.x);
  flash(f, 'Touchdown on Mars.');
}

// Whether the predicted path enters the pull of the body with this id.
const meets = (pred, id) => !!pred && pred.encounters.some(e => e.body === id);

// How far Mars is ahead of Earth round the Sun, in radians.
function marsLead(f) {
  const sys = f.system.at(f.t), earth = sys.body('earth'), mars = sys.body('mars');
  return wrapAngle(Math.atan2(mars.y, mars.x) - Math.atan2(earth.y, earth.x));
}

// ---------- what the HUD says ----------

function goal(f, near) {
  const ship = f.ship, c = ship.cfg, pred = f.pred, half = shipHalf(f);
  const mars = f.system.body('mars'), earth = f.system.body('earth');
  const toMars = meets(pred, 'mars');
  if (c === CFG.LANDER) return 'Land on Mars slower than ' + SAFE_LANDING + ' m/s';
  if (c === CFG.ENTRY) {
    if (ship.chute === 1) return 'Drop the heat shield, then burn to land slower than ' + SAFE_LANDING + ' m/s';
    return near === mars && !ship.landed ? 'Open the parachute below ' + shipConfig(f).chute.maxSpeed + ' m/s' : 'Fall into the air and open the parachute';
  }
  if (near === mars) {
    const at = pred && pred.at.mars;
    if (at && at.closed) {
      const low = at.pe || at.near, intoAir = low && low.r - mars.radius - half < MARS_AIR;
      return c === CFG.CRUISE && intoAir ? 'Drop the cruise stage before you reach the air' : 'In orbit: burn against your motion to dip into the air';
    }
    return 'Burn against your motion to be captured by Mars';
  }
  if (near === earth) {
    if (pred && pred.at.earth.closed) return 'In orbit: wait until Mars leads by ' + Math.round(HOHMANN_LEAD * 180 / Math.PI) + '°, then burn forward';
    if (toMars) return 'On course: coast to Mars';
    if (pred && pred.at.earth.impact) return 'Your path hits Earth: burn to lift it';
    return 'Leaving Earth: adjust your burn until the path meets Mars';
  }
  if (toMars) return 'On course: coast to Mars, correct with small burns';
  return 'Line your path up with Mars: small burns, or come back and try again';
}

function status(f, near) {
  const pred = f.pred;
  if (!pred) return null;
  if (near.id === 'earth' || near.id === 'mars') {
    const at = pred.at[near.id];
    if (at.impact) return ['Path hits ' + near.name, '#ff8f8f'];
    if (near.id === 'mars' && near.atmosphere && at.pe && at.pe.r - near.radius - shipHalf(f) < near.atmosphere.height) return ['Path dips into the air', '#ffd166'];
    if (at.closed) return ['Orbiting ' + near.name, '#8df0a8'];
    if (near.id === 'earth' && meets(pred, 'mars')) return ['On course to meet Mars', '#9ad7ff'];
    return ['Leaving ' + near.name, '#c9a6ff'];
  }
  if (near === f.system.primary) {
    if (pred.at.sun.impact) return ['Path hits the Sun', '#ff8f8f'];
    if (meets(pred, 'mars')) return ['On course to meet Mars', '#9ad7ff'];
    if (pred.encounter) return ['On course to meet ' + f.system.body(pred.encounter.body).name, '#9ad7ff'];
    return ['Orbiting the Sun', '#8df0a8'];
  }
  return null;
}

// How close the predicted path comes to Mars's centre, in metres (Infinity when it never gets near).
function marsPass(pred) {
  if (!pred) return Infinity;
  const p = pred.rel.mars;
  let least = Infinity;
  for (let i = 0; i < p.length; i += 2) least = Math.min(least, Math.hypot(p[i], p[i + 1]));
  return least;
}

function hudStats(f) {
  const ship = f.ship, sys = f.system.at(f.t), near = sys.near(ship.x, ship.y), rows = [];
  if (ship.cfg <= CFG.CRUISE && near.id === 'earth') {
    rows.push(['Mars lead', Math.round(marsLead(f) * 180 / Math.PI) + '° (go at ' + Math.round(HOHMANN_LEAD * 180 / Math.PI) + '°)']);
  }
  if (ship.cfg <= CFG.CRUISE && near.id !== 'mars') {
    // Where the path passes Mars, to line up by: it must come within about a kilometre.
    const pass = marsPass(f.pred);
    if (pass < 600000) rows.push(['Mars pass', distance(pass - sys.body('mars').radius)]);
    if (near === sys.primary) {
      const mars = sys.body('mars');
      rows.push(['To Mars', distance(Math.hypot(ship.x - mars.x, ship.y - mars.y))]);
    }
  }
  return rows;
}

const endText = () => ['Welcome to Mars', 'You flew all the way from Earth and landed.'];

// ---------- extra drawing ----------

// A flag where the lander touched down.
function drawOverShip(f) {
  if (!f.done || f.m.flagAt === undefined) return;
  const mars = f.system.at(f.t).body('mars'), a = f.m.flagAt + 7 / mars.radius;
  at(mars.x + Math.cos(a) * mars.radius, mars.y + Math.sin(a) * mars.radius, a, f.cam.s, () => {
    box(-0.08, -3, 0.16, 3, '#ddd');
    box(0.08, -3, 1.6, 1, FLAG);
  });
}

// ---------- the levels ----------

const WARPS = [1, 2, 5, 10, 25, 50, 100, 250, 1000, 5000];

export const mars = {
  id: 'mars',
  title: 'Mars',
  blurb: 'Leave Earth orbit when Mars is in the right place, cross the Sun\'s side of the sky, and land on Mars.',
  world: () => createSolarSystem(),
  vehicle: ARES,
  debrisArt: ARES.parts,
  rules: { unlimitedFuel: false, indestructible: false, goals: true },
  warps: WARPS, zoomMin: 1e-5, fitFocus: true, kilometres: true,
  intro: ['Hold ▲ to fire the engine.', 'Burn forward when Mars is ahead by the angle shown.'],
  start: startAtEarth,
  stage, onTouchdown,
  goal, status, hudStats, endText, drawOverShip,
};

export const marsLanding = {
  ...mars,
  id: 'mars-landing',
  title: 'Mars landing',
  blurb: 'Start in orbit round Mars. Drop into the thin air, open the parachute, and land.',
  intro: ['Hold ▲ to fire the engine.', 'Burn against your motion to drop into the air.'],
  start: startAtMars,
};

export const solarSandbox = {
  ...mars,
  id: 'solar-sandbox',
  title: 'Solar system sandbox',
  blurb: 'The Sun, Earth, the Moon and Mars, with endless fuel. Nothing breaks.',
  rules: { unlimitedFuel: true, indestructible: true, goals: false },
};
