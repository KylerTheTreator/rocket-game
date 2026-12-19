// The finale of the cave minigame: a wide shot outside the cave. He bursts out with the creature
// on his heels, dives into the rover, the creature pounces on it, the rover unfolds into a
// cargo-loader suit (throwing the creature off), and then they fight: a jab, a hit that hurts
// the suit, a grab, a lift and a slam, and a last big swing that sends the creature flying.
//
// Everything is a function of the time T since the finale began (no stored state), so it plays the
// same every time and a test can look at any moment. finaleAt(g, T) gives where everything is;
// drawFinale draws it.
import { blit, blitRot } from '../kit/pixel.js';
import { lcg } from '../../lib/math.js';
import { clawAt, MORPH_FRAMES } from './mech.js';
import { ROVER_X } from './world.js';

const MX = ROVER_X;                         // where the rover waits and the loader stands
const START_X = -4;                         // where he comes out of the cave
const SPRINT = 48;                          // px/s: he runs flat out for the rover
const HEAD = 26;                            // px from the creature's feet to its snout, when it lunges
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const frac = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

// The times of the scenes, in seconds from the start of the finale.
export const T = {
  runEnd: 1.6, boardEnd: 2.3, pounceEnd: 2.8, maulEnd: 3.9,
  morph0: 3.5, morph1: 6.1,                                  // the rover unfolds
  throwOff: 3.9, thrownLand: 4.55, skidEnd: 4.9, stalk: 5.5, // it is flung clear
  leap1: 6.6, jab: 6.7, jabHit: 7.1, flung1: 7.75, up1: 8.25, // round 1: a jab (the blow lands as the arm is out, see jab below)
  swipe: 8.9, hurtEnd: 9.5, back2: 9.8,        // round 2: it gets a hit in
  leap3: 9.8, reachHit: 10.25, clamped: 10.55, liftStart: 11.1, liftEnd: 11.95, slamStart: 11.95, slamHit: 12.4, // round 3: a grab and a slam
  hookStart: 13.0, hookHit: 13.71, thrownEnd: 14.4,          // the last swing
  victory: 14.4, fade: 15.3, end: 16.0,
};

// ---------- the loader: which baked frame, and where ----------

const SCHEDULE = [               // from time, move, until, frames spread over the time (or looped)
  [T.morph1, 'guard', T.jab, 'loop'], [T.jab, 'jab', T.jab + 0.8], [T.jab + 0.8, 'guard', T.swipe - 0.05, 'loop'],
  [T.swipe - 0.05, 'hurt', T.hurtEnd], [T.hurtEnd, 'guard', 9.75, 'loop'],
  [9.75, 'reach', T.reachHit + 0.02], [T.reachHit + 0.02, 'clamp', T.clamped], [T.clamped, 'clamp', T.liftStart, 'hold'],
  [T.liftStart, 'lift', T.liftEnd - 0.2], [T.liftEnd - 0.2, 'lift', T.slamStart, 'hold'],
  [T.slamStart, 'slam', T.slamHit + 0.15], [T.slamHit + 0.15, 'recover', T.hookStart],
  [T.hookStart, 'hook', T.hookStart + 1], [T.hookStart + 1, 'guard', T.victory, 'loop'],
  [T.victory, 'victory', T.end + 1],
];

