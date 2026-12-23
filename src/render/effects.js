// What the air does to a craft, drawn round it: embers and explosion debris, the vapour cone of
// the wind, the reentry fireball, and the parachute.
import { shipConfig } from '../engine/flight.js';
import { ctx, SX, SY } from './view.js';
import { frontOf, STRIPS } from './silhouette.js';
import { clamp01 } from '../lib/math.js';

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

// What the air does to the ship, to other craft and to dropped parts, all drawn the same way, behind the craft.
export function drawAirEffects(f) { eachInAir(f, drawAirOn); }
// ... and the parts of the craft themselves that glow, drawn over them.
export function drawHotSkins(f) { eachInAir(f, drawHotSkin); }

function eachInAir(f, fn) {
  const ship = f.ship, cfgs = f.vehicle.configs, s = f.cam.s;
  const craft = (o, cfg, vx, vy, wind, temp, fire) => fn(o, s, f.vehicle.parts, 'c' + cfg, cfgs[cfg].len / 2, cfgs[cfg].halfWidth, () => f.vehicle.draw(cfg, false), vx, vy, wind, temp, fire);
  for (const c of f.craft) craft(c, c.cfg, c.airVx, c.airVy, c.wind, c.temp, c.fire);
  for (const d of f.debris) if (!d.fixed) fn(d, s, f.vehicle.parts, d.kind, d.half, Math.min(d.half, 3.5), () => f.level.debrisArt[d.kind](d.half), d.airVx, d.airVy, d.wind, d.temp, d.fire);
  if (!ship.dead) craft(ship, ship.cfg, f.air.vx, f.air.vy, f.wind, f.temp, f.heat);
}
const TOO_SMALL = 6;   // px: a craft smaller than this on screen shows no glow of its skin

// Set up a frame at o whose +x axis points along its velocity through the air (vx, vy), in metres, and get the
// craft's real front in it (silhouette.js). On a planet that is moving (Mars round the Sun) the flames
// stream back from the way the craft moves through the air, not from the way it moves through space.
const vehicleIds = new Map();
function inAirFrame(o, s, parts, key, half, halfWidth, draw, vx, vy, fn) {
  if (!vehicleIds.has(parts)) vehicleIds.set(parts, vehicleIds.size);
  const dir = Math.atan2(vy, vx);
  const F = frontOf(vehicleIds.get(parts) + key, half, halfWidth, draw, Math.PI / 2 - o.ang + dir);
  ctx.save();
  ctx.translate(SX(o.x), SY(o.y)); ctx.rotate(-dir); ctx.scale(s, s);
  fn(F);
  ctx.restore();
}

// The wind, the glow and the fireball round o. They start from the craft's front as it is drawn.
function drawAirOn(o, s, parts, key, half, halfWidth, draw, vx, vy, wind, temp, fire) {
  if (!(wind > 0.02 || fire > 0.01 || temp > 700) || Math.hypot(vx, vy) <= 1) return;
  inAirFrame(o, s, parts, key, half, halfWidth, draw, vx, vy, F => {
    const hw = F.dy * STRIPS / 2, mid = F.y0 + hw;
    if (wind > 0.02) {   // just ahead of the leading end
      const u = Math.min(hw, half) / 12;
      ctx.save(); ctx.translate(F.lead + 9.6 * u - 17 * u, mid); ctx.scale(u, u);
      drawWind(wind);
      ctx.restore();
    }
    const k = clamp01((temp - 700) / 300) * (1 - 0.7 * fire), size = Math.sqrt(hw * half) / 5;
    if (k > 0) {
      const rgb = hotColor(temp), L = half * (1 + 1.4 * k) * (0.95 + 0.1 * Math.random());
      sheath(F, 1.5 * size, L, rgb, 0.22 * k); sheath(F, 0.9 * size, L * 0.7, rgb, 0.3 * k); sheath(F, 0.4 * size, L * 0.45, rgb, 0.45 * k);
    }
    if (fire > 0.01) {
      const T = half * (2 + 10 * fire) * (0.9 + 0.2 * Math.random()), a = Math.min(1, 1.35 * fire), r = size * (0.6 + 0.6 * fire);
      sheath(F, 3.4 * r, T, '255,60,20', 0.45 * a); sheath(F, 2 * r, T * 0.72, '255,140,40', 0.6 * a); sheath(F, 0.9 * r, T * 0.42, '255,235,190', 0.85 * a);
    }
  });
}

