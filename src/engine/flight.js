// A flight: everything about one attempt at a level, and how it moves on each frame.
//
// The engine knows about craft, bodies, fuel, air, heat and ground, and nothing about any
// particular mission. A level (see levels/README.md) supplies the world, the vehicle, where
// the flight starts, and hooks for its own rules, goals, cutscenes and extra drawing.
import { DRAG, rk4, groundContact, airAt, dynamicTime } from './physics.js';
import { predict } from './predict.js';
import { railsOrbit, coast } from './rails.js';
import { createCamera, updateCamera } from './camera.js';
import { clamp01, wrapAngle } from '../lib/math.js';

export const WARPS = [1, 2, 5, 10, 25, 50, 100];
const STEPS_PER_SECOND = 120;   // physics substeps per simulated second
const TURN_RATE = 2.6;          // rad/s
const MAX_WARP_IN_AIR = 3;      // 10x: flying through air is over in a blink any faster
// Levels with their own warp ladder (level.warps) also get a step size and a top warp that follow
// how fast things change where the ship is (see dynamicTime): near a planet the step is never
// coarser than the usual 1/120 s, far from everything it grows.
const STEP_PER_DYNAMIC = 0.0007;   // time step as a fraction of the dynamical time
const WARP_PER_DYNAMIC = 5;        // the fastest warp, as a multiple of the dynamical time
const RAILS_WARP_PER_ORBIT = 8;   // on rails (rails.js), the fastest warp as a multiple of the orbit's period in seconds:
                                   // a frame then covers about an eighth of an orbit
const WARP_PER_APPROACH = 1.8;     // and no faster than this times (distance to a body's ground / speed towards it):
                                   // a frame then covers under 3% of the way, so a flyby can be watched
const DEBRIS_BREAK_SPEED = 8;   // m/s: dropped parts hitting the ground faster are destroyed
const MAX_DEBRIS = 8;
// Heating goes with density * v^3, above a speed set by the air (atmosphere().heat in physics.js).
// It builds up, and too much destroys the craft: the ship, other craft and dropped parts alike.
const HEAT_Q0 = 35000;          // heating below this does no harm
const HEAT_COOL = 0.3;          // cooling per second
const HEAT_FILL_MAX = 0.8;      // of the bar per second: it never fills faster, so there is time (over a second) to see it and act
const CLIMB_SPARED = 8;         // m/s: climbing this fast or faster, a craft does not heat or glow

export function createFlight(level) {
  const f = {
    level,
    system: level.world(),
    vehicle: level.vehicle,
    rules: level.rules,
    t: 0,                         // simulated seconds
    frameNo: 0,
    warps: level.warps ?? WARPS,  // the warp ladder
    warp: 0,                      // index into the ladder
    ship: { x: 0, y: 0, vx: 0, vy: 0, ang: Math.PI / 2, cfg: 0, chute: 0, heatH: 0, landed: null, dead: null,
            stand: 0, standAt: 0 },   // stand: the ship stands on a part it dropped, this many metres tall, at this angle on the body
    fuel: level.vehicle.tanks.map(() => 1),
    craft: [],                    // other craft coasting along (the waiting command module)
    debris: [],                   // dropped stages and anything left behind
    particles: [],
    pred: null,                   // the ship's predicted path (predict.js)
    heat: 0, wind: 0,             // how strongly to draw the reentry glow and the wind, 0..1
    air: { vx: 0, vy: 0, bx: 0, by: 0 },   // the craft's velocity through the air, and the air's own (its body's) velocity:
                                  // the flames, wind, chute and embers all follow these, not the craft's velocity in space
    burning: false, hasThrusted: false, done: false,
    flashText: '', flashUntil: 0,
    m: {},                        // the level's own state
  };
  f.cam = createCamera(f.system.primary.id);
  level.start(f);
  return f;
}

