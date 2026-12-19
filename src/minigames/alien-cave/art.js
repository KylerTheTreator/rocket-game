// The art for the cave minigame, drawn once at load into small pixel canvases (see
// ../kit/pixel.js). Everything is made of original shapes: an astronaut, a glossy black creature
// with a swept-back head, a lander, rocks, and the things lying about in the cave.
import { makeSprite, poly, line, ellipse, rrect } from '../kit/pixel.js';
import { bakeMech } from './mech.js';

// What gets in the way, in pixels: rocks on the floor [width, height], and rock spikes hanging
// from the roof [width, length]. A spike's tip is low enough that hopping into it hurts.
export const ROCK_SIZES = [[6, 5], [9, 9], [11, 14]], SPIKE_LENS = Array.from({ length: 17 }, (_, i) => i + 4);   // 4 to 20
export const spikeWidth = len => Math.round(len * 0.55) + 2;
export const HEAD = 24;   // how tall the astronaut stands, for bumping his head

const SUIT = '#f1f3f8', SUIT_SHADE = '#bcc4d4', INK = '#262c3a';
const B0 = '#0b0e17', B1 = '#1a2132', B2 = '#2c3a56', RIM = '#6a9fcf', TEETH = '#ece8d8', JAW = '#c99c92';

// ---------- the astronaut: feet at the origin, facing right, 26 pixels tall ----------

const POSES = {
  stand:   { legs: [0, 0], arm: 0.12 },
  walk0:   { legs: [0.5, -0.45], arm: -0.35 },
  walk1:   { legs: [-0.45, 0.5], arm: 0.5 },
  hop:     { legs: [0.75, -0.35], arm: -1.1 },
  up:      { legs: [0.1, -0.1], arm: -2.55, shout: true },      // arms thrown up
  stumble: { legs: [0.9, -0.8], arm: -0.6, lean: 0.3 },
  limp:    { legs: [0.35, -0.15], arm: 0.04, lean: 0.17 },       // hurt, hunched, one leg dragging
  limp2:   { legs: [-0.2, 0.3], arm: 0.04, lean: 0.21 },
};
export const ASTRO_POSES = Object.keys(POSES);

function drawAstro(L, name) {
  const pose = POSES[name];
  L.at(0, 0, { rot: pose.lean || 0 }, () => {
    const leg = (dx, rot, front) => L.at(dx, -9, { rot }, () => {
      L.shape(rrect(-1.7, 0, 3.4, 7.5, 1.2), { fill: front ? SUIT : SUIT_SHADE, ol: INK });
      L.shape(rrect(-2.2, 6.4, 4.6, 2.6, 1), { fill: '#6d7587', ol: INK });                     // boot
    });
    L.shape(rrect(-8.5, -18, 4.5, 10, 1.2), { fill: '#8f96a6', ol: INK });                       // backpack
    leg(-1.5, pose.legs[0], false); leg(1.8, pose.legs[1], true);
    L.shape(rrect(-5, -18, 10, 10, 3), { fill: SUIT, ol: INK });                                 // body
    L.rect(-1.5, -15.5, 3.6, 2, '#c8323a'); L.rect(2.2, -15.5, 1.2, 2, '#3a6fd1'); L.rect(-4, -10, 8, 1, SUIT_SHADE);
    L.at(3.4, -16.5, { rot: pose.arm }, () => {
      L.shape(rrect(-1.6, 0, 3.2, 8, 1.4), { fill: SUIT, ol: INK });
      L.shape(ellipse(0, 8.2, 1.7, 1.7), { fill: '#e0e4ee', ol: INK });
    });
    L.shape(ellipse(0.2, -22, 5.6, 5.4), { fill: SUIT, ol: INK });                               // helmet
    L.shape(ellipse(2.3, -22, 3.7, 3.1), { fill: '#d9a520', ol: '#6b4a0a', olw: 1.2 });           // visor
    L.rect(1.2, -24.1, 1.5, 0.9, '#fff2a8'); L.rect(-4.5, -21, 1.6, 3, SUIT_SHADE);
    if (pose.shout) L.shape(ellipse(3, -21.5, 1.6, 1.8), { fill: '#3b2a05' });
  });
}

