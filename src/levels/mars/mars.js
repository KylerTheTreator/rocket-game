// Mars, there and back. A transfer tug carrying a command module and a Mars lander starts docked
// to a refuelling station in Earth orbit. Fill the tanks, undock, leave at the right moment, cross
// to Mars and brake into orbit. Undock the lander and take it down: burn into the thin air, open
// the parachute, drop the heat shield, and brake with the engine. Leave the descent stage behind,
// lift off in the ascent vehicle, and dock with the tug and command module waiting in orbit. The
// tug burns for Earth, you release the command module, and it comes down in the sea.
//
// Also three variants: the second half of the trip from the surface of Mars, the landing on its own
// from Mars orbit, and a sandbox of the whole solar system with endless fuel.
//
// The cheapest trip (see solar-system.js) leaves when Mars is ahead of Earth round the Sun by a set
// angle, burning forward from near the point of the orbit that faces away from the Sun.
import { ARES, CFG, ENTRY_LEN, TUG_LEN, DESCENT_LEN, SHIELD_LEN } from '../../vehicles/ares.js';
import {
  createSolarSystem, departureBurn, HOHMANN_LEAD, RETURN_LEAD, MARS_R,
} from '../../worlds/solar-system.js';
import { EARTH_R } from '../../worlds/earth-moon.js';
import { isLand } from '../../worlds/earth-map.js';
import { dropBottom, die, flash, setWarp, findCraft, removeCraft, shipConfig, shipHalf } from '../../engine/flight.js';
import { setFocus, followZoom } from '../../engine/camera.js';
import { at, box } from '../../render/view.js';
import { distance } from '../../render/hud.js';
import { wrapAngle } from '../../lib/math.js';
import { startSplashdown, updateSplashdown, drawSplashdown } from '../apollo/scenes.js';
import { DOCK_SPEED, dockChance } from '../docking.js';
import { startDocking, updateDocking, drawDockingFlash } from './docking.js';

const PARKING = EARTH_R + 500;       // m from Earth's centre: 500 m up, clear of the air (455 m)
const MARS_PARKING = MARS_R + 370;   // m from Mars's centre: just above its air (340 m)
const SAFE_LANDING = 6;              // m/s on Mars
const DOCK_DIST = 24;                // m, centre to centre: the lander's nose all but touches the tug's
const REFUEL_RATE = 0.35;            // of a tank per second
const STATION_RING = 50;             // m, centre to centre: the circle round the station in which the tug can dock
const STATION_GAP = 6;               // m between the docked ship and the station
const DEG = 180 / Math.PI;
const FLAG = '#e8402f';
const MODULE_COLOR = '#8df0a8';
const STATION_COLOR = '#9ad7ff';

const len = cfg => ARES.configs[cfg].len;
const isLander = cfg => cfg === CFG.ENTRY || cfg === CFG.LANDER || cfg === CFG.ASCENT;
const bodyNow = (f, id) => f.system.at(f.t).body(id);

// The tug and command module, waiting in orbit while the lander is away.
function tugCraft(state) {
  return { id: 'csm', name: 'Tug', home: 'mars', cfg: CFG.TUG, half: len(CFG.TUG) / 2, color: MODULE_COLOR,
           pathColor: 'rgba(140,240,170,.7)', ring: DOCK_DIST, pred: null, ...state };
}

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

const freshState = () => ({ docked: false, refueling: false, refueled: true, marsLanded: false, flagAt: undefined,
                            dock: null, splash: null, dockAngle: 0, berth: null });

// Docked to the station, tanks nearly empty, a little before the point where the burn for Mars starts.
function startAtEarth(f) {
  const earth = bodyNow(f, 'earth'), a = departureBurn(PARKING).angle - 0.5;
  inOrbit(f, earth, PARKING, a, CFG.STACK);
  // The station is a little ahead of the ship on the same orbit, so they stay side by side.
  const stHalf = len(CFG.STATION) / 2, gap = len(CFG.STACK) / 2 + stHalf + STATION_GAP, da = gap / PARKING, sa = a + da;
  const v = Math.sqrt(earth.mu / PARKING);
  f.craft.push({ id: 'station', name: 'Station', home: 'earth', cfg: CFG.STATION, half: stHalf, color: STATION_COLOR,
                 pathColor: 'rgba(150,210,255,.6)', ring: STATION_RING, circle: false, pred: null, marker: false,
                 x: earth.x + PARKING * Math.cos(sa), y: earth.y + PARKING * Math.sin(sa),
                 vx: earth.vx - v * Math.sin(sa), vy: earth.vy + v * Math.cos(sa), ang: sa + Math.PI / 2 });
  f.fuel[0] = 0.12;
  f.m = { ...freshState(), docked: true, refueled: false, dockAngle: da };
}

