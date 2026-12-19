// "Cave": a nod to a famous space horror film. After the Moon walk the astronaut wanders off into
// a long lava tube, finds claw marks, a flag and a body, and something black and glossy that
// runs out of the dark. Then it is a run back out through the tunnel and across the Moon to the
// lander: tap to hop in the low gravity. If it catches you, you start the run again.
//
// The whole thing is one minigame with phases (see the contract in ../README.md). Positions are
// in art pixels along the line described in world.js; the picture is scaled up when drawn.
import { blit } from '../kit/pixel.js';
import { bakeArt } from './art.js';
import { bakeWorld, makeCourse, FLOOR, LANDER_X, START_X, CAVE_END } from './world.js';

// ---------- the numbers (art pixels and seconds) ----------
const WALK_SPEED = 26;          // px/s, walking in
const RUN_SPEED = 37;           // px/s, running out
const BEAST_SPEED = 36.5;       // px/s: a touch slower, so only mistakes let it catch up
const BEAST_CATCH_UP = 43;      // px/s when it has fallen far behind, so it is never out of sight
const GAP_START = 44, GAP_FAR = 62, GAP_CAUGHT = 6;   // px between the two: at the start, "far", and "got you"
const HOP_SPEED = 70, GRAVITY = 105, FLOAT = 0.6;      // px/s up, px/s² down; holding makes the way up this much floatier
const HOP_BUFFER = 0.12;        // s: a tap just before landing still hops on landing
const STUMBLE_TIME = 0.9;       // s of being slowed after hitting something
const LOOK_TIME = 1.3, CHARGE_TIME = 0.9, CAUGHT_TIME = 1.7;
const LADDER_X = LANDER_X + 19;

// How far the run goes, for the progress bar.
const RUN_LENGTH = START_X - (LANDER_X + 26);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function create(env) {
  const g = {
    makeCanvas: env.makeCanvas,
    art: bakeArt(env.makeCanvas),
    ...bakeWorld(env.makeCanvas),
    course: makeCourse(),
    dark: null,                  // the screen-sized picture of the dark, made on first draw
    phase: 'walk', t: 0, clock: 0,
    x: -34, face: 1,             // the astronaut: where, and which way (1 right, -1 left)
    h: 0, vh: 0, buffer: 0,      // height above the floor, climbing speed, a tap waiting for landing
    stumble: 0, sink: 0,         // slowed after a hit; how far down a pit he has gone
    beastX: 0, beastShow: false,
    anchor: 0.3,                 // how far across the screen the astronaut is held
    fade: 1, fadeTo: 0,
    deaths: 0, hint: 0, runs: 0, bonk: -1, alpha: 1,
    done: false,
  };
  return g;
}

// ---------- the run ----------

function startRun(g) {
  g.phase = 'run'; g.t = 0;
  g.x = START_X; g.face = -1; g.h = g.vh = g.buffer = g.stumble = g.sink = 0;
  g.beastX = START_X + GAP_START; g.beastShow = true;
  for (const o of g.course) o.hit = false;
  g.runs++; g.hint = g.runs === 1 ? 4 : 0;
}

function hit(g, o) {
  o.hit = true; g.stumble = STUMBLE_TIME;
}

function updateRun(g, dt, input) {
  g.hint = Math.max(0, g.hint - dt);
  if (input.pressed) g.buffer = HOP_BUFFER;
  g.buffer = Math.max(0, g.buffer - dt);
  g.stumble = Math.max(0, g.stumble - dt);
  // hopping
  if (g.h === 0 && g.buffer > 0 && g.stumble === 0) { g.vh = HOP_SPEED; g.buffer = 0; g.hint = 0; }
  if (g.h > 0 || g.vh > 0) {
    g.vh -= GRAVITY * (input.held && g.vh > 0 ? FLOAT : 1) * dt;
    g.h += g.vh * dt;
    if (g.h <= 0) { g.h = 0; g.vh = 0; }
  }
  // moving: slowed right after a stumble, then speeding back up
  const slow = g.stumble > STUMBLE_TIME / 2 ? 0.2 : 0.2 + 0.8 * (1 - g.stumble / (STUMBLE_TIME / 2));
  const mul = g.stumble > 0 ? slow : 1;
  g.x -= RUN_SPEED * mul * dt;
  g.sink = 0;
  // rocks and pits
  for (const o of g.course) {
    if (o.hit) { if (o.kind === 'pit' && g.stumble > 0 && Math.abs(g.x - o.x) < o.w / 2 + 6) g.sink = 8 * Math.sin(Math.PI * clamp(1 - g.stumble / STUMBLE_TIME, 0, 1)); continue; }
    const dx = Math.abs(g.x - o.x);
    if (o.kind === 'rock' && dx < o.w / 2 + 2 && g.h < o.h - 1) hit(g, o);
    else if (o.kind === 'pit' && dx < o.w / 2 - 1.5 && g.h < 1) { hit(g, o); g.h = 0; }
  }
  // the creature
  const gap = g.beastX - g.x;
  g.beastX -= (gap > GAP_FAR ? BEAST_CATCH_UP : BEAST_SPEED) * dt;
  if (g.beastX - g.x <= GAP_CAUGHT) { g.phase = 'caught'; g.t = 0; g.deaths++; g.beastX = g.x + GAP_CAUGHT; return; }
  if (g.x <= LANDER_X + 26) { g.phase = 'won'; g.t = 0; g.h = g.vh = 0; g.stumble = g.sink = 0; }
}