// ---------- the creature: facing right, feet at the origin, about 40 pixels long with its tail ----------

// Where the near leg's joints are (hip, knee, ankle, toe) when it reaches forward and when it
// swings back. A run alternates the two legs between them.
const LEG_FWD = [-3, -13, 4, -9, 0, -3, 6, -1], LEG_BACK = [-3, -13, -4, -8, -10, -3.5, -6, -1];

function drawBeast(L, { phase = 0, mouth = 1, reach = false }) {
  const near = phase ? LEG_BACK : LEG_FWD, far = phase ? LEG_FWD : LEG_BACK;
  L.at(0, phase ? -1 : 0, {}, () => {
    const tail = phase ? [-5, -12, -14, -12, -19, -6, -25, -10, -30, -15, -33, -22, -29, -27]
                       : [-5, -12, -14, -10, -19, -3, -25, -8, -30, -13, -32, -21, -28, -26];
    L.shape(line(tail), { line: B1, lw: 2.2, ol: B0 });
    L.shape(poly([tail[12], tail[13], tail[12] - 3, tail[13] - 5, tail[12] + 2, tail[13] - 2]), { fill: B1, ol: B0 });
    L.shape(line(far), { line: B0, lw: 2.6 });
    L.shape(line([2, -22, 6, -16, 10, -19]), { line: B0, lw: 2 });
    L.shape(line([-3, -25, -10, -23, -16, -17]), { line: B2, lw: 1.2, ol: B0 });                  // back tubes
    L.shape(line([-1, -24, -8, -21, -14, -14]), { line: B2, lw: 1.2 });
    L.shape(poly([-6, -24, 2, -27, 6, -19, 2, -11, -6, -12]), { fill: B1, ol: B0 });              // torso
    for (let i = 0; i < 3; i++) L.shape(line([-4 + i * 2, -22 + i * 0.5, -3 + i * 2, -14 + i * 0.5]), { line: B2, lw: 0.8 });
    L.shape(line([-5, -23, 3, -25]), { line: RIM, lw: 0.8 });
    L.shape(line([near[0], near[1], near[2], near[3]]), { line: B1, lw: 3.6, ol: B0 });          // near leg
    L.shape(line([near[2], near[3], near[4], near[5]]), { line: B1, lw: 2.6, ol: B0 });
    L.shape(line([near[4], near[5], near[6], near[7]]), { line: B1, lw: 2, ol: B0 });
    const arm = reach ? [3, -22, 10, -21, 17, -23] : [3, -22, 8, -17, 13, -19];
    L.shape(line(arm), { line: B1, lw: 2.4, ol: B0 });                                            // near arm and claws
    const [hx, hy] = [arm[4], arm[5]];
    L.shape(line([hx, hy, hx + 3, hy - 1, hx, hy, hx + 3, hy + 1, hx, hy, hx + 2, hy + 3]), { line: B1, lw: 0.9, ol: B0 });
    L.shape(poly([-1, -27, 5, -26, 4, -20, -2, -21]), { fill: B1, ol: B0 });                       // neck
    // The head: a long smooth dome swept back, no eyes.
    L.shape(p => {
      p.moveTo(13, -24.5); p.bezierCurveTo(15, -31, 6, -35, -1, -35); p.bezierCurveTo(-8, -35, -14, -33, -19, -30.5);
      p.bezierCurveTo(-11, -29, -6, -26, -3, -22); p.lineTo(7, -21.5); p.closePath();
    }, { fill: B1, ol: B0 });
    L.shape(line([12.5, -27, 12, -31, 5, -34, -4, -34.2, -12, -32.5]), { line: RIM, lw: 0.8 });
    L.shape(line([8, -26.5, 1, -31, -7, -31.5]), { line: B2, lw: 1.1 });
    // Mouth: a lower jaw, teeth, and a second jaw that shoots out.
    const gape = mouth * 2.6;
    L.shape(poly([6, -21.5, 14, -22, 13, -18.5 - gape, 8, -17.5 - gape]), { fill: B0 });
    for (let i = 0; i < 4; i++) { L.rect(8.5 + i * 1.3, -21.2, 0.7, 1.5, TEETH); L.rect(8.8 + i * 1.3, -18.7 - gape, 0.7, 1.3, TEETH); }
    if (mouth > 0.4) {
      L.shape(rrect(13.6, -21.4 + gape * 0.05, 4.6, 1.7, 0.6), { fill: JAW, ol: B0, olw: 1 });
      L.rect(17.4, -21.2, 0.7, 1.2, TEETH); L.rect(15.8, -21.2, 0.6, 1, TEETH);
    }
  });
}