// The same orbit round Earth with no station and endless fuel, for the sandbox.
function startSandbox(f) {
  inOrbit(f, bodyNow(f, 'earth'), PARKING, departureBurn(PARKING).angle - 0.5, CFG.STACK);
  f.m = freshState();
}

// In orbit round Mars with the whole stack, the tug part-fuelled.
function startAtMars(f) {
  inOrbit(f, bodyNow(f, 'mars'), MARS_PARKING, Math.PI / 2, CFG.STACK);
  f.fuel[0] = 0.5;
  f.m = freshState();
}

// Standing on Mars by the flag, the tug and command module in a low orbit a little behind, so they come overhead.
function startOnMars(f) {
  const mars = bodyNow(f, 'mars'), a = Math.PI / 2, h = MARS_R + len(CFG.LANDER) / 2;
  setFocus(f, 'mars'); f.cam.focusHome = 'mars';
  Object.assign(f.ship, { x: mars.x + Math.cos(a) * h, y: mars.y + Math.sin(a) * h, vx: mars.vx, vy: mars.vy, ang: a,
                          landed: 'mars', cfg: CFG.LANDER, chute: 0, heatH: 0, dead: null });
  const ca = a - 0.35, v = Math.sqrt(mars.mu / MARS_PARKING);
  f.craft.push(tugCraft({ x: mars.x + Math.cos(ca) * MARS_PARKING, y: mars.y + Math.sin(ca) * MARS_PARKING,
                          vx: mars.vx - v * Math.sin(ca), vy: mars.vy + v * Math.cos(ca), ang: ca + Math.PI / 2 }));
  f.fuel[0] = 0.6; f.fuel[1] = 0;
  f.m = { ...freshState(), marsLanded: true, flagAt: a - 7 / MARS_R };
  f.cam.zoom = followZoom(f);
}

// ---------- the station ----------

// Dock with the station again: the ship eases into its berth, on the side it came from.
function dockAtStation(f, st) {
  const ship = f.ship, m = f.m, earth = bodyNow(f, 'earth');
  const behind = wrapAngle(Math.atan2(st.y - earth.y, st.x - earth.x) - Math.atan2(ship.y - earth.y, ship.x - earth.x));
  m.dockAngle = (behind < 0 ? -1 : 1) * (shipHalf(f) + st.half + STATION_GAP) / Math.hypot(st.x - earth.x, st.y - earth.y);
  m.docked = true; m.refueled = f.fuel[0] >= 0.999;
  m.berth = { t: 0, ox: ship.x - st.x, oy: ship.y - st.y, a0: ship.ang };
  flash(f, 'Docked with the station.');
}
const BERTH_TIME = 3;   // s

// While docked, the ship rides beside the station: same orbit, a fixed angle behind it.
function pinToStation(f, dt) {
  const st = findCraft(f, 'station'), earth = bodyNow(f, 'earth'), ship = f.ship;
  const sx = st.x - earth.x, sy = st.y - earth.y, r = Math.hypot(sx, sy), a = Math.atan2(sy, sx) - f.m.dockAngle;
  const vs = Math.hypot(st.vx - earth.vx, st.vy - earth.vy);
  Object.assign(ship, { x: earth.x + r * Math.cos(a), y: earth.y + r * Math.sin(a),
                        vx: earth.vx - vs * Math.sin(a), vy: earth.vy + vs * Math.cos(a), ang: a + Math.PI / 2 });
  const b = f.m.berth;
  if (!b) return;
  b.t += dt;
  let k = Math.min(1, b.t / BERTH_TIME); k = k * k * (3 - 2 * k);
  ship.x += (st.x + b.ox - ship.x) * (1 - k); ship.y += (st.y + b.oy - ship.y) * (1 - k);
  ship.ang = b.a0 + wrapAngle(ship.ang - b.a0) * k;
  if (k === 1) f.m.berth = null;
}

// ---------- the Stage button ----------

