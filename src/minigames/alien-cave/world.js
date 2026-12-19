// The cave minigame's world: one long line of ground. From the left: the lander on the surface,
// the rover's parking place, the mouth of a lava tube, and a long tunnel to a chamber at the far
// end. Positions are in art pixels along that line; x = 0 is the mouth of the cave. The floor is
// the same height all the way, so the rest of the game only has to think about x.
import { makeSprite, poly, line } from '../kit/pixel.js';
import { lcg } from '../../lib/math.js';
import { drawClaws, drawFlag, drawBody, ROCK_SIZES, spikeWidth, HEAD } from './art.js';

export const SURFACE_X0 = -420;        // the surface scenery starts here
export const LANDER_X = -300;          // the lander, out on the surface
export const ROVER_X = -90;            // where the rover parks, out on the surface in front of the cave
export const MOUTH_X = 0;              // where the cave starts
export const CAVE_END = 960;           // and where its rock ends
export const START_X = 880;            // where the astronaut stops, in the chamber
export const BODY_X = 910, FLAG_X = 936;
export const CHAMBER_X = 835;          // the tunnel opens out here

// How tall the tunnel is at x (the chamber at the far end opens up).
export const ceilingHeight = x => 42 + 20 * smooth((x - CHAMBER_X) / 32) + 3 * Math.sin(x / 11);
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export const FLOOR = 180, STRIP_H = 300;   // the floor's y inside both strips, and their height
const ROCK = '#3d4252', INTERIOR = '#1b2030', SURF_W = -SURFACE_X0;

// What gets in the way on the run out, from the chamber to the mouth: rocks to hop (three
// heights), spikes hanging from the roof that you must stay low under, and a few puzzles that
// make you choose how high to hop:
//   rockSpike: a rock, and a spike right behind it, so a big hop lands you in the spike
//   spikeRock: a spike, then a rock close behind, so you must wait, then hop at the last moment
//   twin:      two rocks one close behind the other: a hop for each, with little time between
//   steps:     a small rock, then a tall one soon after: a quick hop, then a full one
//   sandwich:  a rock with a spike on either side, so the hop has to be just high enough
// (Never a rock and a spike at the same spot: spikes and rocks only ever come one after another.)
// A hop's height is how long you hold (see index.js). A test plays the seeded course with a
// bot, so every pattern here has to be possible.
export const ROCK_SMALL = 0, ROCK_MID = 1, ROCK_TALL = 2;
const rock = (x, i) => ({ kind: 'rock', x, w: ROCK_SIZES[i][0], h: ROCK_SIZES[i][1] });
const spike = (x, len) => ({ kind: 'spike', x, w: spikeWidth(len), len });
// A spike hanging from the roof at x whose tip is `room` above the astronaut's head as he stands.
const spikeFor = (x, room) => spike(x, Math.round(ceilingHeight(x) - HEAD - room));
const PATTERNS = {
  rock: x => [rock(x, ROCK_MID)], tallRock: x => [rock(x, ROCK_TALL)], smallRock: x => [rock(x, ROCK_SMALL)],
  spike: x => [spikeFor(x, 6)], tightSpike: x => [spikeFor(x, 3)],
  rockSpike: x => [rock(x, ROCK_MID), spikeFor(x - 18, 6.5)],
  tallRockSpike: x => [rock(x, ROCK_TALL), spikeFor(x - 30, 5)],
  spikeRock: x => [spikeFor(x, 3), rock(x - 26, ROCK_MID)],
  twin: x => [rock(x, ROCK_MID), rock(x - 32, ROCK_MID)],
  steps: x => [rock(x, ROCK_SMALL), rock(x - 28, ROCK_TALL)],
  sandwich: x => [spikeFor(x + 20, 6), rock(x, ROCK_MID), spikeFor(x - 20, 6)],
};
// Easy ones first, the puzzles getting closer together towards the mouth.
const ORDER = [
  'rock', 'spike', 'twin', 'tallRock', 'rockSpike', 'smallRock', 'tightSpike', 'spikeRock', 'steps',
  'tallRockSpike', 'rock', 'sandwich', 'smallRock', 'rock', 'spikeRock', 'tallRock', 'rockSpike', 'smallRock', 'rock', 'smallRock',
];
export function makeCourse() {
  const rnd = lcg(2109), list = [];
  let x = START_X - 56;
  for (const name of ORDER) {
    const part = PATTERNS[name](Math.round(x));
    if (Math.min(...part.map(o => o.x)) < 30) break;   // leave a short clear run to the mouth
    list.push(...part);
    x = Math.min(...part.map(o => o.x)) - (40 + rnd() * 14);
  }
  return list.sort((a, b) => b.x - a.x);
}

