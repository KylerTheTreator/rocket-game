// Apollo's cutscenes, each played out in the world around the real craft: the Moon walk, the
// docking with the command module, and the splashdown. The player's controls are locked while
// the Moon walk and the docking play. The Moon walk ends with the astronaut driving off in a
// rover, and the scene fading to black, into a minigame (see src/minigames/), and when that is
// over he runs back to the lander and climbs in. Each scene is
// { t, pinched, zoom0, ... }: t counts up in real seconds, and pinched means the player zoomed, which turns off the automatic close-up.
import { ctx, SX, SY, box, poly } from '../../render/view.js';
import { pixelGuy } from '../../render/sprites.js';
import { lcg, wrapAngle } from '../../lib/math.js';
import { closeUp, viewport } from '../../engine/camera.js';
import { addDebris, fixDebris, flash, setWarp, shipHalf, removeCraft } from '../../engine/flight.js';
import { WATER } from '../../worlds/earth-map.js';
import { CFG, SATURN_V } from '../../vehicles/saturn-v.js';

export const EVA_FLAG_X = 7;                 // metres from the lander to the flag
export const WALKOFF_T = 6.4, WALKOFF_SPEED = 7;   // s when he sets off after the salute; m/s (a long lunar lope)
const ROVER_PARK = 5.5, ROVER_ACCEL = 5;       // m from the lander where the rover waits; m/s² as it pulls away
// The rover is stowed on its end behind the lander's right leg, and is let down while he plants the flag.
const STOW_X = 2.7, STOW_Y = 1.5;              // m: where its rear wheel hangs, and how high above the ground
const DROP_T = 4.3, DROP_LEN = 1.3;            // s it is let go; s it takes to fall in the Moon's weak gravity
const BOUNCE_LEN = 0.5, ROLL_T = DROP_T + DROP_LEN + 0.45, ROLL_LEN = 1.0;   // s it bounces; s when it rolls out; s it takes
const SIT_T = 0.45;                            // s he takes to settle into the seat
const RUN_BACK_SPEED = 10, CLIMB_LEN = 1.5, HATCH_SHUT = 0.35;   // m/s running home; s up the ladder; s the hatch stays open after he is in
const FADE_DELAY = 0.3, FADE_LEN = 0.7;          // s after the rover is out of frame; s to go black
export const DOCK_LEN = 3, SPLASH_LEN = 9;   // seconds

const newScene = (f, more) => ({ t: 0, pinched: false, zoom0: f.cam.zoom, ...more });
// The Earth the splashdown happens on (where it is now: in a Sun-centred world it is not at the origin).
const earthOf = f => f.system.at(f.t).body('earth');

// The flag left on the Moon: 3 tall, drawn like a vehicle part.
export function partFlag(y) {
  box(-0.08, y - 3, 0.16, 3, '#d7dbe3');
  for (let i = 0; i < 4; i++) box(0.08, y - 3 + i * 0.25, 1.6, 0.25, i % 2 ? '#f2f2f2' : '#c8323a');
  box(0.08, y - 3, 0.6, 0.5, '#2a3f8f');
}

// ---------- the Moon walk ----------
// An astronaut climbs down, carries the flag out, plants it, salutes, lopes over to the rover
// parked beside the lander, and drives off to the right. Once the rover is out of frame the
// scene fades to black and asks for a minigame (cut to the cave).

export function startMoonwalk(f) { f.m.eva = newScene(f, { flag: false, gone: undefined }); }

