// "Cave": a nod to a famous space horror film. After landing, the astronaut drives a rover to a
// lava tube, walks in, and finds claw marks, a flag and a body, and then something black and
// glossy that runs out of the dark. The whole chase is inside the cave: tap to hop the rocks on
// the floor, and don't hop into the spikes hanging from the roof. If it catches you it slashes
// you down and the run starts again. Make it out and the rover turns into a loader (a parody of
// a certain cargo-lifter in the sequel), the astronaut deals with the creature, and limps home.
//
// One minigame with phases (see the contract in ../README.md). Positions are in art pixels along
// the line described in world.js; the picture is scaled up when drawn. There is no text: it all
// has to read from the pictures.
import { blit } from '../kit/pixel.js';
import { bakeArt, HEAD } from './art.js';
import { startFinale, finaleAt, drawFinale, T as FT } from './finale.js';
import { bakeWorld, makeCourse, ceilingHeight, LANDER_X, ROVER_X, START_X, CAVE_END } from './world.js';

export { HEAD };

// ---------- the numbers (art pixels and seconds) ----------
const WALK_SPEED = 26;          // px/s, walking
const PARK_SPEED = 38;          // px/s, walking from the rover to the cave mouth (a brisk one: it is a long way)
const RUN_SPEED = 37;           // px/s, running out
const BEAST_SPEED = 36.5;       // px/s: a touch slower, so only mistakes let it catch up
const BEAST_CATCH_UP = 43;      // px/s when it has fallen far behind, so it is never out of sight
const GAP_START = 44, GAP_FAR = 62, GAP_CAUGHT = 6;   // px between the two: at the start, "far", and "got you"
// A hop is as high as you hold: let go and the climb is cut short. Tapping quickly gives a low
// hop (about 8 px), holding all the way gives the highest (about 21 px).
const HOP_SPEED = 92, GRAVITY = 200, CUT = 6;       // px/s up; px/s² down; how much harder gravity pulls once you let go of the climb
const HOP_BUFFER = 0.1;         // s: a tap just before landing still hops on landing
const STUMBLE_TIME = 0.9;       // s of being slowed after hitting something
const LOOK_TIME = 1.3, CHARGE_TIME = 0.9, CAUGHT_TIME = 1.8;
const RUN_END = -10;            // the run is over when he is this far out of the cave mouth
const LADDER_X = LANDER_X + 19, LIMP_SPEED = 18;

const RUN_LENGTH = START_X - RUN_END;   // for the progress bar
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function create(env) {
  return {
    makeCanvas: env.makeCanvas,
    art: bakeArt(env.makeCanvas),
    ...bakeWorld(env.makeCanvas),
    course: makeCourse(),
    dark: null,                  // the screen-sized picture of the dark, made on first draw
    phase: 'park', t: 0, clock: 0,
    x: ROVER_X + 2, face: 1, hidden: true,   // the astronaut: where, which way (1 right, -1 left), and whether he is out of sight (in the rover)
    h: 0, vh: 0, buffer: 0,      // height above the floor, climbing speed, a tap waiting for landing
    stumble: 0, fall: 0,         // slowed after a hit; how far he has toppled (0 standing, 1 flat)
    rover: { x: ROVER_X - 150, moving: false },
    beastX: 0, beastShow: false, beastLift: 0,
    focus: 0, anchor: 0.45, snap: true,   // what the screen is centred on, and how far across it sits
    fade: 1, fadeTo: 0,
    deaths: 0, runs: 0, alpha: 1, climb: 0,
    done: false,
  };
}

function go(g, phase) { g.phase = phase; g.t = 0; g.snap = true; }

// ---------- the run ----------

function startRun(g) {
  go(g, 'run');
  g.x = START_X; g.face = -1; g.h = g.vh = g.buffer = g.stumble = g.fall = 0;
  g.beastX = START_X + GAP_START; g.beastShow = true; g.hidden = false;
  for (const o of g.course) o.hit = false;
  g.runs++;
}