// Draw the whole world into two big pictures (the cave, and the surface in front of it) that the
// game then slides past the screen.
export function bakeWorld(makeCanvas) {
  const tunnelX0 = -24;
  const tunnel = makeSprite(makeCanvas, CAVE_END - tunnelX0, STRIP_H, -tunnelX0, FLOOR, L => L.at(-tunnelX0, 0, {}, () => drawTunnel(L)));
  const surface = makeSprite(makeCanvas, SURF_W + 4, STRIP_H, -SURFACE_X0, FLOOR, L => L.at(-SURFACE_X0, 0, {}, () => drawSurface(L)));
  return { tunnel, surface };
}

function drawSurface(L) {
  const rnd = lcg(31);
  for (let i = 0; i < 110; i++) {
    const x = SURFACE_X0 + Math.floor(rnd() * SURF_W), y = Math.floor(rnd() * (FLOOR - 10)), big = rnd() < 0.12;
    L.rect(x, y, big ? 2 : 1, big ? 2 : 1, rnd() < 0.2 ? '#9fb4e0' : '#e8ecf6');
  }
  // far low hills on the horizon
  const hills = []; for (let x = SURFACE_X0; x <= 4; x += 10) hills.push(x, FLOOR - 2 - rnd() * 9);
  L.shape(poly([SURFACE_X0, FLOOR + 1, ...hills, 4, FLOOR + 1]), { fill: '#454b5a' });
  L.rect(SURFACE_X0, FLOOR, SURF_W + 4, STRIP_H - FLOOR, '#a8aeb9');
  L.rect(SURFACE_X0, FLOOR, SURF_W + 4, 2, '#cfd4dd');
  L.rect(SURFACE_X0, FLOOR + 14, SURF_W + 4, STRIP_H - FLOOR, '#979da9');
  for (let i = 0; i < 40; i++) {                               // shallow craters, as flat dark ovals
    const x = Math.round(SURFACE_X0 + rnd() * SURF_W), y = Math.round(FLOOR + 8 + rnd() * 100), w = 6 + Math.floor(rnd() * 12);
    L.rect(x, y, w, 2, '#80879a'); L.rect(x + 1, y - 1, w - 2, 1, '#80879a'); L.rect(x + 1, y + 2, w - 2, 1, '#80879a');
  }
  for (let i = 0; i < 160; i++) L.rect(SURFACE_X0 + Math.floor(rnd() * SURF_W), FLOOR + 5 + Math.floor(rnd() * 110), 1 + (i % 3), 1, rnd() < 0.5 ? '#bcc2cc' : '#8e95a2');
  // fallen rock in front of the mouth (its own seed)
  const rb = lcg(7719);
  for (const [bx, r] of [[-20, 4], [-27, 6], [-44, 3], [-61, 5], [-33, 2.5]]) {
    const w = r * (1.1 + rb() * 0.4), o = [];
    for (let a = 0; a < 8; a++) o.push(bx + Math.cos(a * Math.PI / 4) * w, FLOOR - r * 0.55 + Math.sin(a * Math.PI / 4) * r * 0.6);
    L.shape(poly(o), { fill: '#7e8597' });
    L.shape(line([o[8], o[9], o[10], o[11], o[12], o[13]]), { line: '#b9c0cf', lw: 1 });
    L.rect(Math.round(bx - w), FLOOR, Math.round(w * 2), 1, '#5f6677');
  }
}

// The hill the cave is cut into, as its height above the floor at x: it starts as the roof of the
// mouth, curls out into a rounded lip, and then climbs away to the right, lumpy, until it is out of
// the top of the picture. (Its own seed, so the rest of the scenery stays where it was.)
const LIP_X = -12;                       // where the lip ends, out over the mouth
const HILL = [[-12, 39], [-14, 44], [-12, 50], [-6, 58], [4, 71], [18, 92], [40, 120], [68, 150], [100, 178], [124, 192]];
function hillHeight(x) {
  let i = 0; while (i < HILL.length - 2 && x > HILL[i + 1][0]) i++;
  const [x0, y0] = HILL[i], [x1, y1] = HILL[i + 1];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}
function hillOutline() {
  const rnd = lcg(7717), pts = [];
  for (let x = LIP_X; x <= 124; x += 3) {
    const lump = x < 0 ? 0 : (Math.sin(x * 0.31) * 1.6 + (rnd() - 0.5) * 2.2) * Math.min(1, x / 12);
    pts.push(x, FLOOR - hillHeight(x) - lump);
  }
  return pts;
}