// Once he has set off, where he is along the ground (metres from the lander, right is positive):
// he lopes to the rover, sits a moment, and then the rover carries him away.
const LOPE_LEN = (ROVER_PARK + EVA_FLAG_X - 0.7) / WALKOFF_SPEED;    // s to reach the rover
const DRIVE_T = WALKOFF_T + LOPE_LEN + SIT_T;                        // s when the rover pulls away
const REAR = 1.2;                                                    // m from the rover's middle back to the edge of its rear wheel
const walkoffX = t => t < WALKOFF_T + LOPE_LEN ? -EVA_FLAG_X + 0.7 + WALKOFF_SPEED * (t - WALKOFF_T) : roverX(t);
const roverX = t => ROVER_PARK + (t > DRIVE_T ? 0.5 * ROVER_ACCEL * (t - DRIVE_T) ** 2 : 0);
// Where the rover is at time t: the pivot (its rear wheel's edge), how high that is, how far it has
// tipped over (-90° = standing on its end, 0 = on its wheels), and whether its wheels are turning.
function roverPose(t) {
  if (t < DROP_T) return { x: STOW_X, y: -STOW_Y, ang: -Math.PI / 2, spin: -1 };
  const u = Math.min(1, (t - DROP_T) / DROP_LEN);                       // let go: falls and tips over together
  if (t < DROP_T + DROP_LEN) return { x: STOW_X, y: -STOW_Y * (1 - u * u), ang: -Math.PI / 2 * (1 - u * u), spin: -1 };
  const b = t - DROP_T - DROP_LEN;                                       // lands, bounces twice, settles
  const bounce = b < BOUNCE_LEN ? 0.35 * Math.abs(Math.sin(b / BOUNCE_LEN * Math.PI * 1.5)) * (1 - b / BOUNCE_LEN) : 0;
  if (t < ROLL_T) return { x: STOW_X, y: -bounce, ang: 0, spin: -1 };
  const r = Math.min(1, (t - ROLL_T) / ROLL_LEN), e = 1 - (1 - r) ** 2;   // rolls out from behind the lander
  if (t < DRIVE_T) return { x: STOW_X + (ROVER_PARK - REAR - STOW_X) * e, y: 0, ang: 0, spin: r < 1 ? Math.floor(t * 12) % 2 : 0 };
  return { x: roverX(t) - REAR, y: 0, ang: 0, spin: Math.floor(t * 12) % 2 };
}
// How far right the edge of the screen is, so we know when he has left it.
const screenEdge = f => viewport.w / 2 / f.cam.s + 1.5;

export function updateMoonwalk(f, dt) {
  const eva = f.m.eva;
  eva.t += dt;
  closeUp(f, eva, dt, 12);   // move in close enough to see the astronaut, and stay there afterwards
  if (f.ship.landed !== 'moon') { f.m.eva = null; return; }   // called off if the lander leaves
  if (!eva.flag && eva.t >= 4.5) { eva.flag = true; plantFlag(f); }
  if (eva.t >= DRIVE_T && eva.gone === undefined && roverX(eva.t) - 2 > screenEdge(f)) eva.gone = eva.t;
  if (eva.gone !== undefined && eva.t - eva.gone >= FADE_DELAY + FADE_LEN) { f.m.eva = null; f.m.wantMinigame = 'alien-cave'; }
}

// The lunar rover, in chunky squares, drawn from the edge of its rear wheel (the origin) and tipped by ang.
function partRover({ x, y, ang, spin }) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.translate(REAR, 0);
  const sp = spin < 0 ? 0 : spin;
  box(-1.45, -1.05, 2.9, 0.4, '#b9bfcc');                                    // chassis
  box(-1.45, -0.7, 2.9, 0.1, '#6e7686');
  box(-0.4, -1.2, 0.9, 0.18, '#d9a520');                                     // seat stripe
  box(-1.15, -1.9, 0.07, 0.85, '#9aa1b0'); box(-1.45, -2.05, 0.7, 0.2, '#e7eaf0'); // antenna and dish
  box(0.85, -1.9, 0.07, 0.85, '#9aa1b0');                                    // steering bar
  for (const wx of [-1.2, 0.75]) {                                           // four-square wheels, hubs turn
    box(wx, -0.75, 0.75, 0.75, '#20232c'); box(wx + 0.22, -0.53, 0.3, 0.3, '#7b8396');
    box(wx + (sp ? 0.06 : 0.55), -0.7, 0.14, 0.14, '#566075');
  }
  ctx.restore();
}

