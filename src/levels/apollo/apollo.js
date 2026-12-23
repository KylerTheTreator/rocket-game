// Apollo: fly a Saturn V to the Moon, land, walk, get back to the command module, and bring
// the crew home to a splashdown in the sea. Also its two variants: starting on the Moon for the
// second half only, and a sandbox with endless fuel where nothing breaks.
import { SATURN_V, CFG } from '../../vehicles/saturn-v.js';
import { createEarthMoon } from '../../worlds/earth-moon.js';
import { isLand } from '../../worlds/earth-map.js';
import { boulderUnder } from '../../worlds/moon-surface.js';
import { dropBottom, die, flash, setWarp, findCraft, removeCraft, shipConfig, shipHalf } from '../../engine/flight.js';
import { setFocus } from '../../engine/camera.js';
import { at } from '../../render/view.js';
import { drawLaunchSite } from './launch-site.js';
import {
  partFlag, startMoonwalk, updateMoonwalk, drawMoonwalk, drawMoonwalkBehind, startMoonReturn, updateMoonReturn, drawMoonReturn, startDocking, updateDocking, drawDockingFlash,
  startSplashdown, updateSplashdown, drawSplashdown,
} from './scenes.js';

const DOCK_DIST = 10;    // m, centre to centre: the two craft all but touch
const DOCK_SPEED = 5;    // m/s relative
const DOCK_ARMED = 25;   // m: docking can start once the two have been this far apart, so undocking doesn't dock again at once
const MODULE_COLOR = '#8df0a8';

// The command module, waiting in orbit while the lander is away.
function commandModule(state) {
  return { id: 'csm', name: 'Module', home: 'moon', cfg: CFG.CSM, half: SATURN_V.configs[CFG.CSM].len / 2,
           color: MODULE_COLOR, pathColor: 'rgba(140,240,170,.7)', ring: DOCK_DIST, pred: null, ...state };
}

// ---------- starts ----------

function startOnPad(f) {
  const earth = f.system.primary;
  Object.assign(f.ship, { x: 0, y: earth.radius + SATURN_V.configs[CFG.STACK].len / 2, vx: 0, vy: 0, ang: Math.PI / 2,
                          landed: 'earth', cfg: CFG.STACK, chute: 0, heatH: 0, dead: null });
  f.m = { moonLanded: false, dockArmed: false, eva: null, back: null, dock: null, splash: null, wantMinigame: null };
}

// The lander sits just above the top of the Moon (it settles, and the Moon walk plays), and the
// command module circles 112 m up, a little behind, so it comes round overhead.
function startOnMoon(f) {
  startOnPad(f);
  const ship = f.ship, moon = f.system.at(f.t).body('moon');
  const a = Math.PI / 2, h = moon.radius + SATURN_V.configs[CFG.LM].len / 2 + 0.2;
  Object.assign(ship, { cfg: CFG.LM, landed: null, x: moon.x + Math.cos(a) * h, y: moon.y + Math.sin(a) * h,
                        vx: moon.vx, vy: moon.vy, ang: a });
  const ca = a - 0.35, rm = moon.radius + 112, vc = Math.sqrt(moon.mu / rm);
  f.craft.push(commandModule({ x: moon.x + Math.cos(ca) * rm, y: moon.y + Math.sin(ca) * rm,
                               vx: moon.vx - Math.sin(ca) * vc, vy: moon.vy + Math.cos(ca) * vc, ang: ca + Math.PI / 2 }));
  for (const tank of [0, 1, 2]) f.fuel[tank] = 0;   // the Saturn V stages are long gone
  setFocus(f, 'moon');
}