// Hitting something slows him down. A spike on the head also knocks him back to the floor.
function hit(g, o) {
  o.hit = true; g.stumble = STUMBLE_TIME;
  if (o.kind === 'spike') g.vh = Math.min(g.vh, -30);
}

// The astronaut's own movement while running (p holds x, h, vh, buffer, stumble). Kept apart from
// the rest so a test bot can try a hop out in advance, on a copy.
export function stepRunner(p, dt, input) {
  if (input.pressed) p.buffer = HOP_BUFFER;
  p.buffer = Math.max(0, p.buffer - dt);
  p.stumble = Math.max(0, p.stumble - dt);
  if (p.h === 0 && p.buffer > 0 && p.stumble === 0) { p.vh = HOP_SPEED; p.buffer = 0; }
  if (p.h > 0 || p.vh !== 0) {
    p.vh -= GRAVITY * (p.vh > 0 && !input.held ? CUT : 1) * dt;
    p.h += p.vh * dt;
    if (p.h <= 0) { p.h = 0; p.vh = 0; }
  }
  // slowed right after a stumble, then speeding back up
  const slow = p.stumble > STUMBLE_TIME / 2 ? 0.2 : 0.2 + 0.8 * (1 - p.stumble / (STUMBLE_TIME / 2));
  p.x -= RUN_SPEED * (p.stumble > 0 ? slow : 1) * dt;
}

// Does the astronaut at p run into obstacle o? A rock needs a high enough hop; a spike catches his
// head if he is too high under it.
export function touches(p, o) {
  const dx = Math.abs(p.x - o.x);
  if (o.kind === 'rock') return dx < o.w / 2 + 0.5 && p.h < o.h - 1;
  return dx < o.w / 2 + 1 && p.h + HEAD > ceilingHeight(o.x) - o.len + 0.5;
}

function updateRun(g, dt, input) {
  stepRunner(g, dt, input);
  for (const o of g.course) if (!o.hit && touches(g, o)) hit(g, o);
  const gap = g.beastX - g.x;
  g.beastX -= (gap > GAP_FAR ? BEAST_CATCH_UP : BEAST_SPEED) * dt;
  if (g.beastX - g.x <= GAP_CAUGHT) { go(g, 'caught'); g.deaths++; g.beastX = g.x + GAP_CAUGHT; g.h = g.vh = 0; return; }
  if (g.x <= RUN_END) startExit(g);
}

// It leaps, slashes, and he topples forwards; then a fade, and he starts the run again.
function updateCaught(g, dt) {
  const t = g.t;
  g.beastX = g.x + GAP_CAUGHT - 10 * Math.min(1, t / 0.2);
  g.fall = clamp((t - 0.18) / 0.55, 0, 1);
  if (t > CAUGHT_TIME - 0.6) g.fadeTo = 1;
  if (t >= CAUGHT_TIME) { startRun(g); g.fade = 1; g.fadeTo = 0; }
}

// ---------- the cuts before the run ----------

// Cut 1: the rover pulls up outside the cave, he climbs out and walks to the mouth.
function updatePark(g, dt) {
  const t = g.t;
  g.face = 1;
  if (t < 3) { const e = 1 - Math.pow(1 - t / 3, 3); g.rover.x = ROVER_X - 150 * (1 - e); g.rover.moving = true; }
  else { g.rover.x = ROVER_X; g.rover.moving = false; }
  g.hidden = t < 3.2;
  if (t >= 3.2 && t < 4) { const k = (t - 3.2) / 0.8; g.x = ROVER_X + 2 + 12 * k; g.h = 10 * (1 - k) + 7 * Math.sin(Math.PI * k); }
  else if (t >= 4) { g.h = 0; g.x += PARK_SPEED * dt; }
  if (g.x >= 30) g.fadeTo = 1;
  if (g.fadeTo === 1 && g.fade >= 0.99) { go(g, 'walk'); g.x = START_X - 80; g.hidden = false; g.fadeTo = 0; }
}