function loaderAt(g, t) {
  const m = g.art.mech;
  if (t < T.boardEnd) return { spr: m.rover.empty, x: MX, pose: null };
  if (t < T.morph0) return { spr: Math.floor(g.clock * 14) % 2 ? m.rover.drive1 : m.rover.drive0, x: MX, pose: null };
  if (t < T.morph1) {
    const i = Math.round(frac(t, T.morph0, T.morph1 - 0.15) * (MORPH_FRAMES - 1));
    return { spr: m.morph[i].spr, pose: m.morph[i].pose, x: MX };
  }
  for (const [t0, name, t1, mode] of SCHEDULE) {
    if (t < t0 || t >= t1) continue;
    const fr = m.moves[name], u = (t - t0) / (t1 - t0);
    let i = mode === 'loop' ? Math.floor((t - t0) / 0.35) % fr.length : mode === 'hold' ? fr.length - 1 : Math.min(fr.length - 1, Math.floor(u * fr.length));
    return { spr: fr[i].spr, pose: fr[i].pose, x: MX + (name === 'hurt' ? -4 * Math.sin(u * Math.PI) : 0), name, i };
  }
  const fr = m.moves.victory;
  return { spr: fr.at(-1).spr, pose: fr.at(-1).pose, x: MX };
}

// Where the loader's claw is in the world (x along the ground, and height above it).
function clawWorld(L) { const [cx, cy] = clawAt(L.pose); return [L.x + cx, -cy]; }

// ---------- the creature ----------

const arc = (t, t0, t1, x0, x1, peak, l0 = 0, l1 = 0) => { const u = frac(t, t0, t1); return { x: lerp(x0, x1, u), lift: lerp(l0, l1, u) + peak * 4 * u * (1 - u) }; };

function beastAt(g, t, L) {
  const B = { x: 0, lift: 0, rot: 0, frame: 'run0', show: true, pivot: 22 };
  const run = Math.floor(g.clock * 10) % 2 ? 'run1' : 'run0', slow = Math.floor(g.clock * 3) % 2 ? 'run1' : 'run0';
  if (t < T.runEnd) { B.x = astronautX(t) + 34; B.frame = run; return B; }
  if (t < T.pounceEnd - 0.5) { B.x = MX + 42; B.frame = t > 1.9 ? 'rear' : run; return B; }
  if (t < T.pounceEnd) { Object.assign(B, arc(t, T.pounceEnd - 0.5, T.pounceEnd, MX + 42, MX + 6, 22, 0, 12)); B.frame = 'lunge'; return B; }
  if (t < T.throwOff) {                                                                     // clawing at the rover
    B.x = MX + 6 + Math.sin(g.clock * 30) * 0.8; B.lift = 12 + Math.abs(Math.sin(g.clock * 12)) * 1.5; B.frame = Math.floor(g.clock * 8) % 2 ? 'lunge' : 'hit'; return B;
  }
  if (t < T.thrownLand) { Object.assign(B, arc(t, T.throwOff, T.thrownLand, MX + 6, MX + 52, 30, 12, 0)); B.rot = -frac(t, T.throwOff, T.thrownLand) * Math.PI * 2; B.frame = 'lunge'; return B; }
  if (t < T.skidEnd) { B.x = lerp(MX + 52, MX + 60, ease(frac(t, T.thrownLand, T.skidEnd))); B.frame = 'hit'; return B; }
  if (t < T.stalk) { B.x = MX + 60; B.frame = 'rear'; return B; }
  if (t < T.leap1) { B.x = lerp(MX + 60, MX + 74, ease(frac(t, T.stalk, T.leap1))); B.frame = slow; return B; }
  if (t < T.jabHit) {
    const hit = jabContact(g);
    Object.assign(B, arc(t, T.leap1, T.jabHit, MX + 74, hit.x, 18, 0, hit.lift)); B.frame = 'lunge'; return B;
  }
  if (t < T.flung1) {
    const hit = jabContact(g);
    Object.assign(B, arc(t, T.jabHit, T.flung1, hit.x, MX + 98, 20, hit.lift, 0)); B.rot = frac(t, T.jabHit, T.flung1) * 2.4; B.frame = 'hit'; return B;
  }
  if (t < T.up1) { B.x = lerp(MX + 98, MX + 104, ease(frac(t, T.flung1, T.up1))); B.frame = 'hit'; return B; }
  if (t < T.swipe) { B.x = lerp(MX + 104, MX + 62, ease(frac(t, T.up1, T.swipe))); B.frame = run; return B; }
  if (t < T.swipe + 0.12) { const u = frac(t, T.swipe, T.swipe + 0.12); B.x = lerp(MX + 62, MX + 46, u); B.lift = 6 * Math.sin(u * Math.PI); B.frame = 'lunge'; return B; }
  if (t < T.swipe + 0.5) { B.x = MX + 46; B.frame = 'lunge'; return B; }
  if (t < T.back2) { B.x = lerp(MX + 46, MX + 70, ease(frac(t, T.swipe + 0.5, T.back2))); B.frame = 'rear'; return B; }
  if (t < T.reachHit) {
    const c = clawWorld(reachFrame(g));
    Object.assign(B, arc(t, T.leap3, T.reachHit, MX + 70, c[0] + HEAD - 2, 20, 0, c[1] - 14)); B.frame = 'lunge'; return B;
  }
  if (t < T.slamHit) {                                                                       // held in the claw
    const c = clawWorld(L), th = t < T.liftStart ? Math.sin(g.clock * 34) * 1.4 : Math.sin(g.clock * 22) * 0.8;
    B.x = c[0] + HEAD - 6 + th; B.lift = Math.max(0, c[1] - 16 + (t < T.liftStart ? Math.sin(g.clock * 40) * 1.2 : 0)); B.rot = 0.5 + Math.sin(g.clock * 20) * 0.25; B.frame = Math.floor(g.clock * 9) % 2 ? 'lunge' : 'hit'; B.pivot = 30;
    return B;
  }
  if (t < T.hookStart) {                                                                     // slammed, then it staggers up
    const c = slamPoint(g), u = frac(t, T.slamHit, T.hookStart);
    B.x = lerp(c, MX + 66, ease(u)); B.rot = lerp(0.25, 0, u); B.frame = u < 0.55 ? 'hit' : 'rear'; return B;
  }
  if (t < T.hookHit) {
    const hit = hookContact(g), u = frac(t, T.hookStart, T.hookHit);
    B.x = lerp(MX + 66, hit.x, ease(u)); B.lift = hit.lift * u * u; B.frame = u > 0.6 ? 'lunge' : 'rear'; return B;
  }
  if (t < T.thrownEnd) {
    const hit = hookContact(g);
    Object.assign(B, arc(t, T.hookHit, T.thrownEnd, hit.x, MX + 104, 26, hit.lift, 0)); B.rot = -frac(t, T.hookHit, T.thrownEnd) * 5.4; B.frame = 'hit'; return B;
  }
  B.x = MX + 104; B.frame = 'dead'; B.pivot = 0; return B;
}