// ---------- the Stage button ----------
// Drop the bottom part, or undock the lander: whenever the player likes, spent or not, in space or
// on the ground (what is left then stands on the dropped part). The one thing that can't be done
// is undocking the lander on the ground: it rides upside down on the nose of the command module.
function stage(f) {
  const ship = f.ship, m = f.m;
  if (ship.dead || f.done || m.eva || m.back || m.dock) return;
  const c = ship.cfg, ax = Math.cos(ship.ang), ay = Math.sin(ship.ang);
  if (c === CFG.STACK) dropBottom(f, 'S1', 17, CFG.S2);
  else if (c === CFG.S2) dropBottom(f, 'S2', 11, CFG.S3);
  else if (c === CFG.S3) dropBottom(f, 'S3', 11, CFG.CSM_LM);
  else if (c === CFG.CSM_LM) {
    if (ship.landed) { flash(f, 'The lander can only undock in flight.'); return; }
    // The lander rides nose-to-nose on the command module, so it leaves flipped around.
    // Neither craft gets a push, so the path you set up is the path you keep.
    f.craft.push(commandModule({ x: ship.x - ax * 3, y: ship.y - ay * 3, vx: ship.vx, vy: ship.vy, ang: ship.ang, heatH: ship.heatH,
                                 home: f.system.at(f.t).near(ship.x, ship.y).id }));
    ship.x += ax * 6.5; ship.y += ay * 6.5;
    ship.ang += Math.PI; ship.cfg = CFG.LM; m.dockArmed = false;
    flash(f, 'Lander undocked. The command module waits in orbit.');
  }
  else if (c === CFG.LM) dropBottom(f, 'LMD', 2.7, CFG.LM_ASCENT);   // on the Moon the descent stage is the launch platform
  else if (c === CFG.CSM) dropBottom(f, 'SM', 8, CFG.CM);
  else return;
  f.pred = null;
}

// ---------- rules ----------

function onTouchdown(f, body) {
  const ship = f.ship, cfg = shipConfig(f);
  if (body.id === 'moon' && cfg.footHalf && boulderUnder(body, Math.atan2(ship.y - body.y, ship.x - body.x), cfg.footHalf)) {
    die(f, 'A leg came down on a boulder and the lander tipped over.', true); return;
  }
  // The capsule is built for the sea: coming down on land ends the mission.
  if (ship.cfg !== CFG.CM || body.id !== 'earth' || f.m.splash) return;
  if (isLand(Math.atan2(ship.y, ship.x))) { die(f, 'The capsule came down on land. It has to land in the sea.', false); return; }
  startSplashdown(f);
}

function onCraftLanded(f, craft) {
  if (f.rules.indestructible) return;
  removeCraft(f, craft);
  die(f, 'The command module crashed', false);
}

function onCraftBurned(f) { die(f, 'The command module burned up in the air', false); }

function update(f, dt) {
  const ship = f.ship, m = f.m, csm = findCraft(f, 'csm');
  // Rendezvous: the lander only has to get close to the command module, slowly. Once close and
  // slow enough, the docking plays out by itself.
  if (csm && !ship.dead) {
    const d = Math.hypot(ship.x - csm.x, ship.y - csm.y), rv = Math.hypot(ship.vx - csm.vx, ship.vy - csm.vy);
    if (!m.dockArmed) { if (d > DOCK_ARMED) m.dockArmed = true; }
    else if (d < 120 && f.warp > 1) setWarp(f, 1);   // the target is small: no fast-forwarding past it
    else if (!m.dock && d < DOCK_DIST && rv < DOCK_SPEED) { startDocking(f, csm); setWarp(f, 0); }
  }
  if (m.dock && csm) updateDocking(f, csm, dt);
  if (m.splash) updateSplashdown(f, dt);
  if (ship.landed === 'moon' && (ship.cfg === CFG.LM || ship.cfg === CFG.LM_ASCENT) && !m.moonLanded) {
    m.moonLanded = true;
    flash(f, 'The Eagle has landed.');
    startMoonwalk(f);
  }
  if (m.eva) updateMoonwalk(f, dt);
  if (m.back) updateMoonReturn(f, dt);
}

// ---------- what the HUD says ----------

function goal(f, near) {
  const ship = f.ship, c = ship.cfg, m = f.m, pred = f.pred, half = shipHalf(f);
  const earth = f.system.primary, moon = f.system.body('moon'), nearMoon = near === moon;
  const atE = pred && pred.at.earth, atM = pred && pred.at.moon;
  const intoAir = () => atE.impact || pred.minR - earth.radius - half < earth.atmosphere.height;
  if (c <= CFG.CSM_LM) {
    if (nearMoon) {
      if (pred && atM.closed) return c < CFG.CSM_LM ? 'In lunar orbit: drop stage 3, then undock the lander' : 'In lunar orbit: undock the lander';
      return 'Burn against your motion to be captured by the Moon';
    }
    if (pred && pred.encounter) return 'On course: coast to the Moon';
    if (!pred || intoAir()) return 'Reach orbit: climb above the air, then burn sideways';
    return 'In orbit: burn forward to stretch your path out to the Moon';
  }
  if (c === CFG.LM || c === CFG.LM_ASCENT) {
    if (!m.moonLanded) return 'Land on the Moon slower than ' + moon.safeLanding + ' m/s';
    if (ship.landed) return c === CFG.LM ? 'Drop the descent stage, then lift off' : 'Lift off and chase the command module';
    return 'Get within ' + DOCK_DIST + ' m of the command module at under ' + DOCK_SPEED + ' m/s';
  }
  if (c === CFG.CSM) {
    if (nearMoon) {
      if (pred && !atM.closed && !atM.impact && intoAir()) return 'On course for Earth: coast home';
      return 'Burn forward to leave the Moon for Earth';
    }
    if (pred && intoAir()) return 'Release the capsule before you reach the air';
    return 'Lower your path until it dips into the air';
  }
  if (m.splash) return 'Wait for the recovery boat';
  if (ship.chute === 1) return 'Come down in the sea';
  return 'Survive reentry, then open the parachute below ' + shipConfig(f).chute.maxSpeed + ' m/s';
}