// The label the Stage button shows when it is not just the configuration's own.
function stageLabel(f) {
  const m = f.m;
  if (!m.docked) return null;
  return m.refueling ? 'Filling…' : m.refueled ? 'Undock' : 'Refuel';
}

// The lander leaves the tug nose to nose and flipped round, in its heat shield. Neither craft gets a
// push, so the orbit you set up is the orbit you keep. Too early? Fly back to the tug and dock.
function undockLander(f) {
  const ship = f.ship, sys = f.system.at(f.t);
  const home = sys.near(ship.x, ship.y), at = f.pred?.at[home.id];
  if (ship.landed) { flash(f, 'The lander can only undock in flight.'); return; }
  const ax = Math.cos(ship.ang), ay = Math.sin(ship.ang), half = len(CFG.STACK) / 2;
  const tugOff = half - len(CFG.TUG) / 2 + 1, landerOff = half - ENTRY_LEN / 2 + 1;
  f.craft.push(tugCraft({ x: ship.x - ax * tugOff, y: ship.y - ay * tugOff, vx: ship.vx, vy: ship.vy, ang: ship.ang, heatH: ship.heatH, home: home.id }));
  ship.x += ax * landerOff; ship.y += ay * landerOff;
  ship.ang += Math.PI; ship.cfg = CFG.ENTRY;
  // The tug keeps the path it is on, and it has no heat shield.
  const low = home.atmosphere && at && (at.impact || (at.pe && at.pe.r - home.radius < home.atmosphere.height));
  flash(f, low ? 'Careful: the tug is on a path into the air, and will burn up.'
    : at?.closed ? 'Lander undocked. The tug waits in orbit.' : 'Lander undocked. The tug coasts on. Dock to get back aboard.');
}

// On Mars the descent stage stays behind as the launch platform. In the air it falls away, and the
// ascent engine takes over: a way out of a landing that is going wrong.
function dropDescent(f) {
  dropBottom(f, 'DESCENT', DESCENT_LEN, CFG.ASCENT);
  flash(f, f.ship.landed ? 'Ready for lift off. Chase the tug.' : 'Descent stage dropped. The ascent engine is yours.');
}

function releaseCapsule(f) {
  dropBottom(f, 'TUG', TUG_LEN, CFG.CM);
  f.ship.chute = 0;
  if (f.system.at(f.t).near(f.ship.x, f.ship.y).id !== 'earth') flash(f, 'Capsule released. It has no engine: it can only coast from here.');
}

// Parts come off whenever the player likes, not only when the plan says so.
function stage(f) {
  const ship = f.ship, m = f.m;
  if (ship.dead || f.done || m.dock || m.splash || m.refueling) return;
  if (m.docked) {
    if (!m.refueled) { m.refueling = true; flash(f, 'Filling the tanks…'); }
    else { m.docked = false; flash(f, 'Undocked. Wait for Mars to lead by ' + Math.round(HOHMANN_LEAD * DEG) + '°, then burn forward.'); }
    return;
  }
  const c = ship.cfg;
  if (c === CFG.STACK) undockLander(f);
  else if (c === CFG.TUG) releaseCapsule(f);
  else if (c === CFG.ENTRY) dropBottom(f, 'SHIELD', SHIELD_LEN, CFG.LANDER);
  else if (c === CFG.LANDER) dropDescent(f);
  else return;
  f.pred = null;
}

// ---------- rules ----------

function onTouchdown(f, body) {
  const ship = f.ship;
  if (body.id === 'mars') {
    if (ship.cfg === CFG.ENTRY) { die(f, 'The heat shield has to come off before you land: it covers the engine and the legs.', false); return; }
    if (ship.cfg !== CFG.LANDER && ship.cfg !== CFG.ASCENT) { die(f, 'Only the lander can land on Mars.', false); return; }
    return;
  }
  // The capsule is built for the sea: coming down on land ends the mission.
  if (body.id === 'earth' && ship.cfg === CFG.CM && !f.m.splash) {
    if (isLand(Math.atan2(ship.y - body.y, ship.x - body.x))) { die(f, 'The capsule came down on land. It has to land in the sea.', false); return; }
    startSplashdown(f);
    return;
  }
  die(f, 'Only the capsule can come down on ' + body.name + '.', false);
}

function onCraftLanded(f, craft) {
  if (f.rules.indestructible) return;
  removeCraft(f, craft);
  die(f, craft.id === 'station' ? 'The station came down.' : 'The tug crashed', false);
}

