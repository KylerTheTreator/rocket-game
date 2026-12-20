// Ares, the ship that goes to Mars and back: a transfer tug (three round tanks, solar wing) that
// carries a command module and a Mars lander, and starts docked to a refuelling station in Earth
// orbit. The same data shape as the Saturn V (see saturn-v.js).
//
// How the mission goes:
//   1. Fill the tug's tanks at the station, undock, burn for Mars, cross, brake into orbit.
//   2. Undock the lander (in its heat shield). The tug and command module wait in orbit.
//   3. The lander burns down into Mars's thin air, opens its parachute, drops the heat shield, and
//      brakes with its engine to land.
//   4. Drop the descent stage (it stays as the launch platform), lift off in the ascent vehicle,
//      and dock with the command module.
//   5. The tug burns for Earth; release the command module, and it lands in the sea.
import { ctx, box, poly } from '../render/view.js';
import { drawFlame } from '../render/sprites.js';
import { G0 } from '../engine/physics.js';
import { partCM } from './saturn-v-parts.js';

// Drag strength is set by the speed at which drag equals weight at the ground, so a craft's feel
// is easy to read. Mars's ground: g 3.71, air 1.6% of Earth's. The lander falls at 15 m/s in its
// shell, a parachute holds it to 9 m/s: still above the 6 m/s the legs take, so the descent
// engine has to finish the job. Earth's ground (the capsule at the end): as in Apollo.
const MARS_G = 3.71, MARS_GROUND_AIR = 0.016;
const marsDrag = terminal => MARS_G / (terminal * terminal * MARS_GROUND_AIR);
export const DRAG_ENTRY = marsDrag(15);
export const DRAG_MARS_ROCKET = marsDrag(60);   // the ascent vehicle on its way up: slim, like a rocket stage
export const DRAG_MARS_CHUTE = marsDrag(9);
export const DRAG_STACK = G0 / (60 * 60);      // Earth: bare craft, terminal velocity 60 m/s
export const DRAG_CAPSULE = G0 / (17 * 17);    // Earth: the capsule, 17 m/s
export const DRAG_CHUTE = G0 / (5 * 5);        // Earth: the capsule under its parachute, 5 m/s

// Bare craft heat as little as in Apollo. The Mars shield takes far more, and its glow starts at the
// speeds a Mars entry has (Earth's reentry is faster and in much thicker air). Without it the
// lander can't take any heat. The capsule's own shield is Apollo's.
// On Mars the fire shows only at the top speeds of the entry (v0..v1, m/s): glow is low because
// the air near the ground is thick enough that density * v^3 alone would keep a slow craft burning.
const BARE_HEATING = { q: 1, glow: 1, rate: 1 / 60000 };
// Embers on Mars: it is slower than Earth's air, so they must be thrown back harder to look right:
// sparkCarry is how much of the craft's speed they start with, sparkScatter their spread as a share of it.
const MARS_SPARKS = { sparkCarry: 0.05, sparkScatter: 0.12 };
const MARS_SHIELD_HEATING = { q: 1200, glow: 0.1, rate: 1 / 200000, v0: 25, v1: 32, rhoGlow: 0.0012, rhoWind: 0.004, ...MARS_SPARKS };
const MARS_LANDER_HEATING = { q: 50, glow: 0.1, rate: 1 / 20000, v0: 25, v1: 32, rhoGlow: 0.0012, rhoWind: 0.004, ...MARS_SPARKS };
const CM_HEATING = { q: 2.5, glow: 1.6, rate: 1 / 200000 };
const MARS_CHUTE = { maxSpeed: 40, drag: DRAG_MARS_CHUTE };   // rips off above this speed (m/s)

// Lengths in metres.
export const TUG_LEN = 23, CM_LEN = 5, SHIELD_LEN = 0.8, DESCENT_LEN = 2.6, ASCENT_LEN = 9.4;
export const LANDER_LEN = DESCENT_LEN + ASCENT_LEN;      // the lander without its heat shield
export const ENTRY_LEN = LANDER_LEN + SHIELD_LEN;        // the lander in its heat shield
const STACK_LEN = TUG_LEN + CM_LEN + ENTRY_LEN;
const TUG_CM_LEN = TUG_LEN + CM_LEN;

export const CFG = { STACK: 0, TUG: 1, ENTRY: 2, LANDER: 3, ASCENT: 4, CM: 5, STATION: 6 };