export const shipConfig = f => f.vehicle.configs[f.ship.cfg];
export const shipHalf = f => shipConfig(f).len / 2;
// Drag strength of the ship as it is now: every craft's is the same, until a parachute opens.
export function shipDrag(f) {
  const c = shipConfig(f);
  return c.chute && f.ship.chute === 1 ? c.chute.drag : DRAG;
}

export function setWarp(f, i) { f.warp = Math.max(0, Math.min(f.warps.length - 1, i)); }
export function flash(f, text) { f.flashText = text; f.flashUntil = performance.now() + 3500; }

export function die(f, reason, boom) {
  const ship = f.ship;
  if (ship.dead || f.rules.indestructible) return;
  ship.dead = reason; setWarp(f, 0);
  if (boom) burst(f, ship, 90);
}
// A burst of n burning fragments where o is.
function burst(f, o, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 2 * Math.PI, sp = 5 + 45 * Math.random(), life = 0.6 + 1.2 * Math.random();
    f.particles.push({ x: o.x, y: o.y, vx: o.vx * 0.3 + Math.cos(a) * sp, vy: o.vy * 0.3 + Math.sin(a) * sp,
                       life, max: life, size: 3 + 7 * Math.random() });
  }
}

// Leave a part of the craft behind: `kind` names its drawing, len is its length, (cx, cy) its
// centre. It drifts gently back from the craft, or stays put if dropped on the ground.
export function addDebris(f, kind, len, cx, cy, landedOn) {
  const ship = f.ship, ax = Math.cos(ship.ang), ay = Math.sin(ship.ang);
  const d = { kind, half: len / 2, x: cx, y: cy, vx: ship.vx - ax * 1.5, vy: ship.vy - ay * 1.5, ang: ship.ang,
              heatH: ship.heatH, fixed: null };
  if (landedOn) fixDebris(f, d, landedOn);
  f.debris.push(d);
  if (f.debris.length > MAX_DEBRIS) f.debris.shift();
}
// Pin a piece of debris to a body, so it rides along with it.
export function fixDebris(f, d, bodyId) {
  const b = f.system.at(f.t).body(bodyId);
  d.fixed = { body: bodyId, rx: d.x - b.x, ry: d.y - b.y };
}

// Drop the bottom `partLen` metres of the ship, a part drawn as `kind`; the rest, configuration
// `next`, carries on from where it is. On the ground the part stays put and the rest stands on it.
export function dropBottom(f, kind, partLen, next) {
  const ship = f.ship, ax = Math.cos(ship.ang), ay = Math.sin(ship.ang), half = shipHalf(f);
  const off = partLen / 2 - half;
  addDebris(f, kind, partLen, ship.x + ax * off, ship.y + ay * off, ship.landed);
  const shift = partLen - half + f.vehicle.configs[next].len / 2;
  ship.x += ax * shift; ship.y += ay * shift;
  ship.cfg = next;
  if (ship.landed) {
    const b = f.system.at(f.t).body(ship.landed);
    ship.stand += partLen; ship.standAt = Math.atan2(ship.y - b.y, ship.x - b.x);
  }
}
// The part it stands on no longer holds the ship up once it has lifted off or moved to the side.
const STAND_CLEAR = 3;          // m
function leaveStand(sys, ship, half) {
  const b = sys.near(ship.x, ship.y), dx = ship.x - b.x, dy = ship.y - b.y;
  const up = Math.hypot(dx, dy) - b.radius - half - ship.stand, side = wrapAngle(Math.atan2(dy, dx) - ship.standAt) * b.radius;
  if (up > STAND_CLEAR || Math.abs(side) > STAND_CLEAR) ship.stand = 0;
}

export const findCraft = (f, id) => f.craft.find(c => c.id === id);
export function removeCraft(f, c) { f.craft = f.craft.filter(o => o !== c); }

// Open the parachute, if the craft has one and there is air.
export function openChute(f) {
  const ship = f.ship, c = shipConfig(f);
  if (ship.dead || f.done || !c.chute || ship.chute !== 0) return;
  if (airAt(f.system.at(f.t), ship.x, ship.y, shipHalf(f)).rho <= 0) { flash(f, 'No air here for a parachute.'); return; }
  ship.chute = 1;
}

