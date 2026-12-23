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
import { MARS_AIR_DENSITY } from '../worlds/solar-system.js';
import { drawFlame } from '../render/sprites.js';
import { partCM } from './saturn-v-parts.js';
import { BARE_HEATING, SHIELD_HEATING, EARTH_CHUTE } from './saturn-v.js';

// The lander's parachute is a drogue: small and strong, to be opened high up at orbital speed, where it takes off
// most of the speed. Near Mars's ground it still falls at 14 m/s, far above the 6 m/s the legs take: the descent
// engine does the landing. (With no parachute it hits at about 25.)
const MARS_G = 3.71;
const MARS_CHUTE = { maxSpeed: 100, drag: MARS_G / (14 * 14 * MARS_AIR_DENSITY), size: 0.6 };   // rips off above maxSpeed (m/s)

// Lengths in metres.
export const TUG_LEN = 23, CM_LEN = 5, SHIELD_LEN = 0.8, DESCENT_LEN = 2.6, ASCENT_LEN = 9.4;
export const LANDER_LEN = DESCENT_LEN + ASCENT_LEN;      // the lander without its heat shield
export const ENTRY_LEN = LANDER_LEN + SHIELD_LEN;        // the lander in its heat shield
export const STACK_LEN = TUG_LEN + CM_LEN + ENTRY_LEN;
const TUG_CM_LEN = TUG_LEN + CM_LEN;

export const CFG = { STACK: 0, TUG: 1, ENTRY: 2, LANDER: 3, ASCENT: 4, CM: 5, STATION: 6 };

export const ARES = {
  // ratio: see vehicles/saturn-v.js. The descent engine is throttled down as it lightens, so its push stays the same.
  tanks: [
    { name: 'Tug', thrust: 3, dv: 110, ratio: 2 },
    { name: 'Descent engine', thrust: 7, dv: 45 },
    { name: 'Ascent engine', thrust: 7, dv: 120, ratio: 2.7 },
  ],
  configs: [
    { id: 'stack', len: STACK_LEN, halfWidth: 4, tank: 0, flame: 5, heating: BARE_HEATING, action: 'Undock lander' },
    { id: 'tug', len: TUG_CM_LEN, halfWidth: 4, tank: 0, flame: 5, heating: BARE_HEATING, action: 'Release capsule' },
    { id: 'entry', len: ENTRY_LEN, halfWidth: 3, tank: 1, flame: 2, heating: SHIELD_HEATING, action: 'Drop heat shield', chute: MARS_CHUTE },
    { id: 'lander', len: LANDER_LEN, halfWidth: 2.6, tank: 1, flame: 2, heating: BARE_HEATING, action: 'Drop descent stage',
      footHalf: 4.6, chute: MARS_CHUTE },
    { id: 'ascent', len: ASCENT_LEN, halfWidth: 2.4, tank: 2, flame: 1.6, heating: BARE_HEATING, action: '', footHalf: 2.4 },
    { id: 'cm', len: CM_LEN, halfWidth: 3.25, tank: -1, flame: 0, heating: SHIELD_HEATING, action: '', chute: EARTH_CHUTE },
    { id: 'station', len: 26, halfWidth: 8, tank: -1, flame: 0, heating: BARE_HEATING, action: '' },
  ],
  debrisHeating: BARE_HEATING,
  parts: { SHIELD: partShield, DESCENT: partDescent, ASCENT: partAscent, LANDER: y => partLander(y, false), TUG: partTug },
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
  if (flame) drawFlame(half + (cfg === CFG.STACK || cfg === CFG.TUG ? 1.8 : cfg === CFG.ENTRY ? 0.4 : 0.1), c.flame, flame);
  if (cfg === CFG.STACK || cfg === CFG.TUG) {
    partTug(y); y -= TUG_LEN; partCM(y); y -= CM_LEN;
    if (cfg === CFG.STACK) { ctx.save(); ctx.translate(0, y); ctx.scale(1, -1); partLander(ENTRY_LEN, true); ctx.restore(); }   // docked nose to nose, upside down
  }
  else if (cfg === CFG.ENTRY) partLander(y, true);
  else if (cfg === CFG.LANDER) partLander(y, false);
  else if (cfg === CFG.ASCENT) partAscent(y);
  else partCM(y);
}