function onCraftBurned(f, craft) {
  die(f, craft.id === 'station' ? 'The station burned up.' : 'The tug burned up in the air', false);
}

// Whether the predicted path enters the pull of the body with this id.
const meets = (pred, id) => !!pred && pred.encounters.some(e => e.body === id);

// How far one planet is ahead of another round the Sun, in radians.
function leadOf(f, ahead, behind) {
  const sys = f.system.at(f.t), p = sys.body(ahead), q = sys.body(behind);
  return wrapAngle(Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x));
}

// The lander with the tug, and the tug with the station (to fill its tanks again), whenever they are close.
const canRefuel = cfg => cfg === CFG.STACK || cfg === CFG.TUG;
function docking(f) {
  if (isLander(f.ship.cfg)) return dockChance(f, findCraft(f, 'csm'), DOCK_DIST, 'Dock', startDocking);
  if (canRefuel(f.ship.cfg)) return dockChance(f, findCraft(f, 'station'), STATION_RING, 'Dock', dockAtStation);
  return null;
}

function update(f, dt) {
  const ship = f.ship, m = f.m, tug = findCraft(f, 'csm');
  // A parachute is only for coming down: it is gone once the craft is on the ground or is no longer
  // one that has a parachute, and the next craft starts with a fresh one.
  if (ship.chute && (ship.landed || !shipConfig(f).chute)) ship.chute = 0;
  if (m.refueling) {
    f.fuel[0] = Math.min(1, f.fuel[0] + REFUEL_RATE * dt);
    if (f.fuel[0] >= 1) { m.refueling = false; m.refueled = true; flash(f, 'Tanks full. Undock when you are ready.'); }
  }
  if (m.docked) pinToStation(f, dt);
  // The circle round the station shows when a craft that can dock with it is about.
  const st = findCraft(f, 'station');
  if (st) st.circle = !m.docked && canRefuel(ship.cfg) && Math.hypot(ship.x - st.x, ship.y - st.y) < 300;
  if (m.dock && tug) updateDocking(f, tug, dt);
  if (m.splash) updateSplashdown(f, dt);
  if (ship.landed === 'mars' && (ship.cfg === CFG.LANDER || ship.cfg === CFG.ASCENT) && !m.marsLanded) {
    const mars = bodyNow(f, 'mars');
    m.marsLanded = true;
    m.flagAt = Math.atan2(ship.y - mars.y, ship.x - mars.x);
    flash(f, 'Touchdown on Mars.');
  }
}

// ---------- what the HUD says ----------

function goal(f, near) {
  const ship = f.ship, c = ship.cfg, m = f.m, pred = f.pred;
  const mars = f.system.body('mars'), earth = f.system.body('earth');
  const toMars = meets(pred, 'mars'), toEarth = meets(pred, 'earth');
  const lead = Math.round(HOHMANN_LEAD * DEG);
  if (m.docked) return m.refueled ? 'Undock, then wait for Mars to lead by ' + lead + '°' : 'Fill the tanks, then undock';
  if (m.dock) return 'Docking…';
  if (m.splash) return 'Wait for the recovery boat';
  if (c === CFG.STACK) {
    if (near === mars) {
      const at = pred && pred.at.mars;
      return at && at.closed ? 'In orbit round Mars: undock the lander' : 'Burn against your motion to be captured by Mars';
    }
    if (near === earth) {
      if (pred && pred.at.earth.closed) return 'In orbit: wait until Mars leads by ' + lead + '°, then burn forward';
      if (toMars) return 'On course: coast to Mars';
      if (pred && pred.at.earth.impact) return 'Your path hits Earth: burn to lift it';
      return 'Leaving Earth: adjust your burn until the path meets Mars';
    }
    if (toMars) return 'On course: coast to Mars, correct with small burns';
    return 'Line your path up with Mars: small burns, or come back and try again';
  }
  if ((c === CFG.ENTRY || c === CFG.LANDER) && near !== mars) return 'Dock with the tug again, slower than ' + DOCK_SPEED + ' m/s, then tap Dock: it is your way to Mars and home';
  if (c === CFG.ENTRY) {
    if (ship.chute === 1) return 'Once slowed, drop the heat shield, then burn to land slower than ' + SAFE_LANDING + ' m/s';
    if (near === mars && !ship.landed) {
      const at = pred && pred.at.mars;
      if (at && at.closed) return 'Burn against your motion to dip into the air';
      return 'Open the drogue parachute high up, as soon as you are in the air';
    }
    return 'Fall into the air and open the drogue parachute';
  }
  if (c === CFG.LANDER) return m.marsLanded ? 'Drop the descent stage, then lift off' : 'Land on Mars slower than ' + SAFE_LANDING + ' m/s';
  if (c === CFG.ASCENT) {
    if (ship.landed) return 'Lift off and chase the tug';
    return 'Get within ' + DOCK_DIST + ' m of the tug at under ' + DOCK_SPEED + ' m/s, then tap Dock';
  }
  if (c === CFG.TUG) {
    if (near === mars) {
      const at = pred && pred.at.mars;
      if (toEarth) return 'On course for Earth: coast home';
      return at && at.closed ? 'Wait until Earth is ' + Math.round(-RETURN_LEAD * DEG) + '° behind Mars, then burn against its motion' : 'Burn to leave Mars for Earth';
    }
    if (near === earth) {
      const air = pred && (pred.at.earth.impact || pred.minR - earth.radius < earth.atmosphere.height);
      return air ? 'Release the capsule before you reach the air' : 'Lower your path until it dips into the air';
    }
    return toEarth ? 'On course for Earth: coast home' : 'Line your path up with Earth: small burns';
  }
  if (near !== earth) return toEarth ? 'Coast to Earth' : 'The capsule has no engine: this path does not lead home';
  if (ship.chute === 1) return 'Come down in the sea';
  return 'Survive reentry, then open the parachute below ' + shipConfig(f).chute.maxSpeed + ' m/s';
}

