// The mouth of the cave: a crag with a brow of rock jutting out over the opening, the far wall of
// the opening showing underneath it, and daylight falling a little way inside. The rest of the
// tunnel is in world.js. Heights are art pixels above the floor; x = 0 is where the cave starts.
import { makeSprite, poly, line } from '../kit/pixel.js';
import { lcg } from '../../lib/math.js';
import { drawClaws } from './art.js';

export const MOUTH_X0 = -64, MOUTH_X1 = 134;      // the stretch of ground this file draws
const W = MOUTH_X1 - MOUTH_X0;

// The crag's outline, from the tip of the brow up and away to the right: ledges and steep faces.
const CRAG = [[-31, 53], [-32, 58], [-27, 63], [-19, 65], [-15, 72], [-7, 74], [-3, 83], [5, 86], [8, 97], [17, 101],
              [20, 113], [31, 117], [34, 130], [46, 135], [50, 149], [63, 154], [68, 167], [84, 172], [90, 186], [134, 206]];
// The underside of the brow, from the tip in to where the tunnel's own roof takes over.
const UNDER = [[-31, 53], [-26, 48], [-20, 46], [-15, 42], [-9, 43], [-3, 40], [4, 42]];
// The far side of the opening, seen through it: its outer edge, then its inner edge, top to bottom.
const FAR_OUT = [[-27, 49], [-21, 43], [-19, 36], [-15, 30], [-16, 22], [-20, 15], [-21, 8], [-28, 0]];
const FAR_MID = [[-17, 48], [-13, 42], [-12, 35], [-9, 28], [-11, 21], [-12, 13], [-15, 7], [-15, 0]];   // the ridge where the lit side turns to shade
const FAR_IN = [[2, 0], [-3, 6], [-6, 13], [-5, 20], [-2, 28], [-4, 35], [3, 43]];

const TONES = ['#8f99b8', '#737c9a', '#5c6480', '#4b5268', '#3d4252'];   // rock, sunlit to shaded (the last is the plain rock inside the hill)
const RIM = '#b7c0d8', CRACK = '#2b3040';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];    // the 4 x 4 pattern that mixes two colours pixel by pixel
const mixed = (x, y, k) => k * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;   // is this pixel the second colour, k of the way there?

