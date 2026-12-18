// Predicted paths and the points marked on them, drawn as seen from the focus body: from the
// primary, or from a moon (drawn around that moon where it is now, so an orbit of it looks
// like an orbit).
import { ctx, SX, SY, camera } from './view.js';
import { pathFrame } from '../engine/camera.js';
import { shipHalf } from '../engine/flight.js';

export function label(text, x, y, color) {
  ctx.font = '12px system-ui, sans-serif';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,15,.8)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function marker(x, y, text, color, dy) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 4, 0, 2 * Math.PI); ctx.fill();
  ctx.save(); ctx.translate(x, y); ctx.rotate(-camera().rot);   // keep the words upright when the view is turned
  label(text, 8, dy, color);
  ctx.restore();
}
function cross(x, y) {
  ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke();
}
function strokePath(p, ox, oy, color) {
  if (p.length <= 2) return;
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.moveTo(SX(ox + p[0]), SY(oy + p[1]));
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(SX(ox + p[i]), SY(oy + p[i + 1]));
  ctx.stroke();
}

// A predicted path (see predict.js) as seen from body F.
const pathSeenFrom = (pred, F) => F.orbit ? pred.rel[F.id] : pred.abs;

// Another craft's path: just the line.
export function drawCraftPath(f, pred, color) {
  const F = pathFrame(f);
  strokePath(pathSeenFrom(pred, F), F.x, F.y, color);
}

// The ship's path, with its high and low points, and a cross wherever it hits the ground.
export function drawShipPath(f) {
  const pred = f.pred, F = pathFrame(f), sys = f.system, g = F.radius + shipHalf(f);
  ctx.lineWidth = 1.5; ctx.setLineDash([3, 6]);
  strokePath(pathSeenFrom(pred, F), F.x, F.y, F.orbit ? 'rgba(150,215,255,.9)' : 'rgba(255,255,255,.75)');
  ctx.setLineDash([]);
  const ev = pred.at[F.id], lo = ev.pe || ev.near;
  if (ev.ap) marker(SX(F.x + ev.ap.x), SY(F.y + ev.ap.y), 'High ' + Math.round(ev.ap.r - g) + ' m', '#ffd166', -6);
  if (lo) marker(SX(F.x + lo.x), SY(F.y + lo.y), (ev.pe ? 'Low ' : 'Closest ') + Math.round(lo.r - g) + ' m', '#7fe0ff', 16);
  // Impacts: the focus body's first, then the others'.
  for (const b of [F, ...sys.bodies.filter(o => o !== F)]) {
    const imp = pred.at[b.id].impact;
    if (!imp) continue;
    if (F.orbit) cross(SX(F.x + imp.rel[F.id].x), SY(F.y + imp.rel[F.id].y));
    else cross(SX(imp.x), SY(imp.y));
  }
}
