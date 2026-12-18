// The Saturn V and Apollo spacecraft, part by part. Each part is drawn nose-up with its bottom
// edge at y, in metres, in a frame set up by the caller.
import { ctx, box, poly } from '../render/view.js';

export function partS1(y) {              // first stage: 17 long, 9 wide
  poly([-4.5, y - 5, -7.5, y, -4.5, y], '#6b7280'); poly([4.5, y - 5, 7.5, y, 4.5, y], '#6b7280');
  box(-4.5, y - 17, 9, 17, '#f2f2f2');
  box(-4.5, y - 17, 9, 1.5, '#1c1c1c');
  box(-4.5, y - 9, 2.25, 5, '#1c1c1c'); box(0, y - 9, 2.25, 5, '#1c1c1c');
  box(-3.6, y - 0.8, 2, 1.4, '#3b3f48'); box(-1, y - 0.8, 2, 1.4, '#3b3f48'); box(1.6, y - 0.8, 2, 1.4, '#3b3f48');
}
export function partS2(y) {              // second stage: 11 long, 9 wide
  box(-4.5, y - 11, 9, 11, '#f2f2f2');
  box(-4.5, y - 1.5, 9, 1.5, '#1c1c1c');
  box(-4.5, y - 11, 9, 0.8, '#1c1c1c');
}
export function partS3(y) {              // third stage plus the adapter that hides the lander: 11 long
  poly([-4.5, y, 4.5, y, 3.5, y - 2.5, -3.5, y - 2.5], '#1c1c1c');
  box(-3.5, y - 8, 7, 5.5, '#f2f2f2');
  poly([-3.5, y - 8, 3.5, y - 8, 3.25, y - 11, -3.25, y - 11], '#e3e5ea');
}
export function partSM(y, bell) {        // service module: 8 long, 6.5 wide
  if (bell) poly([-1, y - 0.3, 1, y - 0.3, 1.9, y + 2, -1.9, y + 2], '#3b3f48');
  box(-3.25, y - 8, 6.5, 8, '#c9ccd3');
  box(-3.25, y - 8, 6.5, 1, '#9aa0ab');
  box(-0.4, y - 6.5, 0.8, 5.5, '#9aa0ab');
}
export function partCM(y) {              // command module (the capsule): 5 tall
  poly([-3.25, y, 3.25, y, 1, y - 5, -1, y - 5], '#e6e9ee');
  box(-3.25, y - 0.7, 6.5, 0.7, '#5a4634');
  box(-0.7, y - 3.2, 1.4, 1, '#2d3a55');
}
// The lander is drawn at 60% of its old size so it fits inside the third-stage adapter.
const LM = 0.6;
export function partLMD(y) {             // lander descent stage with legs: 2.7 tall
  ctx.save(); ctx.translate(0, y); ctx.scale(LM, LM); y = 0;
  ctx.strokeStyle = '#8c8f98'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-4, y - 3.2); ctx.lineTo(-5.5, y - 0.2); ctx.moveTo(4, y - 3.2); ctx.lineTo(5.5, y - 0.2); ctx.stroke();
  box(-6.3, y - 0.35, 1.6, 0.35, '#8c8f98'); box(4.7, y - 0.35, 1.6, 0.35, '#8c8f98');
  poly([-0.9, y - 1.3, 0.9, y - 1.3, 1.5, y - 0.1, -1.5, y - 0.1], '#3b3f48');
  box(-4, y - 4.5, 8, 3.2, '#c9a13c');
  box(-4, y - 4.5, 8, 0.6, '#a07f2a');
  ctx.restore();
}
export function partLMA(y) {             // lander ascent stage: 3.3 tall
  ctx.save(); ctx.translate(0, y); ctx.scale(LM, LM); y = 0;
  poly([-3, y, 3, y, 3.4, y - 3, 1.8, y - 5.5, -1.8, y - 5.5, -3.4, y - 3], '#b4bac6');
  poly([-1.6, y - 2.2, 1.6, y - 2.2, 0.9, y - 3.8, -0.9, y - 3.8], '#2d3a55');
  ctx.restore();
}
