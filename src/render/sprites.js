// Small drawings shared by every level: an engine flame, the arrow that stands in for a craft
// too small to see, and a chunky little astronaut.
import { ctx, box, poly } from './view.js';

// An engine flame below y, w wide, flickering in length and shorter at low power (0..1).
export function drawFlame(y, w, power = 1) {
  const len = w * (0.25 + 0.75 * power) * (3.2 + 2 * Math.random());
  poly([-w / 2, y, 0, y + len, w / 2, y], '#ff8a1e');
  poly([-w / 4, y, 0, y + len * 0.55, w / 4, y], '#ffe27a');
}

export const ICON_BELOW = 10;   // px: a craft smaller than this on screen is shown as an arrow
// An arrow pointing up the canvas (nose-up), with a flame when the engine is on.
export function craftIcon(color, flame) {
  if (flame) poly([-2.5, 4, 0, 9 + 5 * Math.random(), 2.5, 4], '#ffb347');
  ctx.strokeStyle = 'rgba(5,7,15,.8)'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = color; ctx.fill(); ctx.lineJoin = 'miter';
}
// An astronaut in squares of P metres, feet at (x, yf), facing right or left, mid-step or not,
// saluting or not.
export function pixelGuy(x, yf, P, right, step, salute) {
  const g = (i, j, w, h, c) => box(x + i * P, yf + j * P, w * P, h * P, c);
  g(0, -7, 3, 3, '#f2f2f2'); g(right ? 1 : 0, -6, 2, 1, '#d9a520');          // helmet, visor
  g(0, -4, 3, 2, '#f2f2f2'); g(right ? -1 : 3, -5, 1, 3, '#b0b4bc');         // suit, backpack
  g(0, -2, 1, step ? 1 : 2, '#f2f2f2'); g(2, -2, 1, step ? 2 : 1, '#f2f2f2');
  if (salute) g(right ? 3 : -1, -6, 1, 2, '#f2f2f2');
}