// Coming home: say whether the path ends on land or in the sea.
function status(f, near) {
  const imp = near === f.system.primary && f.pred && f.pred.at.earth.impact;
  if (!imp || f.ship.cfg < CFG.CSM) return null;
  return isLand(Math.atan2(imp.y, imp.x)) ? ['Coming down on land: aim for the sea', '#ff8f8f'] : ['Coming down in the sea', '#8df0a8'];
}

// The distance and closing speed to the command module, while you are after it.
function hudStats(f) {
  const ship = f.ship, csm = findCraft(f, 'csm');
  if (!csm || !f.m.dockArmed || ship.landed) return [];
  return [['Module', Math.round(Math.hypot(ship.x - csm.x, ship.y - csm.y)) + ' m · ' +
                     Math.hypot(ship.vx - csm.vx, ship.vy - csm.vy).toFixed(1) + ' m/s']];
}

const endText = f => f.m.moonLanded ? ['Mission complete!', 'To the Moon and back.'] : ['Home safe', 'But nobody walked on the Moon this time.'];

// After the Moon walk the astronaut drives off in the rover and a minigame takes over (src/app.js asks).
function minigame(f) {
  const id = f.m.wantMinigame;
  f.m.wantMinigame = null;
  return id ? { id } : null;
}
// ...and when it is over he runs back to the lander.
function onMinigameDone(f) { startMoonReturn(f); }

function onPlayerZoom(f) { for (const o of [f.m.eva, f.m.back, f.m.dock, f.m.splash]) if (o) o.pinched = true; }

// ---------- extra drawing ----------

function drawOnBody(f, body) { if (body.id === 'earth') drawLaunchSite(f, body); }

function drawShip(f) {
  if (f.m.eva) drawMoonwalkBehind(f);          // the rover starts out behind the lander (the lander itself is drawn after)
  if (!f.m.splash) return false;
  drawSplashdown(f, (x, y, ang) => at(x, y, ang, f.cam.s, () => f.vehicle.draw(CFG.CM, false)));
  return true;
}

function drawOverShip(f) {
  const csm = findCraft(f, 'csm');
  if (csm && f.m.dock) drawDockingFlash(f, csm);
  if (f.m.eva) drawMoonwalk(f);
  if (f.m.back) drawMoonReturn(f);
}

// ---------- the levels ----------

export const apollo = {
  id: 'apollo',
  title: 'Apollo',
  blurb: 'Fly a Saturn V to the Moon, land, and bring the crew home. Fuel is tight.',
  world: createEarthMoon,
  vehicle: SATURN_V,
  debrisArt: { ...SATURN_V.parts, FLAG: partFlag },
  rules: { unlimitedFuel: false, indestructible: false, goals: true },
  intro: ['Hold ▲ to fire the engine.', 'Drop each stage when its fuel runs out.'],
  start: startOnPad,
  locked: f => !!(f.m.eva || f.m.back || f.m.dock),
  stage, onTouchdown, onCraftLanded, onCraftBurned, update, onPlayerZoom, minigame, onMinigameDone,
  goal, status, hudStats, endText,
  drawOnBody, drawShip, drawOverShip,
};

export const returnFromMoon = {
  ...apollo,
  id: 'return',
  title: 'Return from the Moon',
  blurb: 'Start in the lander on the Moon, with the command module in low orbit. The second half of Apollo.',
  start: startOnMoon,
};

export const sandbox = {
  ...apollo,
  id: 'sandbox',
  title: 'Sandbox',
  blurb: 'The same rocket with endless fuel. Crashes and heat can\'t destroy it.',
  rules: { unlimitedFuel: true, indestructible: true, goals: false },
};