// The loader's claw at the moment of each blow (cached on g: the frames never change).
function frameAt(g, name, i) { const f = g.art.mech.moves[name][i]; return { pose: f.pose, x: MX }; }
const reachFrame = g => frameAt(g, 'reach', 3);
function jabContact(g) { const c = clawWorld(frameAt(g, 'jab', 3)); return { x: c[0] + HEAD - 4, lift: Math.max(0, c[1] - 14) }; }
function hookContact(g) { const c = clawWorld(frameAt(g, 'hook', 5)); return { x: c[0] + HEAD - 4, lift: Math.max(0, c[1] - 12) }; }
function slamPoint(g) { const c = clawWorld(frameAt(g, 'slam', 3)); return c[0] + HEAD - 6; }

// ---------- him ----------

const astronautX = t => START_X - SPRINT * Math.min(t, T.runEnd);

function astronautAt(t) {
  const x0 = START_X - SPRINT * T.runEnd;                           // where he ends up beside the rover
  if (t < T.runEnd) return { x: astronautX(t), h: 0, pose: 'run', show: true };
  const k = frac(t, T.runEnd, T.boardEnd);
  const x = Math.max(MX + 2, x0 - (x0 - (MX + 2)) * ease(k));
  return { x, h: 18 * k + 14 * Math.sin(Math.PI * k) * (1 - k * 0.4), pose: 'hop', show: t < T.boardEnd };
}