// Dust thrown up where the rover lands: a few grey squares that spread out and fade.
function partDust(x, t) {
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, k = t / 1.2, r = (0.4 + (i % 4) * 0.3) * k * 2.2;
    ctx.globalAlpha = Math.max(0, 0.7 * (1 - k));
    box(x + side * (0.3 + r * (1 + i * 0.08)), -0.15 - Math.sin(k * Math.PI) * (0.3 + (i % 3) * 0.25), 0.28, 0.2, '#a9aeb8');
  }
  ctx.globalAlpha = 1;
}

// Leave a flag standing on the Moon a few metres from the lander.
function plantFlag(f) {
  const ship = f.ship, moon = f.system.at(f.t).body('moon');
  const dx = ship.x - moon.x, dy = ship.y - moon.y, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
  const R = moon.radius;
  const fl = { kind: 'FLAG', half: 1.5, x: moon.x + ux * (R + 1.5) - uy * EVA_FLAG_X, y: moon.y + uy * (R + 1.5) + ux * EVA_FLAG_X,
               vx: 0, vy: 0, ang: Math.atan2(uy, ux), fixed: null };
  fixDebris(f, fl, 'moon');
  f.debris.push(fl);
}

// The Moon's surface under the lander, as a frame to draw in: ground at y = 0, up is -y, metres.
function inMoonFrame(f, draw) {
  const ship = f.ship, moon = f.system.at(f.t).body('moon'), a = Math.atan2(ship.y - moon.y, ship.x - moon.x);
  ctx.save();
  ctx.translate(SX(moon.x + Math.cos(a) * moon.radius), SY(moon.y + Math.sin(a) * moon.radius));
  ctx.rotate(Math.PI / 2 - a); ctx.scale(f.cam.s, f.cam.s);
  draw();
  ctx.restore();
}

// The rover is drawn before the lander, so that it starts out behind it and comes out from there.
export function drawMoonwalkBehind(f) {
  const t = f.m.eva.t;
  inMoonFrame(f, () => {
    partRover(roverPose(t));
    const land = t - DROP_T - DROP_LEN;
    if (land > 0 && land < 1.2) partDust(STOW_X + 1.4, land);
  });
}

// Drawn in chunky squares, standing on the Moon's surface.
export function drawMoonwalk(f) {
  inMoonFrame(f, () => drawAstronaut(f));
}

// The open hatch and the ladder, where he climbs in and out.
const hatchTop = f => f.ship.cfg === CFG.LM ? -2.7 : 0;     // where the cabin floor is
function drawHatch(f) {
  const top = hatchTop(f);
  box(-1.95, top - 1.25, 0.5, 1.05, '#1a1d24');
  if (f.ship.cfg === CFG.LM) for (let k = 0; k < 6; k++) box(-2.95 - k * 0.14, -2.45 + k * 0.42, 0.5, 0.09, '#d7dbe3');
}
const LADDER_FOOT = -2.9, LADDER_OUT = -3.7;               // m: where he steps off the ladder, and a step out from it