// ---------- the phases ----------

function update(g, dt, input) {
  g.clock += dt; g.t += dt;
  g.fade += clamp(g.fadeTo - g.fade, -2.2 * dt, 2.2 * dt);
  const want = g.phase === 'walk' || g.phase === 'look' ? 0.3 : 0.52;
  g.anchor += (want - g.anchor) * Math.min(1, 1.6 * dt);

  if (g.phase === 'walk') {
    g.x += WALK_SPEED * dt;
    if (g.x >= START_X) { g.x = START_X; g.phase = 'look'; g.t = 0; }
  } else if (g.phase === 'look') {
    if (g.t >= LOOK_TIME) { g.phase = 'charge'; g.t = 0; g.beastX = CAVE_END - 4; g.beastShow = true; g.face = 1; }
  } else if (g.phase === 'charge') {
    if (g.t > 0.55) g.face = -1;                       // he turns and sees it
    const k = clamp(g.t / CHARGE_TIME, 0, 1);
    g.beastX = (CAVE_END - 4) + (START_X + GAP_START - (CAVE_END - 4)) * k * k;
    if (g.t >= CHARGE_TIME) startRun(g);
  } else if (g.phase === 'run') {
    updateRun(g, dt, input);
  } else if (g.phase === 'caught') {
    if (g.t > CAUGHT_TIME - 0.6) g.fadeTo = 1;
    if (g.t >= CAUGHT_TIME) { startRun(g); g.fade = 1; g.fadeTo = 0; }
  } else if (g.phase === 'won') {
    updateWon(g, dt);
  }
}

// He reaches the ladder, climbs it and goes in; the creature arrives and bumps into the lander.
function updateWon(g, dt) {
  const t = g.t;
  if (t < 0.4) g.x = Math.max(LADDER_X, g.x - RUN_SPEED * dt);
  else if (t < 1.5) { const k = (t - 0.4) / 1.1; g.x = LADDER_X - 6 * k; g.h = 13 * k; }
  else if (t < 1.9) { const k = (t - 1.5) / 0.4; g.x = LADDER_X - 6 - 6 * k; g.h = 13 + 7 * k; g.alpha = 1 - k; }
  else g.alpha = 0;
  const stop = LANDER_X + 30;
  if (g.beastX > stop) { g.beastX = Math.max(stop, g.beastX - 40 * dt); if (g.beastX === stop && g.bonk < 0) g.bonk = g.t; }
  if (g.t > 3) g.fadeTo = 1;
  if (g.t > 3.7) g.done = true;
}

const result = g => g.done ? { won: true, deaths: g.deaths } : null;

// ---------- drawing ----------

// How many screen pixels each art pixel gets: about 3 on a phone, bigger on larger screens.
export const pixelScale = (W, H) => Math.max(2, Math.round(Math.min(W / 120, H / 170)));

