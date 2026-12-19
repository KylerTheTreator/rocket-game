// The cave minigame's world: one long line of ground, running from the lander on the surface
// (left), past the mouth of a lava tube, to a chamber deep inside it (right). Positions are in
// art pixels along that line; x = 0 is the mouth of the cave and the floor is the same height all
// the way, so the rest of the game only has to think about x.
import { makeSprite, poly, line } from '../kit/pixel.js';
import { lcg } from '../../lib/math.js';
import { drawClaws, drawFlag, drawBody, ROCK_SIZES, PIT_WIDTHS } from './art.js';

export const LANDER_X = -440;          // the lander, on the surface
export const SURFACE_X0 = -640;        // the surface scenery starts here
export const MOUTH_X = 0;              // where the cave starts
export const CAVE_END = 360;           // and where its rock ends
export const START_X = 262;            // where the astronaut stops, in the chamber
export const BODY_X = 292, FLAG_X = 316;

// How tall the tunnel is at x (the chamber at the far end opens up).
export const ceilingHeight = x => 42 + 20 * smooth((x - 232) / 32) + 3 * Math.sin(x / 11);
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export const FLOOR = 180, STRIP_H = 300;   // the floor's y inside both strips, and their height
const ROCK = '#3d4252', INTERIOR = '#1b2030', SURF_W = -SURFACE_X0;

// What the player must get over, from the chamber back to the lander. Rocks in the cave, rocks
// and pits outside. The spacing is uneven but always leaves room to land and hop again.
export function makeCourse() {
  const rnd = lcg(2112), list = [];
  let x = START_X - 50;
  while (x > LANDER_X + 60) {
    if (x < -14 && rnd() < 0.5) list.push({ kind: 'pit', x, w: PIT_WIDTHS[rnd() < 0.5 ? 0 : 1], h: 0 });
    else { const i = Math.floor(rnd() * ROCK_SIZES.length), [w, h] = ROCK_SIZES[i]; list.push({ kind: 'rock', x, w, h, idx: i }); }
    x -= 50 + rnd() * 22;
  }
  return list;
}

// Draw the whole world into two big pictures (the cave, and the surface in front of it) that the
// game then slides past the screen.
export function bakeWorld(makeCanvas) {
  const tunnelX0 = -16, surfaceX0 = SURFACE_X0;
  const tunnel = makeSprite(makeCanvas, CAVE_END - tunnelX0, STRIP_H, -tunnelX0, FLOOR, L => L.at(-tunnelX0, 0, {}, () => drawTunnel(L)));
  const surface = makeSprite(makeCanvas, -surfaceX0 + 2, STRIP_H, -surfaceX0, FLOOR, L => L.at(-surfaceX0, 0, {}, () => drawSurface(L)));
  return { tunnel, surface };
}

function drawSurface(L) {
  const rnd = lcg(31);
  for (let i = 0; i < 150; i++) {
    const x = SURFACE_X0 + Math.floor(rnd() * SURF_W), y = Math.floor(rnd() * (FLOOR - 10)), big = rnd() < 0.12;
    L.rect(x, y, big ? 2 : 1, big ? 2 : 1, rnd() < 0.2 ? '#9fb4e0' : '#e8ecf6');
  }
  // far low hills on the horizon
  const hills = []; for (let x = SURFACE_X0; x <= 4; x += 10) hills.push(x, FLOOR - 2 - rnd() * 9);
  L.shape(poly([SURFACE_X0, FLOOR + 1, ...hills, 4, FLOOR + 1]), { fill: '#454b5a' });
  L.rect(SURFACE_X0, FLOOR, SURF_W + 4, STRIP_H - FLOOR, '#a8aeb9');
  L.rect(SURFACE_X0, FLOOR, SURF_W + 4, 2, '#cfd4dd');
  L.rect(SURFACE_X0, FLOOR + 14, SURF_W + 4, STRIP_H - FLOOR, '#979da9');
  for (let i = 0; i < 40; i++) L.shape(p => p.ellipse(SURFACE_X0 + rnd() * SURF_W, FLOOR + 8 + rnd() * 100, 3 + rnd() * 7, 1 + rnd() * 1.2, 0, 0, 7), { fill: '#80879a' });
  for (let i = 0; i < 160; i++) L.rect(SURFACE_X0 + Math.floor(rnd() * SURF_W), FLOOR + 5 + Math.floor(rnd() * 110), 1 + (i % 3), 1, rnd() < 0.5 ? '#bcc2cc' : '#8e95a2');
}

function drawTunnel(L) {
  const rnd = lcg(4242), top = x => FLOOR - ceilingHeight(x);
  // the rock the cave is cut into, with a cliff at the mouth
  L.shape(poly([-14, FLOOR + 2, -11, 70, -3, 14, 5, 0, CAVE_END + 4, 0, CAVE_END + 4, STRIP_H, -14, STRIP_H]), { fill: ROCK });
  L.shape(line([-14, FLOOR, -11, 70, -3, 14, 5, 0]), { line: '#c0c6d2', lw: 1.4 });
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rnd() * (CAVE_END + 4)), y = Math.floor(rnd() * STRIP_H);
    if (x > 6 && (y < top(x) - 4 || y > FLOOR + 10)) L.rect(x, y, 1 + (i % 4), 1 + (i % 2), ['#4a5064', '#2d313f', '#565d72'][i % 3]);
  }
  // inside the tunnel
  const pts = []; for (let x = 0; x <= CAVE_END; x += 4) pts.push(x, top(x));
  L.shape(poly([...pts, CAVE_END, FLOOR, 0, FLOOR]), { fill: INTERIOR });
  for (let i = 0; i < 80; i++) { const x = rnd() * CAVE_END, y = top(x) + 4 + rnd() * (ceilingHeight(x) - 8); L.shape(p => p.ellipse(x, y, 3 + rnd() * 7, 1 + rnd() * 2.5, 0, 0, 7), { fill: '#242a40' }); }
  L.shape(line(pts), { line: '#5b6380', lw: 1.3 });
  L.rect(0, FLOOR, CAVE_END, 2, '#8a92a8'); L.rect(0, FLOOR + 2, CAVE_END, 3, '#4f566b');
  // Scratches, more and more of them the deeper you go.
  const marks = [60, 96, 128, 152, 176, 200, 214, 238, 244, 252, 276, 288, 300, 326];
  for (const x of marks) { const h = ceilingHeight(x); drawClaws(L, x, FLOOR - h + 4 + rnd() * Math.max(2, h - 42), rnd); }
  drawBody(L, BODY_X, FLOOR);
  drawFlag(L, FLAG_X, FLOOR);
}