function status(f, near) {
  const pred = f.pred, ship = f.ship;
  if (!pred) return null;
  if (near.id === 'earth' || near.id === 'mars') {
    const at = pred.at[near.id];
    if (at.impact) {
      // Coming home: say whether the path ends on land or in the sea.
      if (near.id === 'earth' && ship.cfg >= CFG.TUG && (ship.cfg === CFG.CM || ship.cfg === CFG.TUG)) {
        return isLand(Math.atan2(at.impact.y - near.y, at.impact.x - near.x)) ? ['Coming down on land: aim for the sea', '#ff8f8f'] : ['Coming down in the sea', '#8df0a8'];
      }
      return ['Path hits ' + near.name, '#ff8f8f'];
    }
    if (near.id === 'mars' && near.atmosphere && at.pe && at.pe.r - near.radius < near.atmosphere.height) return ['Path dips into the air', '#ffd166'];
    if (at.closed) return ['Orbiting ' + near.name, '#8df0a8'];
    if (near.id === 'earth' && meets(pred, 'mars')) return ['On course to meet Mars', '#9ad7ff'];
    if (near.id === 'mars' && meets(pred, 'earth')) return ['On course to meet Earth', '#9ad7ff'];
    return ['Leaving ' + near.name, '#c9a6ff'];
  }
  if (near === f.system.primary) {
    if (pred.at.sun.impact) return ['Path hits the Sun', '#ff8f8f'];
    if (meets(pred, 'mars')) return ['On course to meet Mars', '#9ad7ff'];
    if (meets(pred, 'earth')) return ['On course to meet Earth', '#9ad7ff'];
    if (pred.encounter) return ['On course to meet ' + f.system.body(pred.encounter.body).name, '#9ad7ff'];
    return ['Orbiting the Sun', '#8df0a8'];
  }
  return null;
}

// How close the predicted path comes to a planet's centre, in metres (Infinity when it never gets near).
function passOf(pred, id) {
  if (!pred) return Infinity;
  const p = pred.rel[id];
  let least = Infinity;
  for (let i = 0; i < p.length; i += 2) least = Math.min(least, Math.hypot(p[i], p[i + 1]));
  return least;
}