// The hill's height above the floor at x (0 left of the brow).
export function cragHeight(x) {
  if (x < CRAG[1][0]) return 0;
  let i = 1; while (i < CRAG.length - 2 && x > CRAG[i + 1][0]) i++;
  const [x0, y0] = CRAG[i], [x1, y1] = CRAG[i + 1];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

const path = (pts, floor) => pts.flatMap(([x, h]) => [x - MOUTH_X0, floor - h]);

// The solid shape of the crag. The tunnel's rock texture goes on top of it, then drawMouth.
export function drawCragBase(L, floor) {
  L.patch(MOUTH_X0, 0, W, floor, S =>
    S.shape(poly([...path(CRAG, floor), W, floor, 4 - MOUTH_X0, floor, ...path([...UNDER].reverse(), floor)]), { fill: TONES[4] }));
}

export function drawMouth(L, floor, height) {
  L.patch(MOUTH_X0, 0, W, height, S => {
    const rnd = lcg(7718), X = x => x - MOUTH_X0;
    drawDaylight(S, floor, X);
    drawFarWall(S, floor, X, rnd);
    drawFacets(S, floor, rnd);
    drawBrow(S, floor);
    drawThreshold(S, floor, height, X);
    for (const [x, r] of [[-27, 3], [-21, 5], [-13, 3.5]]) boulder(S, X(x), floor, r, rnd, 1);   // at the foot of the far wall
  });
}

// Daylight on the back wall, reaching further in near the floor, and gone after a few steps.
function drawDaylight(S, floor, X) {
  for (let x = -8; x < 46; x++) for (let h = 1; h < 39; h++) {
    const k = 1 - (x + 8 + h * 0.55) / 44;                       // 1 at the threshold, 0 where the dark wins
    if (k <= 0) continue;
    const color = k > 0.5 ? (mixed(X(x), h, k * 2 - 1) ? '#39415c' : '#2a3046') : (mixed(X(x), h, k * 2) ? '#2a3046' : null);
    if (color) S.rect(X(x), floor - h, 1, 1, color);
  }
}

function drawFarWall(S, floor, X, rnd) {
  const out = path(FAR_OUT, floor), inn = path(FAR_IN, floor);
  S.shape(poly([...out, ...inn]), { fill: TONES[3] });
  // the outer half catches the light, in planes that turn a little at each bend
  for (let i = 0; i < FAR_OUT.length - 1; i++) {
    const cell = [FAR_OUT[i], FAR_MID[i], FAR_MID[i + 1], FAR_OUT[i + 1]];
    S.shape(poly(path(cell, floor)), { fill: TONES[FAR_OUT[i + 1][0] < FAR_OUT[i][0] ? 1 : 2] });   // sloping out to the left: brighter
  }
  S.shape(line(out), { line: TONES[0], lw: 1 });
  S.shape(line(inn), { line: CRACK, lw: 1 });
  S.shape(line(path([[-12, 35], [-7, 32], [-5, 34]], floor)), { line: CRACK, lw: 1 });
  S.shape(line(path([[-11, 21], [-8, 16], [-9, 11]], floor)), { line: CRACK, lw: 1 });
  // something has been here: scratches where the light still reaches
  S.at(X(7), floor - 31, {}, () => drawClaws(S, 0, 0, rnd));
}

// The crag's face, broken into planes: a net of points running back from the outline, each cell
// one flat tone. Faces that look up or left are lit; it all sinks into plain rock further in.
function drawFacets(S, floor, rnd) {
  const DEPTHS = [0, 6, 15, 28, 44], top = CRAG.slice(1);
  const net = DEPTHS.map((d, j) => top.map(([x, h], i) => {
    const jig = j ? 2.5 + j : 0, inX = i < 3 ? 1.1 : 0.75;
    return [x - MOUTH_X0 + d * inX + (rnd() - 0.5) * jig, floor - Math.max(h - d * 0.75 + (rnd() - 0.5) * jig, 47)];
  }));
  for (let j = DEPTHS.length - 2; j >= 0; j--) for (let i = 0; i < top.length - 1; i++) {
    const [x0, h0] = top[i], [x1, h1] = top[i + 1], ledge = (h1 - h0) / (x1 - x0) < 0.7;
    const tone = Math.min(4, Math.max(0, j + (ledge ? 0 : 1) + (rnd() < 0.3 ? 1 : 0)));
    const a = net[j][i], b = net[j][i + 1], c = net[j + 1][i + 1], d = net[j + 1][i];
    if (tone < 4) S.shape(poly([...a, ...b, ...c, ...d]), { fill: TONES[tone] });
    if (j < 3 && rnd() < 0.45) S.shape(line([...b, ...c]), { line: CRACK, lw: 1 });
  }
  S.shape(line(path(top, floor)), { line: RIM, lw: 1.2 });
}

// The underside of the brow: a band of shadow, and a few broken points of rock.
function drawBrow(S, floor) {
  const under = path(UNDER, floor), up = path(UNDER.map(([x, h], i) => [x + 2, h + [2, 4, 5, 6, 5, 5, 3][i]]).reverse(), floor);
  S.shape(poly([...under, ...up]), { fill: '#2f3547' });
  for (const [x, h, w, len] of [[-24, 48, 4, 4], [-17, 44, 5, 6], [-10, 44, 4, 4], [-5, 42, 3, 3]]) {
    const l = x - MOUTH_X0, y = floor - h;
    S.shape(poly([l - w / 2, y - 2, l + w / 2, y - 2, l + 0.5, y + len]), { fill: TONES[3] });
    S.shape(line([l - w / 2, y - 1, l, y + len - 1]), { line: TONES[1], lw: 1 });
  }
}

// The ground: bright dust outside, drifting in over the sill and darkening into the cave's rock.
function drawThreshold(S, floor, height, X) {
  const GROUND = ['#878d9b', '#686e80', '#4f5567', TONES[4]];
  // A ragged edge for each tone: a wandering line, a few rows at a time, so no two run alike.
  const rnd = lcg(7720), edges = GROUND.map((_, i) => {
    let at = 0, hold = 0; const e = [];
    for (let y = 0; y < height; y++) { if (--hold <= 0) { hold = 2 + Math.floor(rnd() * 6); at = at * 0.6 + (rnd() - 0.5) * 9; } e.push(at + i * 1.5); }
    return e;
  });
  for (let y = floor + 3; y < height; y++) for (let x = -34; x < MOUTH_X1; x++) {
    const near = Math.max(0, Math.min(3, Math.floor((x + 10 - (y - floor) * 0.22) / 12)));
    const edge = -10 + (y - floor) * 0.22 + edges[near][y];
    const k = (x - edge) / 12;                                    // which tone, and how far into it
    if (k <= 0) continue;
    const i = Math.min(3, Math.floor(k) - (mixed(X(x), y, (k % 1) * 3) ? 0 : 1));   // flat bands, mixed only where they meet
    if (i >= 0 && !(i === 3 && x > 46)) S.rect(X(x), y, 1, 1, GROUND[i]);
  }
  for (let x = -20; x < 44; x++) S.rect(X(x), floor, 1, 2, mixed(X(x), 0, (x + 6) / 40) ? '#8a92a8' : '#cfd4dd');   // the bright line of the floor dims as it goes in
  for (let x = 0; x < 8; x++) S.rect(X(x), floor + 2, 1, 3, '#a8aeb9');
  S.shape(poly([X(6), floor + 2, X(8), floor + 2, X(8), floor + 5, X(-2), floor + 5]), { fill: '#4f566b' });
  // a low drift of dust on the sill
  S.shape(poly([X(-14), floor + 1, X(-6), floor - 1.6, X(6), floor - 2, X(18), floor - 0.8, X(26), floor + 1]), { fill: '#a8aeb9' });
}

// One boulder sitting on the ground at (x, floor), shaded by three planes. shade picks how lit it is.
function boulder(S, x, floor, r, rnd, shade) {
  const j = () => 0.85 + rnd() * 0.3, h = r * 1.25 * j();
  const p = [[-r * 1.2 * j(), 0], [-r * j(), -h * 0.6], [-r * 0.3, -h], [r * 0.6 * j(), -h * 0.85], [r * 1.1 * j(), -h * 0.35], [r * 1.25, 0]].map(([a, b]) => [x + a, floor + b]);
  S.shape(poly(p.flat()), { fill: TONES[shade + 1] });
  S.shape(poly([...p[1], ...p[2], ...p[3], x + r * 0.1, floor - h * 0.5]), { fill: TONES[shade] });
  S.shape(poly([x + r * 0.1, floor - h * 0.5, ...p[3], ...p[4], ...p[5], x + r * 0.3, floor]), { fill: TONES[shade + 2] });
  S.shape(line([...p[1], ...p[2], ...p[3]]), { line: shade ? TONES[0] : RIM, lw: 1 });
}

// Rocks on the near side of the opening. Drawn after the astronaut and the creature, so they pass
// behind them on the way in and out; low enough never to hide what they are doing.
export function bakeMouthFront(makeCanvas) {
  return makeSprite(makeCanvas, 90, 50, 50, 14, S => {
    const rnd = lcg(7719);
    for (const [x, y, r] of [[-33, 8, 2.5], [-6, 7, 4.5], [1, 10, 3], [-17, 19, 6.5], [-8, 21, 3], [16, 16, 5]]) {
      S.shape(poly([50 + x - r, 14 + y - 1, 50 + x + r * 2.4, 14 + y - 1, 50 + x + r * 1.8, 14 + y + 1.6, 50 + x - r * 0.6, 14 + y + 1.6]), { fill: x < 0 ? '#747a8b' : '#454b5c' });   // its shadow on the dust
      boulder(S, 50 + x, 14 + y, r, rnd, x < 4 ? 0 : 1);
    }
  });
}
