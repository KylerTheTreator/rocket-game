// The Saturn V stack and the Apollo spacecraft it carries.
//
// A vehicle is plain data:
//   tanks        each tank's engine acceleration (m/s^2) and the total speed change it holds (m/s)
//   configs      what the player is flying at each step, in order. Each one has:
//                  len, halfWidth   size in metres (the wind is fitted to it)
//                  tank, flame      which tank feeds the engine (-1: none) and the flame's width
//                  drag             drag strength (see DRAG_* below)
//                  heating          how it heats in the air: { q, glow, rate }
//                  action           the label of the Stage button, '' when it does nothing
//                  footHalf         landers: half the width of the feet
//                  chute            with a parachute: { maxSpeed, drag }
//                  predictDrag      optional: drag to draw the path with, if not its own
//   debrisDrag   drag of dropped parts
//   parts        drawings of the parts that can be dropped, by name
//   draw(cfg, flame)   draws configuration cfg nose-up about its centre
import { G0 } from '../engine/physics.js';
import { ctx, box } from '../render/view.js';
import { drawFlame } from '../render/sprites.js';
import { partS1, partS2, partS3, partSM, partCM, partLMD, partLMA } from './saturn-v-parts.js';

// Drag strength, set by the speed at which drag equals weight at sea level.
export const DRAG_STACK = G0 / (60 * 60);   // rocket stages: terminal velocity 60 m/s
export const DRAG_CAPSULE = G0 / (17 * 17); // blunt capsule: 17 m/s
export const DRAG_CHUTE = G0 / (5 * 5);     // capsule under parachute: 5 m/s

// Bare stages heat up fast; the capsule's heat shield takes far more. The capsule's extra drag
// slows it high up in thin air, so its heating is scaled up to keep reentry fiery.
const STAGE_HEATING = { q: 1, glow: 1, rate: 1 / 60000 };
const SHIELD_HEATING = { q: 2.5, glow: 1.6, rate: 1 / 200000 };

// The configurations by name, for the rules that depend on them.
export const CFG = { STACK: 0, S2: 1, S3: 2, CSM_LM: 3, LM: 4, LM_ASCENT: 5, CSM: 6, CM: 7 };

const stage = { drag: DRAG_STACK, heating: STAGE_HEATING };
export const SATURN_V = {
  tanks: [
    { name: 'Stage 1', thrust: 16, dv: 80 },
    { name: 'Stage 2', thrust: 14, dv: 75 },
    { name: 'Stage 3', thrust: 10, dv: 75 },
    { name: 'Service module', thrust: 6, dv: 34 },
    { name: 'Lander descent', thrust: 5, dv: 48 },
    { name: 'Lander ascent', thrust: 5, dv: 50 },
  ],
  configs: [
    { ...stage, id: 'stack', len: 52, halfWidth: 4.5, tank: 0, flame: 8, action: 'Drop stage 1' },
    { ...stage, id: 's2', len: 35, halfWidth: 4.5, tank: 1, flame: 7, action: 'Drop stage 2' },
    { ...stage, id: 's3', len: 24, halfWidth: 3.5, tank: 2, flame: 5, action: 'Drop stage 3' },
    { ...stage, id: 'csm-lm', len: 19, halfWidth: 3.25, tank: 3, flame: 3, action: 'Undock lander' },   // command/service module + lander
    { ...stage, id: 'lm', len: 6, halfWidth: 2.4, tank: 4, flame: 1.5, action: 'Drop descent stage', footHalf: 3.8 },   // whole lander
    { ...stage, id: 'lm-ascent', len: 3.3, halfWidth: 2, tank: 5, flame: 1.2, action: '', footHalf: 1.9 },
    { ...stage, id: 'csm', len: 13, halfWidth: 3.25, tank: 3, flame: 3, action: 'Release capsule', predictDrag: DRAG_CAPSULE },
    { id: 'cm', len: 5, halfWidth: 3.25, tank: -1, flame: 0, action: '', drag: DRAG_CAPSULE, heating: SHIELD_HEATING,
      chute: { maxSpeed: 40, drag: DRAG_CHUTE } },   // the capsule
  ],
  debrisDrag: DRAG_STACK,
  parts: { S1: partS1, S2: partS2, S3: partS3, SM: y => partSM(y, true), LMD: partLMD, LMA: partLMA },
  draw: drawSaturnV,
};

function drawSaturnV(cfg, flame) {
  const c = SATURN_V.configs[cfg], half = c.len / 2;
  let y = half;
  if (flame) drawFlame(half + (cfg === CFG.CSM_LM || cfg === CFG.CSM ? 2 : 0), c.flame);
  if (cfg <= CFG.S3) {
    if (cfg === CFG.STACK) { partS1(y); y -= 17; }
    if (cfg <= CFG.S2) { partS2(y); y -= 11; }
    partS3(y); y -= 11;
    partSM(y, false); y -= 8;
    partCM(y); y -= 5;
    if (cfg <= CFG.S2) { box(-0.3, y - 3.5, 0.6, 3.5, '#8c8f98'); box(-0.7, y - 4.3, 1.4, 1, '#d8392f'); }   // escape tower
  } else if (cfg === CFG.CSM_LM) {
    partSM(y, true); y -= 8;
    partCM(y); y -= 5;
    ctx.save(); ctx.translate(0, y); ctx.scale(1, -1);   // the lander, docked upside down
    partLMA(3.3); partLMD(6);
    ctx.restore();
  } else if (cfg === CFG.LM) { partLMD(y); partLMA(y - 2.7); }
  else if (cfg === CFG.LM_ASCENT) partLMA(y);
  else if (cfg === CFG.CSM) { partSM(y, true); partCM(y - 8); }
  else partCM(y);
}
