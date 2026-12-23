// What the air does to a craft, drawn round it: embers and explosion debris, the vapour cone of
// the wind, the reentry fireball, and the parachute.
import { ctx, SX, SY } from './view.js';
import { shipConfig } from '../engine/flight.js';

// Explosion fragments and reentry embers, added together so they glow.
export function drawParticles(f) {
  const ship = f.ship, s = f.cam.s;
  for (const p of f.particles) {
    const t = p.life / p.max;
    if (p.spark) {
      // Embers: short bright streaks that trail away from the craft.
      const rvx = p.vx - ship.vx, rvy = p.vy - ship.vy, rl = Math.hypot(rvx, rvy) || 1, sl = p.size * 2.5 * Math.min(1, s);
      ctx.strokeStyle = 'rgba(255,' + Math.round(70 + 180 * t) + ',' + Math.round(30 + 150 * t * t) + ',' + (0.9 * t).toFixed(3) + ')';
      ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(SX(p.x), SY(p.y)); ctx.lineTo(SX(p.x) - rvx / rl * sl, SY(p.y) + rvy / rl * sl); ctx.stroke();
      ctx.lineCap = 'butt';
      continue;
    }
    ctx.fillStyle = 'rgba(255,' + Math.round(60 + 170 * t) + ',' + Math.round(20 + 60 * t * t) + ',' + (0.55 * t).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(SX(p.x), SY(p.y), Math.max(1, p.size * t * s), 0, 2 * Math.PI); ctx.fill();
  }
}

// The wind and the fireball, drawn at true size in a frame whose +x axis points along the
// velocity. Both scale with the craft.
export function drawAirEffects(f) {
  const ship = f.ship, s = f.cam.s, cfg = shipConfig(f), len = cfg.len;
  const fx = s * Math.max(0.2, len / 50);
  // The air's own frame: on a planet that is moving (Mars round the Sun), the flames stream back
  // from the way the craft moves through the air, not from the way it moves through space.
  const vx = f.air.vx, vy = f.air.vy, speed = Math.hypot(vx, vy);
  if (ship.dead || speed <= 1 || !(f.wind > 0.02 || f.heat > 0)) return;
  ctx.save();
  ctx.translate(SX(ship.x), SY(ship.y)); ctx.rotate(Math.atan2(-vy, vx)); ctx.scale(fx, fx);
  if (f.wind > 0.02) {
    // Size the wind to the craft as seen from the front, and start it just ahead of the leading end.
    const rel = ship.ang - Math.atan2(vy, vx), ca = Math.abs(Math.cos(rel)), sa = Math.abs(Math.sin(rel));
    const hw = len / 2 * sa + cfg.halfWidth * ca, hl = len / 2 * ca + cfg.halfWidth * sa;
    const u = hw / 12;
    ctx.save();
    ctx.scale(s / fx, s / fx); ctx.translate(hl + 0.8 * hw - 17 * u, 0); ctx.scale(u, u);
    drawWind(f.wind);
    ctx.restore();
  }
  if (f.heat > 0) drawFireball(f.heat);
  ctx.restore();
}

// The fire round another craft or a dropped part that is burning up (o.fire, set in flight.js).
export function drawFireOn(o, s) {
  if (!(o.fire > 0.02)) return;
  const fx = s * Math.max(0.2, o.half / 25);
  ctx.save();
  ctx.translate(SX(o.x), SY(o.y)); ctx.rotate(Math.atan2(-o.airVy, o.airVx)); ctx.scale(fx, fx);
  drawFireball(o.fire);
  ctx.restore();
}

// A soft vapour cone streaming back from the craft, built from nested layers so its edges stay soft.
const windWhite = a => 'rgba(235,245,255,' + Math.max(0, a).toFixed(3) + ')';
function drawWind(k) {
  const L = 40 + 30 * k, hw = 24 + 14 * k, flick = 0.9 + 0.2 * Math.random();
  for (const [sc, al] of [[1, 0.14], [0.86, 0.14], [0.72, 0.16], [0.58, 0.18]]) {
    const g = ctx.createLinearGradient(6, 0, -L * sc, 0);
    g.addColorStop(0, windWhite(0)); g.addColorStop(0.35, windWhite(al * k * flick * 0.4)); g.addColorStop(1, windWhite(0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(6, -8);
    ctx.quadraticCurveTo(-L * 0.3 * sc, -hw * 0.55 * sc, -L * sc, -hw * sc); ctx.lineTo(-L * sc, hw * sc);
    ctx.quadraticCurveTo(-L * 0.3 * sc, hw * 0.55 * sc, 6, 8);
    ctx.closePath(); ctx.fill();
  }
}

// Reentry: a fireball wrapped round the craft that streams back into a long plasma tail.
function drawFireball(heat) {
  const w = 30 + 14 * heat;
  const T = w + (70 + 300 * heat) * (0.9 + 0.2 * Math.random());
  const strength = Math.min(1, 0.35 + heat);
  const layers = [[1, '255,60,20', 0.45], [0.72, '255,140,40', 0.6], [0.42, '255,235,190', 0.85]];
  for (const [k, rgb, a] of layers) {
    ctx.save(); ctx.translate(w * k, 0); ctx.scale(k, k);   // each layer's widest part sits on the craft
    const g = ctx.createLinearGradient(-T, 0, 0, 0);
    g.addColorStop(0, 'rgba(' + rgb + ',0)');
    g.addColorStop(0.6, 'rgba(' + rgb + ',' + (0.5 * a * strength).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',' + (a * strength).toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-T, 0);
    ctx.quadraticCurveTo(-T * 0.45, -w * 0.5, -w * 2, -w * 0.95);
    ctx.bezierCurveTo(-w * 0.9, -w * 1.25, 0, -w * 0.8, 0, 0);
    ctx.bezierCurveTo(0, w * 0.8, -w * 0.9, w * 1.25, -w * 2, w * 0.95);
    ctx.quadraticCurveTo(-T * 0.45, w * 0.5, -T, 0);
    ctx.fill();
    ctx.restore();
  }
}

// An open parachute trails behind, opposite to the direction of travel.
export function drawChute(f) {
  const ship = f.ship, s = f.cam.s;
  ctx.save(); ctx.translate(SX(ship.x), SY(ship.y)); ctx.rotate(Math.atan2(-f.air.vy, f.air.vx)); ctx.scale(s, s);
  ctx.strokeStyle = '#d7dbe3'; ctx.lineWidth = 0.25;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, -8); ctx.moveTo(0, 0); ctx.lineTo(-16, 8); ctx.moveTo(0, 0); ctx.lineTo(-24, 0); ctx.stroke();
  ctx.fillStyle = '#f08a3c';
  ctx.beginPath(); ctx.ellipse(-16, 0, 8, 8, 0, Math.PI / 2, 3 * Math.PI / 2); ctx.fill();
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath(); ctx.ellipse(-16, 0, 8, 3.5, 0, Math.PI / 2, 3 * Math.PI / 2); ctx.fill();
  ctx.restore();
}
