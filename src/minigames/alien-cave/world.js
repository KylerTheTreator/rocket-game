// The cave minigame's world: one long line of ground. From the left: the lander on the surface,
// the rover's parking place, the mouth of a lava tube, and a long tunnel to a chamber at the far
// end. Positions are in art pixels along that line; x = 0 is the mouth of the cave. The floor is
// the same height all the way, so the rest of the game only has to think about x.
import { makeSprite, poly, line } from '../kit/pixel.js';
import { lcg } from '../../lib/math.js';
import { drawClaws, drawFlag, drawBody, ROCK_SIZES, SPIKE_SIZES } from './art.js';

export const SURFACE_X0 = -420;        // the surface scenery starts here
export const LANDER_X = -300;          // the lander, out on the surface
export const ROVER_X = -34;            // where the rover parks, just outside the cave
export const MOUTH_X = 0;              // where the cave starts
export const CAVE_END = 700;           // and where its rock ends
export const START_X = 620;            // where the astronaut stops, in the chamber
export const BODY_X = 650, FLAG_X = 676;
export const CHAMBER_X = 575;          // the tunnel opens out here

// How tall the tunnel is at x (the chamber at the far end opens up).
export const ceilingHeight = x => 42 + 20 * smooth((x - CHAMBER_X) / 32) + 3 * Math.sin(x / 11);
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export const FLOOR = 180, STRIP_H = 300;   // the floor's y inside both strips, and their height
const ROCK = '#3d4252', INTERIOR = '#1b2030', SURF_W = -SURFACE_X0;

// What the player must get over on the way out, from the chamber to the mouth: rocks to hop,
// and spikes hanging from the roof that you must not hop into. The spacing is uneven but always
// leaves room to land and run before the next one.
export function makeCourse() {
  const rnd = lcg(2109), list = [];
  let x = START_X - 50;
  while (x > 60) {
    if (rnd() < 0.5) { const i = Math.floor(rnd() * SPIKE_SIZES.length), [w, len] = SPIKE_SIZES[i]; list.push({ kind: 'spike', x, w, len, idx: i }); }
    else { const i = Math.floor(rnd() * ROCK_SIZES.length), [w, h] = ROCK_SIZES[i]; list.push({ kind: 'rock', x, w, h, idx: i }); }
    x -= 46 + rnd() * 22;
  }
  return list;
}

// Draw the whole world into two big pictures (the cave, and the surface in front of it) that the
// game then slides past the screen.
export function bakeWorld(makeCanvas) {
  const tunnelX0 = -16;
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
}

function drawTunnel(L) {
  const rnd = lcg(4242), top = x => FLOOR - ceilingHeight(x);
  // the rock the cave is cut into, with a cliff at the mouth
  L.shape(poly([-14, FLOOR + 2, -11, 70, -3, 14, 5, 0, CAVE_END + 4, 0, CAVE_END + 4, STRIP_H, -14, STRIP_H]), { fill: ROCK });
  L.shape(line([-14, FLOOR, -11, 70, -3, 14, 5, 0]), { line: '#c0c6d2', lw: 1.4 });
  for (let i = 0; i < 1700; i++) {
    const x = Math.floor(rnd() * (CAVE_END + 4)), y = Math.floor(rnd() * STRIP_H);
    if (x > 6 && (y < top(x) - 4 || y > FLOOR + 10)) L.rect(x, y, 1 + (i % 4), 1 + (i % 2), ['#4a5064', '#2d313f', '#565d72'][i % 3]);
  }
  // inside the tunnel
  const pts = []; for (let x = 0; x <= CAVE_END; x += 4) pts.push(x, top(x));
  L.shape(poly([...pts, CAVE_END, FLOOR, 0, FLOOR]), { fill: INTERIOR });
  for (let i = 0; i < 160; i++) {                                // blotches on the back wall
    const x = Math.round(rnd() * CAVE_END), y = Math.round(top(x) + 4 + rnd() * (ceilingHeight(x) - 8)), w = 4 + Math.floor(rnd() * 10);
    L.rect(x, y, w, 2, '#242a40'); L.rect(x + 1, y - 1, w - 2, 1, '#242a40');
  }
  L.shape(line(pts), { line: '#5b6380', lw: 1.3 });
  L.rect(0, FLOOR, CAVE_END, 2, '#8a92a8'); L.rect(0, FLOOR + 2, CAVE_END, 3, '#4f566b');
  // Scratches, more and more of them the deeper you go.
  for (let x = 40; x < CAVE_END - 40;) {
    const depth = x / CAVE_END, h = ceilingHeight(x);
    L.patch(x - 24, FLOOR - h + 4 + Math.round(rnd() * Math.max(2, h - 42)) - 12, 64, 64, S => drawClaws(S, 24, 12, rnd));
    x += Math.round(48 - 28 * depth + rnd() * 24);
  }
  L.patch(BODY_X - 30, FLOOR - 16, 60, 20, S => drawBody(S, 30, 16));
  L.patch(FLAG_X - 22, FLOOR - 36, 44, 40, S => drawFlag(S, 22, 36));
}