// ---------- the lander: facing right, standing on the origin ----------

function drawLander(L) {
  const OL = '#2c3240';
  L.shape(line([-13, -13, -22, -1]), { line: '#9aa1b0', lw: 2, ol: OL }); L.shape(line([13, -13, 22, -1]), { line: '#9aa1b0', lw: 2, ol: OL });
  L.shape(rrect(-25, -2, 7, 2, 0.5), { fill: '#9aa1b0', ol: OL, olw: 1 }); L.shape(rrect(18, -2, 7, 2, 0.5), { fill: '#9aa1b0', ol: OL, olw: 1 });
  L.shape(rrect(-14, -20, 28, 9, 2), { fill: '#d9a520', ol: '#5b4308' });                          // descent stage in gold foil
  L.rect(-11, -18, 4, 1, '#f0cc5a'); L.rect(0, -16, 6, 1, '#b3861a'); L.rect(8, -18, 3, 1, '#f0cc5a');
  L.shape(rrect(-10, -33, 20, 14, 4), { fill: '#dfe3ea', ol: OL });                                // ascent stage
  L.shape(ellipse(-3, -27, 3, 3.5), { fill: '#2b2f3a' }); L.rect(-4, -29, 1.2, 1.2, '#8aa0c8');
  L.shape(rrect(5, -27, 4, 8, 1), { fill: '#aab1be', ol: OL, olw: 1 });                            // the hatch
  L.shape(line([-4, -33, -4, -40]), { line: '#9aa1b0', lw: 0.8 });
  L.rect(13, -12, 6, 1.5, '#c9ced8');                                                              // porch
  for (let i = 0; i < 5; i++) L.rect(16 + i * 1.2, -11 + i * 2.2, 4, 1, '#c9ced8');                // ladder
}

// ---------- rocks, pits and a few small things ----------

function drawRock(L, w, h) {
  const hw = w / 2;
  L.shape(poly([-hw, 0, -hw + 1.5, -h * 0.6, -hw * 0.4, -h, hw * 0.3, -h * 0.95, hw - 1, -h * 0.55, hw, 0]), { fill: '#868c99', ol: '#434856' });
  L.shape(line([-hw + 2.5, -h * 0.55, -hw * 0.35, -h * 0.85, hw * 0.2, -h * 0.85]), { line: '#aab0bc', lw: 1.2 });
  L.rect(-hw + 2, -2, w - 4, 1, '#6b7180');
}
// A rock spike hanging from the roof, tip down, hanging from the origin.
function drawSpike(L, w, len) {
  L.shape(poly([-w / 2, -1, w / 2, -1, w * 0.28, len * 0.55, 0, len, -w * 0.3, len * 0.5]), { fill: '#8a94ab', ol: '#2d3243' });
  L.shape(line([-w * 0.2, 0, -w * 0.12, len * 0.6]), { line: '#9aa3b8', lw: 1 });
  L.rect(-w / 2, -1, w, 1.5, '#4a5064');
}

function drawEarth(L) {
  L.shape(ellipse(0, 0, 7, 7), { fill: '#3b78c4' });
  L.shape(ellipse(-2, -2, 3.4, 2.5, 0.5), { fill: '#5a9e5e' }); L.shape(ellipse(3, 2.6, 2.2, 1.5), { fill: '#5a9e5e' });
  L.shape(line([-1, -5, 3, -3.5]), { line: '#e6eefb', lw: 1 });
}