// ---------- effects: a list of events, each drawn from its start time ----------

const rnd = lcg(909);
function makeEvents() {
  const ev = [];
  const burst = (t, x, y, n, kind, speed = 40, up = 25) => { for (let i = 0; i < n; i++) ev.push({ t, x, y, kind, vx: (rnd() - 0.5) * 2 * speed, vy: -up * (0.3 + rnd()), life: kind === 'steam' ? 1.1 : 0.9 + rnd() * 0.5 }); };
  // sparks and smoke as it unfolds
  for (const t of [3.95, 4.3, 4.65, 5.0, 5.35, 5.7]) burst(t, MX - 2, -20, 6, 'spark', 36, 45);
  for (const [t, x] of [[4.2, MX - 8], [4.75, MX - 10], [5.3, MX - 8], [5.9, MX - 9]]) burst(t, x, -38, 5, 'steam', 8, 18);
  burst(T.morph1, MX - 9, -40, 8, 'steam', 14, 24); burst(T.morph1, MX + 4, -34, 10, 'spark', 40, 40);
  burst(T.pounceEnd, MX + 4, -14, 12, 'spark', 40, 40);
  return ev;
}
const EVENTS = makeEvents(), SPARKS = EVENTS.filter(e => e.kind === 'spark');

// Blows: time, world point (filled in at draw time from the frames), colour, size
const SHAKES = [[T.pounceEnd, 3], [4.0, 1.2], [4.6, 2], [5.2, 1], [T.morph1, 3.5], [T.jabHit, 3], [T.swipe + 0.12, 3], [T.clamped, 1.5], [T.slamHit, 4.5], [T.hookHit, 4], [T.thrownEnd, 3]];
export const shakeAt = t => {
  let s = 0;
  for (const [t0, a] of SHAKES) if (t >= t0 && t < t0 + 0.5) s += a * Math.exp(-(t - t0) * 9) * (Math.floor((t - t0) * 50) % 2 ? 1 : -1);
  return Math.round(s);
};

// ---------- the state, and drawing ----------

export function finaleAt(g, t) {
  const L = loaderAt(g, t), B = beastAt(g, t, L), A = astronautAt(t);
  return { t, L, B, A, shake: shakeAt(t) };
}

// Acid: a spray where the creature is hit, pools that stay.
function acidAt(g) {
  const out = [];
  const hit = (t0, x, y, n, power) => { const r = lcg(Math.round(t0 * 100)); for (let i = 0; i < n; i++) out.push({ t: t0, x, y, vx: (r() - 0.3) * power, vy: -power * (0.3 + r() * 0.9), life: 9 }); };
  const j = jabContact(g), h = hookContact(g), c = clawWorld(frameAt(g, 'reach', 3));
  hit(T.jabHit, j.x - HEAD + 6, -j.lift - 14, 12, 40);
  hit(T.swipe + 0.12, MX + 12, -22, 4, 22);
  hit(T.reachHit + 0.3, c[0] + 8, -c[1] + 4, 6, 18);
  hit(T.liftStart + 0.2, c[0] + 8, -c[1] + 4, 6, 16); hit(T.liftStart + 0.45, c[0] + 8, -c[1] + 4, 6, 16);
  hit(T.slamHit, slamPoint(g) - 8, -6, 22, 50);
  hit(T.hookHit, h.x - HEAD + 6, -h.lift - 14, 16, 45);
  hit(T.thrownEnd, MX + 104, -6, 12, 34);
  return out;
}

const PUDDLES = [[T.slamHit, 0, 20], [T.thrownEnd, 104, 26], [T.jabHit + 0.6, 98, 8]];   // when, x from the loader, width