// Cut 2: in the chamber. He walks up to the body and the creature comes out of the dark.
function updateChamber(g, dt) {
  if (g.phase === 'walk') {
    g.x += WALK_SPEED * dt;
    if (g.x >= START_X) { g.x = START_X; go(g, 'look'); }
  } else if (g.phase === 'look') {
    if (g.t >= LOOK_TIME) { go(g, 'charge'); g.beastShow = true; g.face = 1; g.beastX = CAVE_END - 4; }
  } else {
    if (g.t > 0.55) g.face = -1;                       // he turns and sees it
    const k = clamp(g.t / CHARGE_TIME, 0, 1), from = CAVE_END - 4;
    g.beastX = from + (START_X + GAP_START - from) * k * k;
    if (g.t >= CHARGE_TIME) startRun(g);
  }
}

// ---------- the finale ----------

// A cut to a wide shot outside the cave (see finale.js): everything there is worked out from the
// time since the cut, so this only has to keep the clock and make the cuts in and out.
function startExit(g) {
  go(g, 'exit');
  g.fade = 1; g.fadeTo = 0;                       // cut: black, then the wide shot fades in
  g.hidden = true; g.beastShow = false; g.h = g.vh = 0;
  startFinale(g);
}

function updateExit(g, dt) {
  g.fin = finaleAt(g, g.t);
  if (g.t >= FT.fade) g.fadeTo = 1;
  if (g.t >= FT.end) { go(g, 'limp'); g.x = LANDER_X + 100; g.face = -1; g.h = 0; g.hidden = false; g.fadeTo = 0; g.climb = 0; g.fin = null; }
}

// Cut to the lander: he limps up to it, climbs in, and the minigame is over.
function updateLimp(g, dt) {
  if (g.x > LADDER_X) { g.x = Math.max(LADDER_X, g.x - LIMP_SPEED * dt); return; }
  g.climb += dt;
  const c = g.climb;
  if (c < 1.1) { g.x = LADDER_X - 6 * (c / 1.1); g.h = 13 * (c / 1.1); }
  else if (c < 1.5) { const k = (c - 1.1) / 0.4; g.x = LADDER_X - 6 - 6 * k; g.h = 13 + 7 * k; g.alpha = 1 - k; }
  else g.alpha = 0;
  if (c > 2) g.fadeTo = 1;
  if (c > 2.7) g.done = true;
}

// ---------- the phases ----------

function update(g, dt, input) {
  g.clock += dt; g.t += dt;
  g.fade += clamp(g.fadeTo - g.fade, -2.2 * dt, 2.2 * dt);
  switch (g.phase) {
    case 'park': updatePark(g, dt); break;
    case 'walk': case 'look': case 'charge': updateChamber(g, dt); break;
    case 'run': updateRun(g, dt, input); break;
    case 'caught': updateCaught(g, dt); break;
    case 'exit': updateExit(g, dt); break;
    case 'limp': updateLimp(g, dt); break;
  }
  // Where the screen is centred, and how far across the astronaut is held.
  let want = 0.5;
  g.focus = g.x;
  if (g.phase === 'park') { g.focus = ROVER_X + 14; want = 0.45; }
  else if (g.phase === 'walk' || g.phase === 'look') want = 0.3;
  else if (g.phase === 'charge' || g.phase === 'run' || g.phase === 'caught') want = 0.52;
  else if (g.phase === 'exit') { g.focus = ROVER_X + 40; want = 0.5; }
  if (g.snap) { g.anchor = want; g.snap = false; } else g.anchor += (want - g.anchor) * Math.min(1, 1.6 * dt);
}

const result = g => g.done ? { won: true, deaths: g.deaths } : null;

// ---------- drawing ----------

// How many screen pixels each art pixel gets: about 3 on a phone, bigger on larger screens.
export const pixelScale = (W, H) => Math.max(2, Math.round(Math.min(W / 120, H / 170)));