// The things in the chamber, drawn straight onto the cave's strip.

// A flag on a pole, leaning a little; it hangs to the left (towards the way out).
export function drawFlag(L, x, y) {
  L.at(x, y, { s: 0.85, flip: true, rot: 0.03 }, () => {
    L.shape(p => p.roundRect(-0.5, -30, 1.2, 30, 0), { fill: '#b9bfcc', ol: INK, olw: 1.2 });
    L.shape(p => { p.moveTo(0.7, -30); p.bezierCurveTo(5, -32, 9, -28, 14, -30); p.lineTo(14.5, -20); p.bezierCurveTo(9, -18.5, 5, -22.5, 0.7, -20.5); p.closePath(); }, { fill: '#c8323a', ol: '#4a0f14', olw: 1.2 });
    L.shape(p => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.9 : 2; p[i ? 'lineTo' : 'moveTo'](3.4 + Math.cos(a) * r, -28.3 + Math.sin(a) * r); } p.closePath(); }, { fill: '#ffd24a' });
    L.shape(line([4, -25, 6, -23.6, 8, -24.2]), { line: '#ffd24a', lw: 0.8 });
    L.rect(4.6, -23.6, 1.6, 0.8, '#ffd24a');
  });
}

// A cosmonaut lying on their back, the suit torn open at the chest.
export function drawBody(L, x, y) {
  L.at(x, y, { s: 0.85 }, () => {
    const RD = '#4a0f14';
    L.shape(rrect(8, -5, 13, 5, 2), { fill: '#a8262e', ol: RD }); L.shape(rrect(19, -5.5, 5, 6, 1.5), { fill: '#2b2f3a', ol: RD });
    L.shape(rrect(-6, -7, 16, 7.5, 3), { fill: '#c8323a', ol: RD });
    L.shape(rrect(-4, -3, 12, 2.6, 1), { fill: '#b02a33' });
    L.shape(ellipse(-11, -5.5, 5.8, 5.4), { fill: '#eef0f5', ol: RD }); L.rect(-14.8, -6.5, 1.5, 3.5, '#c3c9d6');
    L.shape(line([-9, -9, -11, -6, -9.5, -4]), { line: '#2c3240', lw: 0.7 });                    // cracked visor
    L.shape(ellipse(1, -7, 3.2, 1.5, 0.1), { fill: '#4b0f1f' });
    for (const [a, b] of [[-3, -9], [5, -8.5], [2, -10]]) L.rect(a, b, 1, 1, '#8f1f27');
    L.rect(-1, -10.5, 1.4, 1.2, '#ffd24a');
  });
}

// One set of claw marks. Every set is different: how many gouges, how far apart, which way they
// lean and curve, how deep each one is, and where one has a gap in it.
export function drawClaws(L, x, y, rnd) {
  const n = 3 + Math.floor(rnd() * 3), gap = 2.4 + rnd() * 2, len = 13 + rnd() * 16, lean = (rnd() - 0.5) * 0.6;
  L.at(x, y, { rot: (rnd() - 0.5) * 0.7 }, () => {
    for (let i = 0; i < n; i++) {
      const sx = i * gap + (rnd() - 0.5) * 1.4, sy = (rnd() - 0.5) * 3, l = len * (0.65 + rnd() * 0.55), bend = (rnd() - 0.5) * 6;
      const at = t => [sx + (lean * l + bend * 0.6) * t + bend * Math.sin(Math.PI * t) * 0.5, sy + l * t];
      const stroke = (t0, t1) => {
        const pts = []; for (let k = 0; k <= 6; k++) pts.push(...at(t0 + (t1 - t0) * k / 6));
        const deep = rnd() < 0.5;
        L.shape(line(pts), { line: deep ? '#aab4cb' : '#8590a8', lw: 1.5 + rnd() * 0.8 });
        L.shape(line(pts.map((v, k) => k % 2 ? v + 0.5 : v + 0.7)), { line: '#12151f', lw: 0.7 });
      };
      if (rnd() < 0.3) { stroke(0, 0.5); stroke(0.62, 1); } else stroke(0, 1);
    }
    for (let i = 0, k = 2 + Math.floor(rnd() * 3); i < k; i++) L.rect(Math.round(rnd() * n * gap), Math.round(len * (0.9 + rnd() * 0.5)), 1, 1, '#8e95a8');   // chips fallen away
  });
}


