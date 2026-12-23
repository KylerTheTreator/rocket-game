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

// What the air does to the ship, to other craft and to dropped parts, all drawn the same way.
export function drawAirEffects(f) {
  const ship = f.ship, cfg = shipConfig(f), s = f.cam.s;
  for (const c of f.craft) drawAirOn(c, s, c.half, f.vehicle.configs[c.cfg].halfWidth, c.airVx, c.airVy, c.wind, c.temp, c.fire);
  for (const d of f.debris) if (!d.fixed) drawAirOn(d, s, d.half, Math.min(d.half, 3.5), d.airVx, d.airVy, d.wind, d.temp, d.fire);
  if (!ship.dead) drawAirOn(ship, s, cfg.len / 2, cfg.halfWidth, f.air.vx, f.air.vy, f.wind, f.temp, f.heat);
}
// The wind, the glow of the skin and the fireball round o, at true size, in a frame whose +x axis points along
// its velocity through the air (vx, vy): on a planet that is moving (Mars round the Sun) the flames
// stream back from the way the craft moves through the air, not from the way it moves through space.
function drawAirOn(o, s, half, halfWidth, vx, vy, wind, temp, fire) {
  if (!(wind > 0.02 || fire > 0.01 || temp > 700) || Math.hypot(vx, vy) <= 1) return;
  const dir = Math.atan2(vy, vx), fx = Math.max(0.2, half / 25);
  // Half the craft's length and width as the air meets it.
  const ca = Math.abs(Math.cos(o.ang - dir)), sa = Math.abs(Math.sin(o.ang - dir));
  const hl = half * ca + halfWidth * sa, hw = half * sa + halfWidth * ca;
  ctx.save();
  ctx.translate(SX(o.x), SY(o.y)); ctx.rotate(-dir); ctx.scale(s, s);
  if (wind > 0.02) {   // just ahead of the leading end
    const u = hw / 12;
    ctx.save(); ctx.translate(hl + 0.8 * hw - 17 * u, 0); ctx.scale(u, u);
    drawWind(wind);
    ctx.restore();
  }
  drawSkinGlow(temp, hl, hw);
  if (fire > 0.01) { ctx.scale(fx, fx); drawFireball(fire); }
  ctx.restore();
}

// The colour of something hot enough to glow, as 'r,g,b': dull red from about 700 K, orange, yellow, white.
const HOT = [[700, 190, 25, 8], [1100, 245, 80, 25], [1500, 255, 140, 45], [2100, 255, 205, 120], [3200, 255, 245, 225]];
function hotColor(T) {
  let i = 1;
  while (i < HOT.length - 1 && T > HOT[i][0]) i++;
  const a = HOT[i - 1], b = HOT[i], k = Math.max(0, Math.min(1, (T - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k)).join(',');
}
// The skin glowing on the side that meets the air, with a short faint trail, in a frame at the craft's
// middle whose +x axis points along the velocity, in metres. hl, hw: half its length and width as seen from there.
function drawSkinGlow(T, hl, hw) {
  const k = Math.max(0, Math.min(1, (T - 700) / 300));
  if (k <= 0) return;
  const rgb = hotColor(T), a = 0.9 * k, L = hl * (1.2 + 1.6 * k) * (0.95 + 0.1 * Math.random());
  const t = ctx.createLinearGradient(hl, 0, -hl - L, 0);
  t.addColorStop(0, 'rgba(' + rgb + ',' + (0.4 * a).toFixed(3) + ')'); t.addColorStop(1, 'rgba(' + rgb + ',0)');
  ctx.fillStyle = t;
  ctx.beginPath(); ctx.moveTo(hl, -hw * 0.7); ctx.quadraticCurveTo(-hl, -hw * 1.1, -hl - L, 0); ctx.quadraticCurveTo(-hl, hw * 1.1, hl, hw * 0.7); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(hl * 0.85, 0); ctx.scale(0.45, 1);
  const R = hw * 1.35, g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')'); g.addColorStop(0.5, 'rgba(' + rgb + ',' + (0.55 * a).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 2 * Math.PI); ctx.fill();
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
  const w = (30 + 14 * heat) * Math.min(1, 0.45 + heat);   // it grows out of the glow
  const T = w + (70 + 300 * heat) * (0.9 + 0.2 * Math.random());
  const strength = Math.min(1, 1.35 * heat);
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