function draw(g, ctx, W, H) {
  const P = pixelScale(W, H), vw = Math.ceil(W / P), vh = Math.ceil(H / P);
  const floorY = Math.round(vh * 0.62), camX = Math.round(g.x - vw * g.anchor);
  const sx = x => x - camX;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, W, H);
  ctx.scale(P, P);
  blit(ctx, g.art.earth, vw * 0.8 - camX * 0.03, vh * 0.16);
  ctx.fillStyle = '#a8aeb9'; ctx.fillRect(0, floorY, vw, vh - floorY);
  blit(ctx, g.surface, sx(0), floorY);
  blit(ctx, g.tunnel, sx(0), floorY);
  blit(ctx, g.art.lander, sx(LANDER_X), floorY);
  // rocks and pits
  for (const o of g.course) {
    const x = sx(o.x);
    if (x < -30 || x > vw + 30) continue;
    if (o.kind === 'pit') blit(ctx, g.art.pits[o.w], x, floorY);
    else blit(ctx, g.art.rocks[o.idx], x, floorY);
  }
  drawCreature(g, ctx, sx, floorY);
  drawAstronaut(g, ctx, sx, floorY);
  drawDarkness(g, ctx, sx, floorY, vw, vh);
  ctx.restore();
  drawOverlay(g, ctx, W, H, P, sx, floorY);
}

const astroPose = g => {
  if (g.phase === 'walk') return Math.floor(g.clock * 5) % 2 ? 'walk1' : 'walk0';
  if (g.phase === 'look') return 'stand';
  if (g.phase === 'charge') return g.t > 0.1 ? 'up' : 'stand';
  if (g.phase === 'caught') return 'stumble';
  if (g.phase === 'won' && g.t >= 0.4) return 'hop';
  if (g.h > 0) return 'hop';
  if (g.stumble > 0) return 'stumble';
  return Math.floor(g.clock * 9) % 2 ? 'walk1' : 'walk0';
};

function drawAstronaut(g, ctx, sx, floorY) {
  if (g.phase === 'caught' && g.t > 0.25) return;        // knocked out of sight under the creature
  const y = floorY - g.h + g.sink;
  blit(ctx, g.art.astro[astroPose(g)], sx(g.x), y, g.face < 0, g.alpha);
}

function drawCreature(g, ctx, sx, floorY) {
  if (!g.beastShow || g.phase === 'walk' || g.phase === 'look') return;
  const gap = g.beastX - g.x, close = gap < 16 || g.phase === 'caught' || g.bonk >= 0;
  // it springs over what is in its way
  let lift = 0;
  for (const o of g.course) { const d = Math.abs(g.beastX - o.x), r = o.w / 2 + 7; if (d < r) lift = Math.max(lift, (o.kind === 'pit' ? 6 : o.h + 4) * Math.cos(Math.PI / 2 * d / r)); }
  const frame = close ? 'lunge' : Math.floor(g.clock * 9) % 2 ? 'run1' : 'run0';
  blit(ctx, g.art.beast[frame], sx(g.beastX), floorY - lift, true);
}

// The cave is dark: everything outside the pool of light round the astronaut is dimmed, in
// three steps, and a beam from his helmet lamp points the way he faces.
function drawDarkness(g, ctx, sx, floorY, vw, vh) {
  const inside = clamp((g.x - 6) / 28, 0, 1) * (g.phase === 'won' ? 0 : 1);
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

// Text, the progress bar and the fade, drawn at screen size.
function drawOverlay(g, ctx, W, H, P, sx, floorY) {
  const say = (text, x, y, size, color = '#ffd24a') => {
    ctx.font = `bold ${size}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = '#0d1018'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  };
  const headX = sx(g.x) * P, headY = (floorY - g.h - 33) * P;
  if (g.phase === 'look' && g.t > 0.4) say('?', headX, headY, 9 * P);
  if (g.phase === 'charge' && g.t > 0.1) say('!!', headX, headY, 9 * P);
  if (g.phase === 'caught' && g.t > 0.3 && g.t < CAUGHT_TIME - 0.3) say(g.deaths > 1 ? 'Nope.' : 'Oof!', W / 2, H * 0.36, 14 * P / 1.6, '#ff8f8f');
  if (g.phase === 'won' && g.bonk >= 0 && g.t - g.bonk < 1.2) say('bonk', sx(LANDER_X + 30) * P, (floorY - 30) * P, 6 * P, '#ffffff');
  if (g.phase === 'run') {
    if (g.hint > 0) say('Tap to hop. Hold to float higher.', W / 2, H * 0.86, Math.min(18, W / 22), '#ffffff');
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
  blurb: 'Something lives in the lava tube. Run back to the lander. Tap to hop.',
  create, update, draw, result,
};