function drawAstronaut(f) {
  const eva = f.m.eva, t = eva.t, P = 0.22, top = hatchTop(f);
  const guy = (x, yf, right, step, salute) => pixelGuy(x, yf, P, right, step, salute);
  const out = t > 1;                                                          // the hatch stays open
  if (out) drawHatch(f);
  const step = Math.floor(t * 6) % 2, hop = -step * P;
  const x1 = LADDER_FOOT, x2 = LADDER_OUT, x3 = -EVA_FLAG_X + 0.7;
  if (t > 1 && t < 2.5) { const k = (t - 1) / 1.5; guy(x1 + (x2 - x1) * k, top * (1 - k), false, step, false); }
  else if (t >= 2.5 && t < 4.5) {
    const x = x2 + (x3 - x2) * (t - 2.5) / 2;
    ctx.save(); ctx.translate(x - 0.7, hop - 0.3); partFlag(0); ctx.restore();  // carrying the flag
    guy(x, hop, false, step, false);
  }
  else if (t >= 4.5 && t < 5.2) guy(x3, 0, false, 0, false);
  else if (t >= 5.2 && t < 6.4) guy(x3, 0, false, 0, true);
  else if (t >= WALKOFF_T && t < WALKOFF_T + LOPE_LEN) guy(walkoffX(t), -Math.abs(Math.sin(t * 5)) * 0.5, true, step, false);   // lopes to the rover, bouncing in the low gravity
  if (t >= WALKOFF_T + LOPE_LEN) guy(roverX(t) - 0.2, -0.75, true, 0, false);   // sat at the wheel
  if (eva.gone !== undefined) {                                                  // fade to black: a square far bigger than the screen
    ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, Math.max(0, (t - eva.gone - FADE_DELAY) / FADE_LEN)).toFixed(3) + ')';
    ctx.fillRect(-5000, -5000, 10000, 10000);
  }
}

// ---------- the way home ----------
// When the minigame is over: the same close view of the Moon as the walk, the screen fading in
// from black, and he comes running in from the right (the cave is that way), bounding along in
// the low gravity, up to the ladder, and climbs in. Then the player has the controls back.

export function startMoonReturn(f) { f.m.back = newScene(f, { x0: screenEdge(f) + 1.5 }); }

const runBackLen = back => (back.x0 - LADDER_OUT) / RUN_BACK_SPEED;     // s to run from the screen's edge to the ladder

export function updateMoonReturn(f, dt) {
  const back = f.m.back;
  back.t += dt;
  closeUp(f, back, dt, 12);
  if (f.ship.landed !== 'moon') { f.m.back = null; return; }          // called off if the lander leaves
  if (back.t >= runBackLen(back) + CLIMB_LEN + HATCH_SHUT) { f.m.back = null; flash(f, 'Back aboard. Let\'s never talk about that.'); }
}

export function drawMoonReturn(f) {
  const back = f.m.back, t = back.t, run = runBackLen(back), top = hatchTop(f), P = 0.22;
  inMoonFrame(f, () => {
    if (t < run + CLIMB_LEN + HATCH_SHUT) drawHatch(f);
    if (t < run) {
      const x = back.x0 - RUN_BACK_SPEED * t;
      pixelGuy(x, -Math.abs(Math.sin(t * 6)) * 0.7, P, false, Math.floor(t * 9) % 2, false);   // bounding along
    } else if (t < run + CLIMB_LEN) {
      const k = (t - run) / CLIMB_LEN;                                // the way down in reverse: up and across to the hatch
      pixelGuy(LADDER_OUT + (LADDER_FOOT - LADDER_OUT) * k, top * k, P, false, Math.floor(t * 6) % 2, false);
    }
  });
}

// ---------- docking ----------
// 3 s to swing round and close nose to nose, a pause while the crew move across, then the
// lander is cast off and the command module is the craft again.

export function startDocking(f, csm) {
  const ship = f.ship;
  f.m.dock = newScene(f, { ox: ship.x - csm.x, oy: ship.y - csm.y, a0: ship.ang, latched: false });
}