function drawMouth(L, outline) {
  const rnd = lcg(7718);
  // a lit band under the outline, and the rim of the lip
  const band = []; for (let i = 0; i < outline.length; i += 2) band.push(outline[i], outline[i + 1] + 4 + (i % 4));
  L.shape(poly([...outline, ...band.reverse()]), { fill: '#505873' });
  L.shape(line(outline), { line: '#8d96b3', lw: 1.2 });
  // strata: faint lines that follow the slope
  for (let k = 1; k <= 4; k++) {
    const s = []; for (let i = 0; i < outline.length; i += 4) s.push(outline[i] + k * 2, outline[i + 1] + 10 * k + Math.sin(i + k) * 1.5);
    L.shape(line(s), { line: k % 2 ? '#353a4a' : '#474e63', lw: 1 });
  }
  // boulders sitting in the slope: dark lumps with a lit top edge
  for (let i = 0; i < 9; i++) {
    const x = 2 + rnd() * 100, y = FLOOR - hillHeight(x) + 6 + rnd() * 26, r = 3 + rnd() * 4;
    const o = []; for (let a = 0; a < 8; a++) o.push(x + Math.cos(a * Math.PI / 4) * r * (0.8 + rnd() * 0.4), y + Math.sin(a * Math.PI / 4) * r * 0.75 * (0.8 + rnd() * 0.4));
    L.shape(poly(o), { fill: '#454b5f' });
    L.shape(line([o[10], o[11], o[12], o[13], o[14], o[15]]), { line: '#5f6783', lw: 1 });
  }
  // under the lip: cracks, and chips of rock hanging at the edge
  L.shape(line([LIP_X + 3, FLOOR - 40, LIP_X + 4, FLOOR - 34, LIP_X + 3, FLOOR - 31]), { line: '#232838', lw: 1 });
  L.shape(poly([LIP_X + 6, FLOOR - 41, LIP_X + 9, FLOOR - 41, LIP_X + 8, FLOOR - 36]), { fill: '#454b5f' });
}

function drawTunnel(L) {
  const rnd = lcg(4242), top = x => FLOOR - ceilingHeight(x);
  // the rock the cave is cut into: a hill, with the mouth under its rounded lip
  const outline = hillOutline();
  L.shape(poly([...outline, 124, 0, CAVE_END + 4, 0, CAVE_END + 4, STRIP_H, LIP_X, STRIP_H]), { fill: ROCK });
  // the ground outside runs on under the rock, so below the floor the edge is a slope, not a wall
  const under = STRIP_H - FLOOR - 2;
  L.shape(poly([LIP_X, FLOOR + 2, LIP_X + under, STRIP_H, LIP_X, STRIP_H]), { fill: '#979da9' });
  L.shape(poly([LIP_X, FLOOR + 2, LIP_X + 14, FLOOR + 16, LIP_X, FLOOR + 16]), { fill: '#a8aeb9' });
  L.shape(line([LIP_X, FLOOR + 2, LIP_X + under, STRIP_H]), { line: '#5f6677', lw: 1.2 });
  for (let i = 0; i < 1700; i++) {
    const x = Math.floor(rnd() * (CAVE_END + 4)), y = Math.floor(rnd() * STRIP_H);
    if (x > 6 && ((y < top(x) - 4 && y > FLOOR - hillHeight(x) + 6) || y > FLOOR + 10)) L.rect(x, y, 1 + (i % 4), 1 + (i % 2), ['#4a5064', '#2d313f', '#565d72'][i % 3]);
  }
  // inside the tunnel
  const pts = []; for (let x = LIP_X; x <= CAVE_END; x += 4) pts.push(x, top(x));
  L.shape(poly([...pts, CAVE_END, FLOOR, LIP_X, FLOOR]), { fill: INTERIOR });
  for (let i = 0; i < 160; i++) {                                // blotches on the back wall
    const x = Math.round(rnd() * CAVE_END), y = Math.round(top(x) + 4 + rnd() * (ceilingHeight(x) - 8)), w = 4 + Math.floor(rnd() * 10);
    L.rect(x, y, w, 2, '#242a40'); L.rect(x + 1, y - 1, w - 2, 1, '#242a40');
  }
  L.shape(line(pts), { line: '#5b6380', lw: 1.3 });
  L.rect(LIP_X, FLOOR, CAVE_END - LIP_X, 2, '#8a92a8'); L.rect(LIP_X, FLOOR + 2, CAVE_END - LIP_X, 3, '#4f566b');
  drawMouth(L, outline);
  // Scratches, more and more of them the deeper you go.
  for (let x = 40; x < CAVE_END - 40;) {
    const depth = x / CAVE_END, h = ceilingHeight(x);
    L.patch(x - 24, FLOOR - h + 4 + Math.round(rnd() * Math.max(2, h - 42)) - 12, 64, 64, S => drawClaws(S, 24, 12, rnd));
    x += Math.round(48 - 28 * depth + rnd() * 24);
  }
  L.patch(BODY_X - 30, FLOOR - 16, 60, 20, S => drawBody(S, 30, 16));
  L.patch(FLAG_X - 22, FLOOR - 36, 44, 40, S => drawFlag(S, 22, 36));
}