function drawParticles(ctx, sx, floorY, g, t, list, colors, gravity) {
  for (const p of list) {
    const d = t - p.t; if (d < 0 || d > p.life) continue;
    const x = p.x + p.vx * d, y = p.y + p.vy * d + 0.5 * gravity * d * d;
    if (y > 0) continue;
    ctx.globalAlpha = Math.max(0, 1 - d / p.life);
    ctx.fillStyle = colors[(Math.floor(p.vx * 7) & 1)];
    ctx.fillRect(Math.round(sx(x)), Math.round(floorY + y), 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawSteam(ctx, sx, floorY, t) {
  for (const p of EVENTS) {
    if (p.kind !== 'steam') continue;
    const d = t - p.t; if (d < 0 || d > p.life) continue;
    ctx.globalAlpha = 0.55 * (1 - d / p.life); ctx.fillStyle = '#e6eaf2';
    const s = 2 + Math.round(d * 5);
    ctx.fillRect(Math.round(sx(p.x + p.vx * d * 0.5)) - (s >> 1), Math.round(floorY + p.y + p.vy * d) - (s >> 1), s, s);
  }
  ctx.globalAlpha = 1;
}

export function drawFinale(g, ctx, sx, floorY) {
  const f = g.fin, t = f.t, a = g.art;
  // acid pools on the ground
  ctx.fillStyle = '#76b82a';
  for (const [t0, x, w] of PUDDLES) {
    if (t < t0) continue;
    const ww = Math.round(w * ease(frac(t, t0, t0 + 0.7)));
    ctx.fillRect(Math.round(sx(MX + x - ww / 2)), floorY - 1, ww, 1); ctx.fillRect(Math.round(sx(MX + x - ww / 2)) + 2, floorY, Math.max(0, ww - 4), 1);
  }
  const bx = Math.round(sx(f.L.x));
  blit(ctx, f.L.spr, bx, floorY);
  if (f.B.show) {
    const spr = a.beast[f.B.frame];
    if (f.B.rot) blitRot(ctx, spr, sx(f.B.x), floorY - f.B.lift, f.B.rot, true, f.B.pivot); else blit(ctx, spr, sx(f.B.x), floorY - f.B.lift, true);
  }
  if (f.A.show) blit(ctx, a.astro[f.A.pose === 'run' ? (Math.floor(g.clock * 12) % 2 ? 'walk1' : 'walk0') : 'hop'], sx(f.A.x), floorY - f.A.h, true);
  drawSteam(ctx, sx, floorY, t);
  drawParticles(ctx, sx, floorY, g, t, SPARKS, ['#fff2a8', '#ffb347'], 90);
  drawParticles(ctx, sx, floorY, g, t, g.acid, ['#b6ff3c', '#6fb21a'], 110);
  // flashes where a blow lands
  for (const [t0, x, y] of g.flashes) if (t >= t0 && t < t0 + 0.22) {
    const r = 3 + Math.round((t - t0) * 40), px = Math.round(sx(x)), py = Math.round(floorY + y);
    ctx.fillStyle = '#fff6c8'; ctx.fillRect(px - 1, py - r, 2, 2 * r); ctx.fillRect(px - r, py - 1, 2 * r, 2);
    ctx.fillStyle = '#ffb347'; for (const [dx, dy] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) ctx.fillRect(px + dx * (r >> 1), py + dy * (r >> 1), 1, 1);
  }
}

// The per-game things the finale draws from, made once when the finale begins.
export function startFinale(g) {
  g.acid = acidAt(g);
  const j = jabContact(g), h = hookContact(g), c = clawWorld(frameAt(g, 'reach', 3));
  g.flashes = [[T.pounceEnd, MX + 6, -14], [T.jabHit, j.x - HEAD + 6, -j.lift - 14], [T.swipe + 0.12, MX + 12, -22], [T.slamHit, slamPoint(g) - 8, -8], [T.hookHit, h.x - HEAD + 6, -h.lift - 14], [T.morph1, MX + 2, -34]];
  g.fin = finaleAt(g, 0);
}