function draw(g, ctx, W, H) {
  const P = Math.max(2, pixelScale(W, H) - (g.phase === 'exit' ? 1 : 0)), vw = Math.ceil(W / P), vh = Math.ceil(H / P);
  const floorY = Math.round(vh * 0.62), camX = Math.round(g.focus - vw * g.anchor);
  const sx = x => x - camX;
  const shake = g.phase === 'caught' && g.t > 0.14 && g.t < 0.45 ? (Math.floor(g.clock * 40) % 2 ? 1 : -1) : g.phase === 'exit' ? g.fin.shake : 0;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, W, H);
  ctx.scale(P, P);
  ctx.translate(shake, 0);
  blit(ctx, g.art.earth, vw * 0.8 - camX * 0.03, vh * 0.16);
  ctx.fillStyle = '#a8aeb9'; ctx.fillRect(0, floorY, vw, vh - floorY);
  blit(ctx, g.surface, sx(0), floorY);
  blit(ctx, g.tunnel, sx(0), floorY);
  blit(ctx, g.art.lander, sx(LANDER_X), floorY);
  for (const o of g.course) {
    const x = sx(o.x);
    if (x < -30 || x > vw + 30) continue;
    if (o.kind === 'spike') blit(ctx, g.art.spikes[o.len], x, floorY - ceilingHeight(o.x) + 1);
    else blit(ctx, g.art.rocks.find(r => r.h === o.h), x, floorY);
  }
  if (g.phase === 'exit') drawFinale(g, ctx, sx, floorY);
  else {
    drawVehicle(g, ctx, sx, floorY);
    drawCreature(g, ctx, sx, floorY);
    drawAstronaut(g, ctx, sx, floorY);
    drawEffects(g, ctx, sx, floorY);
  }
  drawDarkness(g, ctx, sx, floorY, vw, vh);
  ctx.restore();
  drawOverlay(g, ctx, W, H);
}

const astroPose = g => {
  switch (g.phase) {
    case 'park': return g.t < 4 ? 'hop' : Math.floor(g.clock * 5) % 2 ? 'walk1' : 'walk0';
    case 'walk': return Math.floor(g.clock * 5) % 2 ? 'walk1' : 'walk0';
    case 'look': return 'stand';
    case 'charge': return g.t > 0.1 ? 'up' : 'stand';
    case 'caught': return g.fall <= 0 ? 'stumble' : g.fall < 0.34 ? 'fall1' : g.fall < 0.67 ? 'fall2' : 'fall3';
    case 'limp': return g.x <= LADDER_X ? 'hop' : Math.floor(g.clock * 2.2) % 2 ? 'limp2' : 'limp';
    default:
      if (g.h > 0) return 'hop';
      if (g.stumble > 0) return 'stumble';
      return Math.floor(g.clock * 9) % 2 ? 'walk1' : 'walk0';
  }
};

function drawAstronaut(g, ctx, sx, floorY) {
  if (g.hidden) return;
  const x = g.phase === 'caught' ? g.x + g.face * 10 * g.fall : g.x;
  blit(ctx, g.art.astro[astroPose(g)], sx(x), floorY - g.h, g.face < 0, g.alpha);
}

// The rover outside the cave, and the loader it becomes.
function drawVehicle(g, ctx, sx, floorY) {
  const a = g.art;
  if (g.phase === 'park') {
    const spr = g.rover.moving ? (Math.floor(g.clock * 12) % 2 ? a.rover.drive1 : a.rover.drive0) : g.t < 3.2 ? a.rover.drive0 : a.rover.empty;
    blit(ctx, spr, sx(g.rover.x), floorY);
  }
}

