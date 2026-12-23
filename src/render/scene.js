// One frame of the game, back to front.
import { ctx, W, H, useCamera } from './view.js';
import { drawStars, drawBodies } from './world.js';
import { drawDebris, drawOtherCraft, drawShip } from './craft.js';
import { drawShipPath } from './paths.js';
import { drawParticles, drawAirEffects, drawHotSkins } from './effects.js';
import { drawHud } from './hud.js';

export function drawScene(f, topBox) {
  useCamera(f.cam);
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, W, H);

  // Everything in the world is drawn turned about the middle of the screen.
  const D = Math.hypot(W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.rotate(f.cam.rot); ctx.translate(-W / 2, -H / 2);
  drawStars(f.cam, D, !!f.level.warps);
  drawBodies(f, D);
  if (f.pred) drawShipPath(f);
  ctx.globalCompositeOperation = 'lighter';
  drawParticles(f);
  drawAirEffects(f);
  ctx.globalCompositeOperation = 'source-over';
  drawDebris(f);
  drawOtherCraft(f);
  if (!f.ship.dead) drawShip(f);
  ctx.globalCompositeOperation = 'lighter';
  drawHotSkins(f);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
  drawHud(f, topBox);
}
