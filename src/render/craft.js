// The craft: dropped parts, other craft (with their paths and a ring or a pointer to find them
// by), and the ship itself. Each is drawn at its true size; once that is too small to see, an
// arrow stands in for it.
import { ctx, W, H, SX, SY, at, box, poly } from './view.js';
import { craftIcon, ICON_BELOW } from './sprites.js';
import { drawCraftPath } from './paths.js';
import { drawChute } from './effects.js';
import { shipConfig } from '../engine/flight.js';

export function drawDebris(f) {
  const s = f.cam.s, art = f.level.debrisArt;
  for (const d of f.debris) {
    if (d.half * 2 * s < 3) { box(SX(d.x) - 1, SY(d.y) - 1, 2, 2, '#aab'); continue; }
    at(d.x, d.y, d.ang, s, () => art[d.kind](d.half));
  }
}

export function drawOtherCraft(f) {
  const s = f.cam.s, rot = f.cam.rot;
  for (const c of f.craft) {
    ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]);
    if (c.pred) drawCraftPath(f, c.pred, c.pathColor);
    ctx.setLineDash([]);
    const cx = SX(c.x), cy = SY(c.y);
    if (c.half * 2 * s >= ICON_BELOW) at(c.x, c.y, c.ang, s, () => f.vehicle.draw(c.cfg, false));
    else if (c.marker === false) continue;   // a craft that is only scenery has no icon, ring or pointer
    else at(c.x, c.y, c.ang, 1, () => craftIcon(c.color, false));
    if (c.marker === false && !c.circle) continue;
    ctx.strokeStyle = c.circle ? '#8df0a8' : c.color; ctx.lineWidth = 1.5;
    // Where it really is on the screen, after the view's turn.
    const rc = Math.cos(rot), rsn = Math.sin(rot);
    const tx = W / 2 + (cx - W / 2) * rc - (cy - H / 2) * rsn, ty = H / 2 + (cx - W / 2) * rsn + (cy - H / 2) * rc;
    if (tx > 20 && tx < W - 20 && ty > 20 && ty < H - 20) {
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(c.ring * s, 12), 0, 2 * Math.PI); ctx.stroke();
    } else {
      // Off screen: a pointer at the edge of the view.
      const a = Math.atan2(cy - H / 2, cx - W / 2), rad = Math.min(W, H) / 2 - 40;
      ctx.save(); ctx.translate(W / 2 + Math.cos(a) * rad, H / 2 + Math.sin(a) * rad); ctx.rotate(a);
      poly([10, 0, -6, -7, -6, 7], c.color);
      ctx.restore();
    }
  }
}

export function drawShip(f) {
  const ship = f.ship, s = f.cam.s, big = shipConfig(f).len * s >= ICON_BELOW;
  if (ship.chute === 1 && !ship.landed && Math.hypot(f.air.vx, f.air.vy) > 0.5 && big) drawChute(f);
  if (!big) at(ship.x, ship.y, ship.ang, 1, () => craftIcon('#fff', f.burning));
  else if (!f.level.drawShip?.(f)) at(ship.x, ship.y, ship.ang, s, () => f.vehicle.draw(ship.cfg, f.burning ? f.throttle : 0));
  f.level.drawOverShip?.(f);
}