export function updateDocking(f, csm, dt) {
  const ship = f.ship, dock = f.m.dock;
  dock.t += dt;
  closeUp(f, dock, dt, 7);
  let k = Math.min(1, dock.t / DOCK_LEN); k = k * k * (3 - 2 * k);
  const cx = Math.cos(csm.ang), cy = Math.sin(csm.ang), off = csm.half + shipHalf(f);
  const turnBy = wrapAngle(csm.ang + Math.PI - dock.a0);
  Object.assign(ship, { x: csm.x + dock.ox + (cx * off - dock.ox) * k, y: csm.y + dock.oy + (cy * off - dock.oy) * k,
                        vx: csm.vx, vy: csm.vy, ang: dock.a0 + turnBy * k, landed: null });
  if (!dock.latched && dock.t >= DOCK_LEN) { dock.latched = true; flash(f, f.m.moonLanded ? 'Docked. Time to go home.' : 'Docked.'); }
  if (dock.t >= DOCK_LEN + 1.8) {
    // The lander is cast off, unless it hasn't been to the Moon yet (undocked too early): then the
    // two are whole again, as before undocking.
    const whole = ship.cfg === CFG.LM && !f.m.moonLanded, cfg = whole ? CFG.CSM_LM : csm.cfg;
    if (!whole) addDebris(f, ship.cfg === CFG.LM ? 'LM' : 'LMA', 2 * shipHalf(f), ship.x, ship.y, null);
    const ahead = SATURN_V.configs[cfg].len / 2 - csm.half;   // the middle of the craft moves forward if it got longer
    Object.assign(ship, { x: csm.x + cx * ahead, y: csm.y + cy * ahead, vx: csm.vx, vy: csm.vy, ang: csm.ang, cfg, landed: null });
    if (!dock.pinched && f.cam.zoom > dock.zoom0) f.cam.zoomBack = dock.zoom0;
    removeCraft(f, csm);
    f.pred = null; f.m.dock = null;
  }
}

// A ring flashes at the joint as the two lock together.
export function drawDockingFlash(f, csm) {
  const dock = f.m.dock, s = f.cam.s;
  if (!dock || !dock.latched || dock.t >= DOCK_LEN + 0.8) return;
  const k = (dock.t - DOCK_LEN) / 0.8;
  ctx.strokeStyle = 'rgba(141,240,168,' + (1 - k).toFixed(3) + ')'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(SX(csm.x + Math.cos(csm.ang) * csm.half), SY(csm.y + Math.sin(csm.ang) * csm.half), (2 + 8 * k) * s, 0, 2 * Math.PI); ctx.stroke();
}

// ---------- splashdown ----------
// Played out at the capsule: spray, the parachute settling on the water, floats popping up on
// top, and a recovery boat coming alongside. Drawn standing on the sea surface.

const rndDrops = lcg(4035022430);
const DROPS = [];
for (let i = 0; i < 18; i++) DROPS.push({ vx: (rndDrops() - 0.5) * 14, vy: 6 + rndDrops() * 9, z: 0.25 + rndDrops() * 0.3 });

export function startSplashdown(f) {
  f.m.splash = newScene(f, { chute: f.ship.chute === 1 });
  setWarp(f, 0);
  flash(f, 'Splashdown!');
}

export function updateSplashdown(f, dt) {
  const splash = f.m.splash;
  splash.t += dt;
  closeUp(f, splash, dt, 8);
  if (f.rules.goals && splash.t >= SPLASH_LEN && !f.done) { f.done = true; setWarp(f, 0); }
}

// The capsule settles about a metre into the water and bobs.
const splashSink = splash => 1.1 + 0.5 * Math.exp(-splash.t * 1.2) * Math.cos(splash.t * 5);

// The capsule, sunk and rocking, with the scene round it.
export function drawSplashdown(f, drawCapsule) {
  const ship = f.ship, splash = f.m.splash, earth = earthOf(f), a = Math.atan2(ship.y - earth.y, ship.x - earth.x), sink = splashSink(splash);
  const x = ship.x - Math.cos(a) * sink, y = ship.y - Math.sin(a) * sink;
  const ang = ship.ang + 0.1 * Math.exp(-splash.t / 3) * Math.sin(splash.t * 2.2);
  drawCapsule(x, y, ang);
  drawSplashScene(f);
}