function drawCreature(g, ctx, sx, floorY) {
  if (!g.beastShow || g.phase === 'park' || g.phase === 'walk' || g.phase === 'look' || g.phase === 'limp') return;
  const gap = g.beastX - g.x;
  const frame = gap < 16 || g.phase === 'caught' ? 'lunge' : Math.floor(g.clock * 9) % 2 ? 'run1' : 'run0';
  let lift = g.beastLift || 0;
  for (const o of g.course) {                  // it springs over what is in its way
    if (o.kind !== 'rock') continue;
    const d = Math.abs(g.beastX - o.x), r = o.w / 2 + 7;
    if (d < r) lift = Math.max(lift, (o.h + 4) * Math.cos(Math.PI / 2 * d / r));
  }
  blit(ctx, g.art.beast[frame], sx(g.beastX), floorY - lift, true);
}

// The claw slash when it catches him, the flash of the punch, and smoke from his damaged suit.
function drawEffects(g, ctx, sx, floorY) {
  if (g.phase === 'caught' && g.t > 0.14 && g.t < 0.5) blit(ctx, g.art.slash, sx(g.x) - g.face * 2, floorY - 15, g.face < 0, 1 - (g.t - 0.14) / 0.36);
  if (g.phase === 'limp' && g.x > LADDER_X) {                      // smoke from the backpack
    for (let i = 0; i < 4; i++) {
      const k = (g.clock * 0.9 + i / 4) % 1;
      ctx.globalAlpha = 0.7 * (1 - k); ctx.fillStyle = '#9aa1b0';
      ctx.fillRect(Math.round(sx(g.x) + 7 + Math.sin(g.clock * 3 + i * 2) * 1.5), Math.round(floorY - 18 - k * 16), 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

// The cave is dark: everything outside the pool of light round the astronaut is dimmed, in
// three steps, and a beam from his helmet lamp points the way he faces.
function drawDarkness(g, ctx, sx, floorY, vw, vh) {
  const inside = g.hidden ? 0 : clamp((g.x - 6) / 28, 0, 1) * (g.x < CAVE_END ? 1 : 0);
  if (inside <= 0) return;
  const lampX = sx(g.x) + g.face * 3, lampY = floorY - g.h - 22;
  if (!g.dark || g.dark.w !== vw || g.dark.h !== vh) {
    const cv = g.makeCanvas(vw, vh);
    g.dark = { cv, c: cv.getContext('2d'), w: vw, h: vh };
  }
  const d = g.dark.c;
  d.globalCompositeOperation = 'source-over'; d.globalAlpha = 1;
  d.clearRect(0, 0, vw, vh);
  d.fillStyle = 'rgba(2,3,10,0.93)'; d.fillRect(0, 0, vw, vh);
  d.globalCompositeOperation = 'destination-out';
  [0.4, 0.5, 0.8].forEach((a, i) => {
    const disc = g.art.discs[i];
    d.globalAlpha = a; d.drawImage(disc.cv, Math.round(lampX + g.face * 14 - disc.ax), Math.round(lampY + 8 - disc.ay));
  });
  d.globalAlpha = 1; d.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.globalAlpha = inside; ctx.drawImage(g.dark.cv, 0, 0); ctx.restore();
  blit(ctx, g.art.beam, lampX, lampY, g.face < 0, inside);
}

// The progress bar (the only thing on screen that isn't a picture of the story) and the fade.
function drawOverlay(g, ctx, W, H) {
  if (g.phase === 'run') {
    const bw = Math.min(W * 0.6, 260), bx = (W - bw) / 2, by = 64, k = clamp((START_X - g.x) / RUN_LENGTH, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(bx, by, bw, 8);
    ctx.fillStyle = '#8df0a8'; ctx.fillRect(bx, by, bw * k, 8);
    ctx.fillStyle = '#fff'; ctx.fillRect(bx + bw * k - 2, by - 4, 4, 16);
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 7);
  }
  if (g.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${clamp(g.fade, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
}

export const alienCave = {
  id: 'alien-cave',
  title: 'Cave',
  blurb: 'Something lives in the lava tube. Drive out, find it, run. Tap to hop.',
  create, update, draw, result,
};