// Move the flight on by dt real seconds (times the warp), with the player's input
// { left, right, thrust }.
export function update(f, input, dt) {
  const { ship, level, system: sys } = f;
  sys.at(f.t);
  const locked = !!level.locked?.(f);   // cutscenes play out untouched
  const turn = ship.dead || locked ? 0 : (input.left ? 1 : 0) - (input.right ? 1 : 0);
  ship.ang += turn * TURN_RATE * dt;
  let half = shipHalf(f);
  const tank = shipConfig(f).tank;
  f.burning = !ship.dead && !f.done && !locked && input.thrust && tank >= 0 && f.fuel[tank] > 0;
  if (f.burning) { f.hasThrusted = true; if (f.warp) setWarp(f, 0); }
  if (f.warp > MAX_WARP_IN_AIR && !ship.landed && !ship.dead && inAir(sys, ship, half)) setWarp(f, MAX_WARP_IN_AIR);
  let hMax = 1 / STEPS_PER_SECOND, rails = null;
  if (level.warps && !ship.dead) {
    const tDyn = dynamicTime(sys, ship.x, ship.y);
    let top = WARP_PER_DYNAMIC * tDyn;
    for (const b of sys.bodies) {
      const dx = ship.x - b.x, dy = ship.y - b.y, d = Math.hypot(dx, dy);
      const closing = -((ship.vx - b.vx) * dx + (ship.vy - b.vy) * dy) / d;
      if (closing > 0) top = Math.min(top, WARP_PER_APPROACH * Math.max(d - b.radius, 0) / closing);
    }
    // Faster than that, everything can coast on rails, if everything is on a safe orbit.
    rails = !f.burning ? railsPlan(f, half) : null;
    while (f.warp > 0 && f.warps[f.warp] > Math.max(top, rails ? RAILS_WARP_PER_ORBIT * rails.period : 0)) f.warp--;
    if (f.warps[f.warp] <= top) rails = null;
    hMax = Math.max(hMax, STEP_PER_DYNAMIC * tDyn);
  }

  const total = dt * f.warps[f.warp];
  if (rails) {
    for (const p of rails.list) { const o = p.o, b = p.b; Object.assign(p, { x: o.x - b.x, y: o.y - b.y, vx: o.vx - b.vx, vy: o.vy - b.vy }); }
    f.t += total;
    sys.at(f.t);
    for (const p of rails.list) {
      if (p.ride) p.vx = p.vy = 0; else coast(p, p.b.mu, total);
      Object.assign(p.o, { x: p.b.x + p.x, y: p.b.y + p.y, vx: p.b.vx + p.vx, vy: p.b.vy + p.vy });
    }
  }
  const n = rails ? 0 : Math.max(1, Math.ceil(total / hMax));
  const h = total / n;
  for (let i = 0; i < n; i++) {
    if (!ship.dead) {
      let tx = 0, ty = 0;
      if (f.burning) {
        const T = f.vehicle.tanks[tank];
        tx = T.thrust * Math.cos(ship.ang); ty = T.thrust * Math.sin(ship.ang);
        if (!f.rules.unlimitedFuel) f.fuel[tank] -= T.thrust * h / T.dv;
        if (f.fuel[tank] <= 0) { f.fuel[tank] = 0; f.burning = false; }
      }
      rk4(sys, ship, h, tx, ty, f.t, shipDrag(f), half);
    }
    for (const c of f.craft) rk4(sys, c, h, 0, 0, f.t, DRAG, c.half);
    for (const d of f.debris) if (!d.fixed) rk4(sys, d, h, 0, 0, f.t, DRAG, d.half);
    f.t += h;
    sys.at(f.t);

    if (!ship.dead) {
      const hit = groundContact(sys, ship, half + ship.stand, h);
      if (ship.stand) leaveStand(sys, ship, half);
      if (!hit) ship.landed = null;
      else if (!ship.landed && hit.speed > hit.body.safeLanding) {
        die(f, 'Hit the ' + hit.body.groundName + ' at ' + hit.speed.toFixed(1) + ' m/s', true);
      } else {
        const body = hit.body;
        if (!ship.landed) level.onTouchdown?.(f, body);
        ship.landed = body.id;
      }
    }
    for (let j = f.craft.length - 1; j >= 0; j--) {
      const c = f.craft[j];
      if (groundContact(sys, c, c.half, h)) level.onCraftLanded?.(f, c);
    }
    for (let j = f.debris.length - 1; j >= 0; j--) {
      const d = f.debris[j];
      if (d.fixed) continue;
      const hit = groundContact(sys, d, d.half, h);
      if (hit) { if (hit.speed > DEBRIS_BREAK_SPEED) f.debris.splice(j, 1); else fixDebris(f, d, hit.body.id); }
    }
  }
  for (const d of f.debris) if (d.fixed) { const b = sys.body(d.fixed.body); d.x = b.x + d.fixed.rx; d.y = b.y + d.fixed.ry; }

  if (!ship.dead) {
    if (ship.landed && !f.burning && !turn) {
      // Stand back up on the ground.
      const b = sys.body(ship.landed);
      const diff = wrapAngle(Math.atan2(ship.y - b.y, ship.x - b.x) - ship.ang);
      ship.ang += diff * Math.min(1, 5 * dt);
    }
    flyThroughAir(f, half, total);
    heatOthers(f, total);
    level.update?.(f, dt);
  } else {
    f.heat = 0; f.wind = 0;
    heatOthers(f, total);
    f.air.vx = ship.vx; f.air.vy = ship.vy; f.air.bx = 0; f.air.by = 0;
  }

  // Sparks shed from the plasma are left behind in the (still) air.
  if (f.heat > 0) {
    const spawn = f.heat * 110 * dt;
    const air = airAt(sys, ship.x, ship.y, shipHalf(f)).body?.atmosphere.heat, speed = Math.hypot(f.air.vx, f.air.vy);
    const carry = air?.sparkCarry ?? 0, scatter = air ? air.sparkScatter * speed + air.sparkSpread : 0;
    let count = Math.floor(spawn) + (Math.random() < spawn % 1 ? 1 : 0);
    while (count-- > 0 && f.particles.length < 400) {
      const life = 0.5 + 0.9 * Math.random(), sp = 2 * shipHalf(f) * 0.8;
      f.particles.push({ spark: true, x: ship.x + (Math.random() - 0.5) * sp, y: ship.y + (Math.random() - 0.5) * sp,
                         vx: f.air.bx + f.air.vx * carry + (Math.random() - 0.5) * scatter, vy: f.air.by + f.air.vy * carry + (Math.random() - 0.5) * scatter,
                         life, max: life, size: 2 + 3 * Math.random() });
    }
  }
  const ps = f.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.life -= dt;
    if (p.life <= 0) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
  }

  half = shipHalf(f);
  f.frameNo++;
  if (ship.dead || ship.landed) f.pred = null;
  else if (!f.pred || f.frameNo % 2 === 0) f.pred = predict(sys, ship, f.t, shipDrag(f), half);
  for (const c of f.craft) if (!c.pred || f.frameNo % 10 === 0) c.pred = predict(sys, c, f.t, DRAG, c.half);

  updateCamera(f, dt, half);
}