function hudStats(f) {
  const ship = f.ship, sys = f.system.at(f.t), near = sys.near(ship.x, ship.y), rows = [];
  if (ship.cfg === CFG.STACK && near.id !== 'mars') {
    if (near.id === 'earth') rows.push(['Mars lead', Math.round(leadOf(f, 'mars', 'earth') * DEG) + '° (go at ' + Math.round(HOHMANN_LEAD * DEG) + '°)']);
    // Where the path passes Mars, to line up by: it must come within a few kilometres.
    const pass = passOf(f.pred, 'mars');
    if (pass < 600000) rows.push(['Mars pass', distance(pass - sys.body('mars').radius)]);
    if (near === sys.primary) rows.push(['To Mars', distance(Math.hypot(ship.x - sys.body('mars').x, ship.y - sys.body('mars').y))]);
  } else if (ship.cfg === CFG.TUG && near.id !== 'earth') {
    if (near.id === 'mars') rows.push(['Earth lead', Math.round(leadOf(f, 'earth', 'mars') * DEG) + '° (go at ' + Math.round(RETURN_LEAD * DEG) + '°)']);
    const pass = passOf(f.pred, 'earth');
    if (pass < 600000) rows.push(['Earth pass', distance(pass - sys.body('earth').radius)]);
  }
  const tug = findCraft(f, 'csm');
  if (tug && !ship.landed && isLander(ship.cfg)) {
    rows.push(['Tug', Math.round(Math.hypot(ship.x - tug.x, ship.y - tug.y)) + ' m · ' + Math.hypot(ship.vx - tug.vx, ship.vy - tug.vy).toFixed(1) + ' m/s']);
  }
  return rows;
}

const endText = f => f.m.marsLanded ? ['Mission complete!', 'To Mars and back.'] : ['Home safe', 'But nobody landed on Mars this time.'];

function onPlayerZoom(f) { for (const o of [f.m.dock, f.m.splash]) if (o) o.pinched = true; }

// ---------- extra drawing ----------

function drawShip(f) {
  if (!f.m.splash) return false;
  drawSplashdown(f, (x, y, ang) => at(x, y, ang, f.cam.s, () => f.vehicle.draw(CFG.CM, false)));
  return true;
}

// A flag where the lander touched down, and the docking flash.
function drawOverShip(f) {
  const tug = findCraft(f, 'csm');
  if (tug && f.m.dock) drawDockingFlash(f, tug);
  if (f.m.flagAt === undefined) return;
  const mars = bodyNow(f, 'mars'), a = f.m.flagAt + 7 / mars.radius;
  at(mars.x + Math.cos(a) * mars.radius, mars.y + Math.sin(a) * mars.radius, a, f.cam.s, () => {
    box(-0.08, -3, 0.16, 3, '#ddd');
    box(0.08, -3, 1.6, 1, FLAG);
  });
}

// ---------- the levels ----------

const WARPS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 750, 1000, 5000];

export const mars = {
  id: 'mars',
  title: 'Mars',
  blurb: 'Refuel at the station, cross to Mars, land, lift off, and bring the crew home.',
  world: () => createSolarSystem(),
  vehicle: ARES,
  debrisArt: ARES.parts,
  rules: { unlimitedFuel: false, indestructible: false, goals: true },
  warps: WARPS, zoomMin: 4e-4, fitFocus: true, kilometres: true,
  intro: ['Tap Refuel, then Undock.', 'Burn forward when Mars is ahead by the angle shown.'],
  start: startAtEarth,
  locked: f => !!(f.m.docked || f.m.dock),
  waiting: { home: 'mars', orbit: MARS_PARKING - MARS_R, configs: [CFG.ENTRY, CFG.LANDER, CFG.ASCENT], make: tugCraft },
  stage, stageLabel, onTouchdown, onCraftLanded, onCraftBurned, update, docking, onPlayerZoom,
  goal, status, hudStats, endText, drawShip, drawOverShip,
};

export const marsLanding = {
  ...mars,
  id: 'mars-landing',
  title: 'Mars landing',
  blurb: 'Start in orbit round Mars. Undock the lander, drop into the thin air, land, then come home.',
  intro: ['Hold ▲ to fire the engine.', 'Undock the lander when you are ready to go down.'],
  start: startAtMars,
};

export const marsReturn = {
  ...mars,
  id: 'mars-return',
  title: 'Return from Mars',
  blurb: 'Start on Mars with the tug in orbit above. The second half: lift off, dock, and fly home.',
  intro: ['Drop the descent stage, then lift off.', 'Chase the tug and dock with it.'],
  start: startOnMars,
};

export const solarSandbox = {
  ...mars,
  id: 'solar-sandbox',
  title: 'Solar system sandbox',
  blurb: 'The Sun, Earth, the Moon and Mars, with endless fuel. Nothing breaks.',
  rules: { unlimitedFuel: true, indestructible: true, goals: false },
  intro: ['Hold ▲ to fire the engine.', 'Fly anywhere in the solar system.'],
  start: startSandbox,
};