function drawSplashScene(f) {
  const ship = f.ship, splash = f.m.splash, earth = earthOf(f), R = earth.radius;
  const t = splash.t, a = Math.atan2(ship.y - earth.y, ship.x - earth.x), top = -(5 - splashSink(splash));
  ctx.save();
  ctx.translate(SX(earth.x + Math.cos(a) * R), SY(earth.y + Math.sin(a) * R));
  ctx.rotate(Math.PI / 2 - a); ctx.scale(f.cam.s, f.cam.s);   // water line at y = 0, up is -y
  if (splash.chute && t < 6) {
    const k = Math.min(1, t / 2), cx = 7 + 3 * k, cy = -12 * (1 - k) * (1 - k);
    ctx.globalAlpha = t < 4.5 ? 1 : (6 - t) / 1.5;
    ctx.strokeStyle = '#d7dbe3'; ctx.lineWidth = 0.15;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(cx - 5, cy); ctx.moveTo(0, top); ctx.lineTo(cx + 5, cy); ctx.stroke();
    ctx.fillStyle = '#f08a3c';
    ctx.beginPath(); ctx.ellipse(cx, cy, 5 + 2 * k, 0.5 + 3.5 * (1 - k), 0, Math.PI, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath(); ctx.ellipse(cx, cy, 2 + k, 0.5 + 3.5 * (1 - k), 0, Math.PI, 2 * Math.PI); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (t > 3.5) {
    // The recovery boat, riding the curve of the sea.
    const k = Math.min(1, (t - 3.5) / 3), e = 1 - (1 - k) * (1 - k), bx = -(34 - 24 * e), by = bx * bx / (2 * R) + 0.12 * Math.sin(t * 2.5);
    box(bx - 2.6, by - 2.5, 3, 1.5, '#e6e9ee');
    box(bx - 2.2, by - 2.2, 0.6, 0.5, '#2d3a55'); box(bx - 1.2, by - 2.2, 0.6, 0.5, '#2d3a55');
    ctx.save(); ctx.translate(bx - 2.3, by - 2.5); ctx.scale(0.6, 0.6); partFlag(0); ctx.restore();
    pixelGuy(bx + 1.4, by - 1.1, 0.22, true, 0, k >= 1 && Math.floor(t * 4) % 2 === 0);
    poly([bx - 4.5, by - 1.1, bx + 4.8, by - 1.1, bx + 3.6, by + 0.6, bx - 4, by + 0.6], '#8e98a8');
    box(bx - 4.5, by - 1.1, 9.3, 0.25, '#c8323a');
  }
  if (t > 1.5) {
    const r = 0.45 * Math.min(1, (t - 1.5) * 3);
    for (const [fx, fy] of [[-0.7, 0.2], [0.7, 0.2], [0, -0.35]]) {
      ctx.fillStyle = '#f5f5f5'; ctx.beginPath(); ctx.arc(fx, top + fy, r, 0, 2 * Math.PI); ctx.fill();
    }
  }
  // The sea, over whatever sits in it: a band that follows the curve of the Earth.
  ctx.fillStyle = WATER; ctx.beginPath();
  ctx.arc(0, R, R, -Math.PI / 2 - 0.06, -Math.PI / 2 + 0.06); ctx.arc(0, R, R - 3, -Math.PI / 2 + 0.06, -Math.PI / 2 - 0.06, true);
  ctx.fill();
  if (t < 3) {
    ctx.fillStyle = 'rgba(255,255,255,' + (0.6 * (1 - t / 3)).toFixed(3) + ')';
    ctx.fillRect(-(3 + 5 * t), -0.08, 2.5, 0.16); ctx.fillRect(0.5 + 5 * t, -0.08, 2.5, 0.16);
  }
  for (const d of DROPS) {
    const y = -(d.vy * t - 7 * t * t);
    if (y < 0) box(d.vx * t, y, d.z, d.z, '#cfe6ff');
  }
  ctx.restore();
}