// Everything that moves (the ship, the other craft, loose debris), each with the body it can coast
// round on rails, and the orbital period that sets the top warp: the ship's, or if it is on the
// ground (it then rides along with its body), the quickest of the others'. Null if anything is
// not on a safe orbit.
function railsPlan(f, half) {
  const sys = f.system, ship = f.ship, list = [];
  let period = Infinity;
  if (ship.landed) list.push({ o: ship, b: sys.body(ship.landed), ride: true });
  else {
    const r = railsOrbit(sys, ship, half);
    if (!r) return null;
    list.push({ o: ship, b: r.body }); period = r.period;
  }
  for (const o of [...f.craft, ...f.debris]) {
    if (o.fixed) continue;
    const r = railsOrbit(sys, o, o.half);
    if (!r) return null;
    list.push({ o, b: r.body });
    if (ship.landed) period = Math.min(period, r.period);
  }
  return { list, period };
}

function inAir(sys, ship, half) {
  return sys.bodies.some(b => b.atmosphere && Math.hypot(ship.x - b.x, ship.y - b.y) - b.radius - half < b.atmosphere.height);
}

// The air on o (the ship, another craft or a dropped part) over this many seconds. Its heat,
// o.heatH, builds up or cools; 1 destroys it. Returns the air it is in, its velocity through that
// air (vx, vy, v), and how strongly to draw the fire, 0..1. Heating and fire come in together,
// with speed, so nothing burns without showing it, and slow or climbing craft never burn.
function heatUp(sys, o, half, heating, seconds) {
  const air = airAt(sys, o.x, o.y, half), b = air.body, rho = air.rho;
  const vx = o.vx - (b ? b.vx : 0), vy = o.vy - (b ? b.vy : 0), v = Math.hypot(vx, vy);
  let q = 0, fire = 0;
  if (b) {
    // Climbing fast (vr, m/s away from the body) into thinner air spares the craft: a lift-off is no reentry.
    const heat = b.atmosphere.heat, vr = (vx * (o.x - b.x) + vy * (o.y - b.y)) / air.r;
    const fast = clamp01((v - heat.v0) / (heat.v1 - heat.v0)) * clamp01(1 - vr / CLIMB_SPARED);
    q = rho * v * v * v * heat.scale * fast * heating.q;
    fire = Math.max(clamp01((q * heating.glow - HEAT_Q0) / 165000), fast * clamp01(rho / heat.rhoGlow));
  }
  const had = o.heatH || 0, gain = Math.max(0, q - HEAT_Q0) * heating.rate;
  o.heatH = clamp01(had + (gain / (1 + gain / HEAT_FILL_MAX) - HEAT_COOL * had) * seconds);
  return { b, rho, vx, vy, v, fire };
}