export const ARES = {
  tanks: [
    { name: 'Tug', thrust: 3, dv: 110 },
    { name: 'Descent engine', thrust: 7, dv: 45 },
    { name: 'Ascent engine', thrust: 7, dv: 120 },
  ],
  configs: [
    { id: 'stack', len: STACK_LEN, halfWidth: 4, tank: 0, flame: 5, drag: DRAG_STACK, heating: BARE_HEATING, action: 'Undock lander' },
    { id: 'tug', len: TUG_CM_LEN, halfWidth: 4, tank: 0, flame: 5, drag: DRAG_STACK, heating: BARE_HEATING, action: 'Release capsule' },
    { id: 'entry', len: ENTRY_LEN, halfWidth: 3, tank: 1, flame: 2, drag: DRAG_ENTRY, heating: MARS_SHIELD_HEATING, action: 'Drop heat shield', chute: MARS_CHUTE },
    { id: 'lander', len: LANDER_LEN, halfWidth: 2.6, tank: 1, flame: 2, drag: DRAG_ENTRY, heating: MARS_LANDER_HEATING, action: 'Drop descent stage',
      footHalf: 4.6, chute: MARS_CHUTE },
    // The ascent vehicle stands on the descent stage it leaves behind, so it keeps that stage's height:
    // the bottom DESCENT_LEN of it is empty, and the platform sits there.
    { id: 'ascent', len: LANDER_LEN, halfWidth: 2.4, tank: 2, flame: 1.6, drag: DRAG_MARS_ROCKET, heating: MARS_LANDER_HEATING, action: '', footHalf: 2.4 },
    { id: 'cm', len: CM_LEN, halfWidth: 3.25, tank: -1, flame: 0, drag: DRAG_CAPSULE, heating: CM_HEATING, action: '',
      chute: { maxSpeed: 40, drag: DRAG_CHUTE } },
    { id: 'station', len: 26, halfWidth: 8, tank: -1, flame: 0, drag: DRAG_STACK, heating: BARE_HEATING, action: '' },
  ],
  debrisDrag: DRAG_STACK,
  parts: { SHIELD: partShield, DESCENT: partDescent, ASCENT: partAscent, TUG: partTug },
  draw: drawAres,
};

// ---------- the parts ----------
// Each is drawn nose-up with its bottom edge at y, in metres, in a frame set up by the caller.

const WHITE = '#f7f6f2', CREAM = '#f1efe8', GREY = '#888780', DARK = '#5f5e5a', LIGHT = '#d3d1c7', BLACK = '#2c2c2a';

function disc(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill(); }

// The tug: three round tanks on a spine, an engine below, a solar wing and a docking collar. 23 long.
function partTug(y) {
  poly([-1.1, y - 1.4, 1.1, y - 1.4, 1.9, y + 0.1, -1.9, y + 0.1], DARK);          // engine bell
  box(-2, y - 2.2, 4, 1, GREY);                                                    // engine mount
  box(-0.5, y - TUG_LEN + 1.2, 1, TUG_LEN - 3.4, GREY);                            // spine
  for (const c of [5.4, 11.4, 17.4]) {                                             // the tanks
    disc(0, y - c, 3.05, WHITE);
    box(-3.05, y - c - 0.25, 6.1, 0.5, BLACK);
  }
  box(-8.6, y - 20.7, 17.2, 0.8, '#185fa5');                                       // solar wing
  box(-8.6, y - 20.3, 17.2, 0.1, LIGHT);
  box(-1.4, y - TUG_LEN, 2.8, 1.5, LIGHT);                                         // docking collar
}