// One layer of glowing air: it stands r metres off the craft's front, follows its shape, and streams
// back into a tail that ends T metres behind the craft.
const RIM = 40, rimX = new Float64Array(RIM + 1);
function sheath(F, r, T, rgb, alpha) {
  const lo = F.y0 - r, hi = F.y0 + F.dy * STRIPS + r, end = F.back - T;
  let top = -Infinity;
  for (let i = 0; i <= RIM; i++) {   // the front, pushed out by r all round
    const y = lo + (hi - lo) * i / RIM;
    let x = -Infinity;
    for (let n = 0; n < STRIPS; n++) {
      const d = y - (F.y0 + (n + 0.5) * F.dy), q = r * r * 1.001 - d * d;
      if (q > 0 && F.front[n] > -Infinity) x = Math.max(x, F.front[n] + Math.sqrt(q));
    }
    rimX[i] = x; top = Math.max(top, x);
  }
  const g = ctx.createLinearGradient(end, 0, top, 0);
  g.addColorStop(0, 'rgba(' + rgb + ',0)'); g.addColorStop(0.6, 'rgba(' + rgb + ',' + (0.5 * alpha).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',' + alpha.toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.beginPath();
  let first = -1, last = 0;
  for (let i = 0; i <= RIM; i++) {
    if (rimX[i] === -Infinity) continue;
    const y = lo + (hi - lo) * i / RIM;
    if (first < 0) { first = i; ctx.moveTo(rimX[i], y); } else ctx.lineTo(rimX[i], y);
    last = i;
  }
  if (first < 0) return;
  const y1 = lo + (hi - lo) * first / RIM, y2 = lo + (hi - lo) * last / RIM, mid = (y1 + y2) / 2;
  ctx.quadraticCurveTo((rimX[last] + end) / 2, mid + (y2 - mid) * 0.95, end, mid);
  ctx.quadraticCurveTo((rimX[first] + end) / 2, mid + (y1 - mid) * 0.95, rimX[first], y1);
  ctx.fill();
}

// The front edge of the craft itself, glowing: brightest where it faces the air.
function drawHotSkin(o, s, parts, key, half, halfWidth, draw, vx, vy, wind, temp) {
  const k = clamp01((temp - 700) / 300);
  if (!(k > 0) || half * 2 * s < TOO_SMALL || Math.hypot(vx, vy) <= 1) return;
  inAirFrame(o, s, parts, key, half, halfWidth, draw, vx, vy, F => {
    const rgb = hotColor(temp), size = Math.sqrt(half) / 3;
    ctx.lineCap = 'round';
    for (const [w, a] of [[1.6, 0.25], [0.8, 0.45]]) for (let n = 0; n < STRIPS - 1; n++) {
      const a0 = F.front[n], a1 = F.front[n + 1];
      if (a0 === -Infinity || a1 === -Infinity) continue;
      const face = F.dy / Math.hypot(F.dy, a1 - a0);   // 1 facing the air, towards 0 edge-on
      if (face < 0.25) continue;
      const y = F.y0 + (n + 0.5) * F.dy;
      ctx.strokeStyle = 'rgba(' + rgb + ',' + (a * k * face).toFixed(3) + ')'; ctx.lineWidth = w * size;
      ctx.beginPath(); ctx.moveTo(a0 - 0.2, y); ctx.lineTo(a1 - 0.2, y + F.dy); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  });
}

// The colour of something hot enough to glow, as 'r,g,b': dull red from about 700 K, orange, yellow, white.
const HOT = [[700, 190, 25, 8], [1100, 245, 80, 25], [1500, 255, 140, 45], [2100, 255, 205, 120], [3200, 255, 245, 225]];
function hotColor(T) {
  let i = 1;
  while (i < HOT.length - 1 && T > HOT[i][0]) i++;
  const a = HOT[i - 1], b = HOT[i], k = Math.max(0, Math.min(1, (T - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k)).join(',');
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

// An open parachute trails behind, opposite to the direction of travel.
export function drawChute(f) {
  const ship = f.ship, s = f.cam.s, w = 8 * (shipConfig(f).chute.size ?? 1);
  ctx.save(); ctx.translate(SX(ship.x), SY(ship.y)); ctx.rotate(Math.atan2(-f.air.vy, f.air.vx)); ctx.scale(s, s);
  ctx.strokeStyle = '#d7dbe3'; ctx.lineWidth = 0.25;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, -w); ctx.moveTo(0, 0); ctx.lineTo(-16, w); ctx.moveTo(0, 0); ctx.lineTo(-16 - w, 0); ctx.stroke();
  ctx.fillStyle = '#f08a3c';
  ctx.beginPath(); ctx.ellipse(-16, 0, w, w, 0, Math.PI / 2, 3 * Math.PI / 2); ctx.fill();
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath(); ctx.ellipse(-16, 0, w, 3.5 / 8 * w, 0, Math.PI / 2, 3 * Math.PI / 2); ctx.fill();
  ctx.restore();
}
