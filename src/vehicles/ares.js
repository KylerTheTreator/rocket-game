// Ares, the ship that goes to Mars: a departure stage, a cruise stage, and the entry capsule with
// the lander inside it. The same data shape as the Saturn V (see saturn-v.js).
//
// How it goes: the departure stage burns you out of Earth orbit and is dropped; the cruise stage
// steers on the way and brakes you into orbit round Mars and is dropped; the capsule then falls
// into the air on its heat shield, opens its parachute, drops the shield, and the lander's engine
// does the last of the braking.
import { ctx, box, poly } from '../render/view.js';
import { drawFlame } from '../render/sprites.js';

// Drag strength, set by the speed at which drag equals weight at the ground of Mars (g = 3.71,
// air 1.6% of Earth's), so a craft's feel there is easy to read: a capsule falls at 15 m/s
// without its parachute, a parachute holds it to 9 m/s: still faster than the 6 m/s the legs can
// take, so the lander's engine has to do the last of the braking. (In Earth's thick air they are
// far draggier: nobody flies this ship in Earth's air.)
const MARS_G = 3.71, MARS_GROUND_AIR = 0.016;
const dragFor = terminal => MARS_G / (terminal * terminal * MARS_GROUND_AIR);
export const DRAG_STACK = dragFor(60);
export const DRAG_CAPSULE = dragFor(15);
export const DRAG_CHUTE = dragFor(9);

// Bare stages heat as little as Earth's do. The capsule's heat shield takes far more, and its
// glow starts at the speeds a Mars entry has (Earth's reentry is faster and in much thicker air).
const BARE_HEATING = { q: 1, glow: 1, rate: 1 / 60000 };
const SHIELD_HEATING = { q: 1200, glow: 1, rate: 1 / 200000, v0: 15, v1: 32, rhoGlow: 0.0012, rhoWind: 0.004 };
// With the shield gone the lander is just a lander: it can't take any heat.
const LANDER_HEATING = { q: 50, glow: 1, rate: 1 / 20000, v0: 15, v1: 32, rhoGlow: 0.0012, rhoWind: 0.004 };

export const CFG = { STACK: 0, CRUISE: 1, ENTRY: 2, LANDER: 3 };
const CHUTE = { maxSpeed: 40, drag: DRAG_CHUTE };   // rips off above this speed

export const ARES = {
  tanks: [
    { name: 'Departure stage', thrust: 5, dv: 60 },
    { name: 'Cruise stage', thrust: 2.5, dv: 55 },
    { name: 'Lander engine', thrust: 7, dv: 40 },
  ],
  configs: [
    { id: 'stack', len: 22, halfWidth: 3, tank: 0, flame: 4, drag: DRAG_STACK, heating: BARE_HEATING, action: 'Drop departure stage' },
    { id: 'cruise', len: 13, halfWidth: 3, tank: 1, flame: 2.5, drag: DRAG_STACK, heating: BARE_HEATING, action: 'Drop cruise stage' },
    { id: 'entry', len: 7, halfWidth: 3, tank: -1, flame: 0, drag: DRAG_CAPSULE, heating: SHIELD_HEATING, action: 'Drop heat shield', chute: CHUTE },
    { id: 'lander', len: 5, halfWidth: 2.2, tank: 2, flame: 1.6, drag: DRAG_CAPSULE, heating: LANDER_HEATING, action: '', footHalf: 3, chute: CHUTE },
  ],
  debrisDrag: DRAG_STACK,
  parts: { DEP: partDeparture, CRUISE: partCruise, SHIELD: y => partShield(y) },
  draw: drawAres,
};

// ---------- the parts ----------
// Each is drawn nose-up with its bottom edge at y, in metres, in a frame set up by the caller.

function partDeparture(y) {              // departure stage: 9 long, 6 wide
  poly([-1.1, y - 0.3, 1.1, y - 0.3, 2, y + 1.8, -2, y + 1.8], '#3b3f48');
  box(-3, y - 9, 6, 9, '#e8e8ee');
  box(-3, y - 9, 6, 1, '#2b3a67'); box(-3, y - 1.6, 6, 0.7, '#2b3a67');
  box(-0.4, y - 7, 0.8, 4, '#d8392f');
}
function partCruise(y) {                 // cruise stage with its solar wings: 6 long, 4.4 wide
  box(-8.2, y - 3.6, 6, 0.8, '#3a5a9a'); box(2.2, y - 3.6, 6, 0.8, '#3a5a9a');
  box(-2.2, y - 6, 4.4, 6, '#b9bec9');
  box(-2.2, y - 6, 4.4, 0.8, '#8c92a0');
  box(-0.3, y - 7.4, 0.6, 1.4, '#8c92a0');                // the dish's mast
}
function partShield(y) {                 // the heat shield on its own: 0.8 thick
  poly([-3, y, 3, y, 2.6, y - 0.8, -2.6, y - 0.8], '#5a3a2a');
}
function partEntry(y) {                  // the entry capsule on its heat shield: 7 tall
  partShield(y);
  poly([-2.6, y - 0.8, 2.6, y - 0.8, 1.2, y - 7, -1.2, y - 7], '#e9e6df');
  box(-0.5, y - 4.4, 1, 1, '#2d3a55');
}
function partLander(y) {                 // the lander on its legs: 5 tall
  ctx.strokeStyle = '#8c8f98'; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.moveTo(-1.6, y - 2.6); ctx.lineTo(-3, y - 0.2); ctx.moveTo(1.6, y - 2.6); ctx.lineTo(3, y - 0.2); ctx.stroke();
  box(-3.5, y - 0.3, 1.2, 0.3, '#8c8f98'); box(2.3, y - 0.3, 1.2, 0.3, '#8c8f98');
  poly([-0.7, y - 1.7, 0.7, y - 1.7, 1.2, y - 0.1, -1.2, y - 0.1], '#3b3f48');
  box(-2.2, y - 4.4, 4.4, 2.8, '#d9d9de');
  box(-2.2, y - 3.4, 4.4, 0.7, '#d8793a');
  poly([-2.2, y - 4.4, 2.2, y - 4.4, 1.2, y - 5, -1.2, y - 5], '#b4bac6');
}

function drawAres(cfg, flame) {
  const c = ARES.configs[cfg], half = c.len / 2;
  let y = half;
  if (flame) drawFlame(half + (cfg === CFG.STACK ? 1.8 : 0), c.flame);
  if (cfg === CFG.STACK) { partDeparture(y); y -= 9; }
  if (cfg <= CFG.CRUISE) { partCruise(y); y -= 6; }
  if (cfg <= CFG.ENTRY) partEntry(y);
  else partLander(y);
}