// The lander's two halves. The ascent vehicle: a domed capsule on a tall white body, 9.4 long.
function partAscent(y) {
  // One smooth shape from the feet to the top: the body tapers into the cabin with no ridge between
  // them, and the cabin ends in a plain dome (no cap).
  poly([-2.3, y, 2.3, y, 2.1, y - 7.3, -2.1, y - 7.3], WHITE);
  box(-1.6, y - 7.1, 0.3, 6.9, LIGHT); box(1.3, y - 7.1, 0.3, 6.9, LIGHT);
  box(-0.4, y - 6.9, 0.8, 6.5, '#e1e0d8');
  box(-2.3, y - 1.5, 4.6, 0.4, BLACK); box(-2.1, y - 4.7, 4.2, 0.3, BLACK);
  poly([-2.1, y - 7.3, 2.1, y - 7.3, 1.6, y - 8.8, -1.6, y - 8.8], CREAM);        // the cabin
  box(-0.45, y - 8.5, 0.9, 0.6, BLACK);                                            // window
  ctx.fillStyle = CREAM; ctx.beginPath(); ctx.ellipse(0, y - 8.8, 1.6, 0.7, 0, Math.PI, 2 * Math.PI); ctx.fill();
}
// The descent stage: a grey skirt, an engine bell, and four splayed legs with round feet. 2.6 tall.
function partDescent(y) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = GREY; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.moveTo(-2.2, y - 1.9); ctx.lineTo(-4.6, y - 0.1); ctx.moveTo(2.2, y - 1.9); ctx.lineTo(4.6, y - 0.1); ctx.stroke();
  ctx.strokeStyle = DARK; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.moveTo(-1.5, y - 1.8); ctx.lineTo(-2.8, y - 0.1); ctx.moveTo(1.5, y - 1.8); ctx.lineTo(2.8, y - 0.1); ctx.stroke();
  ctx.lineCap = 'butt';
  box(-5.2, y - 0.25, 1.2, 0.25, LIGHT); box(4, y - 0.25, 1.2, 0.25, LIGHT);
  box(-3.2, y - 0.25, 0.9, 0.25, GREY); box(2.3, y - 0.25, 0.9, 0.25, GREY);
  poly([-0.9, y - 0.9, 0.9, y - 0.9, 1.3, y + 0.1, -1.3, y + 0.1], DARK);          // engine bell
  poly([-2.5, y - 2.6, 2.5, y - 2.6, 2.1, y - 0.9, -2.1, y - 0.9], GREY);          // skirt
  box(-2.3, y - 2.2, 4.6, 0.3, DARK);
}
// The heat shield on its own: a wide, shallow dish under the lander, 0.8 thick.
function partShield(y) {
  poly([-3.2, y, 3.2, y, 2.7, y - 0.8, -2.7, y - 0.8], '#5a3a2a');
}
// The lander whole, shield at the bottom, nose-up: 12.8 with the shield, 12 without.
function partLander(y, shield) {
  if (shield) { partShield(y); y -= SHIELD_LEN; }
  partDescent(y); partAscent(y - DESCENT_LEN);
}

// The refuelling station: a long truss with two tanks, a habitat ring and solar panels. 26 long.
function partStation(y) {
  box(-0.7, y - 26, 1.4, 26, GREY);
  for (const c of [5, 21]) { disc(0, y - c, 2.6, WHITE); box(-2.6, y - c - 0.2, 5.2, 0.4, BLACK); }
  ctx.strokeStyle = LIGHT; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(0, y - 13, 5.6, 0, 2 * Math.PI); ctx.stroke();
  disc(0, y - 13, 1.3, GREY);
  box(-15, y - 10.6, 11, 0.8, '#185fa5'); box(4, y - 10.6, 11, 0.8, '#185fa5');
  box(-15, y - 15.4, 11, 0.8, '#185fa5'); box(4, y - 15.4, 11, 0.8, '#185fa5');
  box(-1.2, y - 26.8, 2.4, 1, LIGHT); box(-1.2, y - 0.2, 2.4, 1, LIGHT);          // docking collars
}

function drawAres(cfg, flame) {
  const c = ARES.configs[cfg], half = c.len / 2;
  let y = half;
  if (cfg === CFG.STATION) { partStation(y); return; }
  if (flame) drawFlame(half + (cfg === CFG.STACK || cfg === CFG.TUG ? 1.8 : cfg === CFG.ASCENT ? -DESCENT_LEN : cfg === CFG.ENTRY ? 0.4 : 0.1), c.flame);
  if (cfg === CFG.STACK || cfg === CFG.TUG) {
    partTug(y); y -= TUG_LEN; partCM(y); y -= CM_LEN;
    if (cfg === CFG.STACK) { ctx.save(); ctx.translate(0, y); ctx.scale(1, -1); partLander(ENTRY_LEN, true); ctx.restore(); }   // docked nose to nose, upside down
  }
  else if (cfg === CFG.ENTRY) partLander(y, true);
  else if (cfg === CFG.LANDER) partLander(y, false);
  else if (cfg === CFG.ASCENT) partAscent(y - DESCENT_LEN);
  else partCM(y);
}