// The ship in the air: heat, the glow and the wind, and the parachute tearing off if opened too fast.
function flyThroughAir(f, half, total) {
  const ship = f.ship, cfg = shipConfig(f), air = heatUp(f.system, ship, half, cfg.heating, total), { b, v } = air;
  f.air.vx = air.vx; f.air.vy = air.vy; f.air.bx = b ? b.vx : 0; f.air.by = b ? b.vy : 0;
  f.heat = air.fire;
  f.wind = b ? 0.7 * clamp01(air.rho / b.atmosphere.heat.rhoWind) * clamp01((v - 12) / 45) * (1 - f.heat) : 0;
  if (ship.heatH >= 1) die(f, 'Burned up in the atmosphere', true);
  if (cfg.chute && ship.chute === 1 && v > cfg.chute.maxSpeed) { ship.chute = 2; flash(f, 'Too fast: the parachute ripped off.'); }
}

// The other craft and the dropped parts heat up too. A part that burns up is gone; a craft is
// gone as well, and the level says what that means for the mission.
function heatOthers(f, total) {
  const safe = f.rules.indestructible;
  const burn = (o, heating) => {
    const air = heatUp(f.system, o, o.half, heating, total);
    o.fire = air.fire; o.airVx = air.vx; o.airVy = air.vy;   // for drawing (render/effects.js)
    if (o.heatH < 1 || safe) return false;
    burst(f, o, 40);
    return true;
  };
  for (const c of [...f.craft]) if (burn(c, f.vehicle.configs[c.cfg].heating)) { removeCraft(f, c); f.level.onCraftBurned?.(f, c); }
  if (f.debris.some(d => !d.fixed)) f.debris = f.debris.filter(d => d.fixed || !burn(d, f.vehicle.debrisHeating));
}