// ---------- fallen, slashed, dead ----------

function drawSlash(L) {
  for (let i = 0; i < 3; i++) {
    L.shape(line([5 + i * 5, 2, 13 + i * 5, 22]), { line: '#ffffff', lw: 2, ol: '#ff6a5a', olw: 1.2 });
  }
}

// ---------- everything, baked once ----------

export function bakeArt(makeCanvas) {
  const sprite = (w, h, ax, ay, draw) => makeSprite(makeCanvas, w, h, ax, ay, L => L.at(ax, ay, {}, () => draw(L)));
  const art = { astro: {}, beast: {}, rocks: [], spikes: {}, rover: {}, mech: null };
  for (const name of ASTRO_POSES) art.astro[name] = sprite(34, 38, 16, 34, L => drawAstro(L, name));
  const BEAST_S = 1.2;
  const beast = (name, o) => { art.beast[name] = sprite(70, 52, 46, 48, L => L.at(0, 0, { s: BEAST_S }, () => drawBeast(L, o))); };
  beast('run0', { phase: 0, mouth: 0.6 }); beast('run1', { phase: 1, mouth: 0.6 });
  beast('lunge', { phase: 0, mouth: 1, reach: true });
  art.beast.rear = sprite(70, 52, 46, 48, L => L.at(0, 0, { s: BEAST_S, rot: -0.55 }, () => drawBeast(L, { phase: 1, mouth: 1 })));   // rearing up, hissing
  art.beast.hit = sprite(70, 52, 46, 48, L => L.at(0, 0, { s: BEAST_S, rot: -0.3 }, () => drawBeast(L, { phase: 1, mouth: 1 })));
  art.beast.dead = sprite(70, 52, 46, 50, L => L.at(0, -35 * BEAST_S, { s: BEAST_S, rot: Math.PI, flip: true }, () => drawBeast(L, { phase: 1, mouth: 0.8, reach: true })));   // on its back, legs in the air
  // the astronaut tipping over, forwards, in three steps (the last is lying flat)
  [0.5, 1.05, 1.5].forEach((rot, i) => { art.astro['fall' + (i + 1)] = sprite(56, 60, 14, 52, L => L.at(0, -5 * Math.sin(rot), { rot }, () => drawAstro(L, 'stumble'))); });
  art.slash = sprite(26, 26, 13, 13, drawSlash);
  art.lander = sprite(60, 46, 30, 44, drawLander);
  for (const [w, h] of ROCK_SIZES) art.rocks.push({ ...sprite(w + 6, h + 6, (w + 6) / 2, h + 3, L => drawRock(L, w, h)), w, h });
  for (const len of SPIKE_LENS) { const w = spikeWidth(len); art.spikes[len] = { w, len, ...sprite(w + 6, len + 6, (w + 6) / 2, 2, L => drawSpike(L, w, len)) }; }
  art.earth = sprite(18, 18, 9, 9, drawEarth);
  art.mech = bakeMech(makeCanvas); art.rover = art.mech.rover;
  // The lamp's beam: a wide pale cone with a brighter one inside it.
  art.beam = makeSprite(makeCanvas, 62, 34, 0, 8, L => {
    L.shape(poly([0, 8, 57, 29, 57, 6]), { fill: '#fff0a0', alpha: 0.3 });
    L.shape(poly([0, 8, 37, 18, 37, 11]), { fill: '#fff6c8', alpha: 0.35 });
  });
  // Black discs for the pool of light round the astronaut (see index.js).
  art.discs = [[66, 46], [46, 33], [29, 21]].map(([rx, ry]) => makeSprite(makeCanvas, rx * 2 + 2, ry * 2 + 2, rx + 1, ry + 1, L => L.shape(ellipse(rx + 1, ry + 1, rx, ry), { fill: '#000' })));
  return art;
}

