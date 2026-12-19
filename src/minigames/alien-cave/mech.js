// The rover and the loader it turns into (a gentle parody of the cargo-loader suit in the sequel).
//
// One rig is drawn for both. k = 0 is a lunar rover with the astronaut at the wheel; k = 1 is a
// walking loader with claw arms, the astronaut sitting in a cage in its chest. In between, the
// chassis tips up on its rear wheels and becomes the torso, the legs unfold (two-bone legs worked
// out from the hip to the foot), and the arms swing out from where they were folded along the sides.
//
// Everything is baked into sprites (see bakeMech), one per frame of each move, so a frame of the
// game only copies a picture. The same pose numbers give the position of the claw (clawAt), so the
// fight can hold the creature in it.
import { makeSprite, poly, line, ellipse, rrect } from '../kit/pixel.js';

const SUIT = '#f1f3f8', SUIT_SHADE = '#bcc4d4', INK = '#262c3a';
const ORANGE = '#e08a1e', ORANGE_HI = '#ffb84a', ORANGE_DARK = '#8f4f0c', STEEL = '#9aa1b0', IRON = '#2a2f3a', DARK = '#12151d', YELLOW = '#ffd24a';
const LEG1 = 14, LEG2 = 14, ARM1 = 10, ARM2 = 11, CLAW = 7;   // bone lengths, px (before SCALE)
const SCALE = 1.25;                                        // the whole rig is drawn this much bigger

const mix = (a, b, t) => a + (b - a) * t;
const beat = (k, a, b) => { const t = Math.max(0, Math.min(1, (k - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- the poses ----------
// Angles are in radians. The arms are measured from straight down, forward positive (so pi / 2
// is straight ahead and pi is straight up). lean is the torso leaning forward. crouch lowers the
// hips; fx / rx are where the front and rear foot stand and fl / rl how far they are lifted.

export const REST = { k: 1, lean: 0.06, crouch: 0, fx: 10, fl: 0, rx: -10, rl: 0, a1: 0.75, a2: 1.25, b1: 0.3, b2: 0.7, claw: 0.4 };
const POSES = {
  rest: {},
  guard: { lean: 0.14, crouch: 3, fx: 12, rx: -9, a1: 0.95, a2: 2.4, b1: 0.6, b2: 1.9, claw: 0.3 },
  windJab: { lean: -0.12, crouch: 3, fx: 9, rx: -11, a1: 0.1, a2: -0.9, b1: 0.8, b2: 1.8, claw: 0.2 },
  jab: { lean: 0.3, crouch: 4, fx: 17, rx: -8, a1: 1.45, a2: 1.5, b1: 0.4, b2: 1.4, claw: 0.9 },
  windHook: { lean: -0.22, crouch: 5, fx: 8, rx: -12, a1: 2.7, a2: 2.9, b1: 0.8, b2: 1.8, claw: 0.7 },
  hook: { lean: 0.38, crouch: 7, fx: 18, rx: -8, a1: 1.3, a2: 0.9, b1: 0.3, b2: 1.0, claw: 1 },
  reach: { lean: 0.2, crouch: 5, fx: 14, rx: -9, a1: 1.3, a2: 1.45, b1: 1.2, b2: 1.4, claw: 1 },
  clamp: { lean: 0.22, crouch: 5, fx: 14, rx: -9, a1: 1.3, a2: 1.45, b1: 1.2, b2: 1.4, claw: 0 },
  lift: { lean: -0.06, crouch: 0, fx: 10, rx: -10, a1: 2.3, a2: 2.75, b1: 1.2, b2: 1.5, claw: 0 },
  slam: { lean: 0.34, crouch: 8, fx: 16, rx: -9, a1: 1.2, a2: 0.55, b1: 0.9, b2: 1.1, claw: 0 },
  hurt: { lean: -0.3, crouch: 4, fx: 8, rx: -12, a1: -0.4, a2: 0.1, b1: -0.5, b2: 0.2, claw: 1 },
  stomp: { lean: 0.05, crouch: 2, fx: 14, fl: 9, rx: -10, a1: 0.4, a2: 0.8, b1: -0.2, b2: 0.3, claw: 0.5 },
  victory: { lean: -0.02, crouch: 0, fx: 11, rx: -10, a1: 2.85, a2: 3.05, b1: 0.4, b2: 0.8, claw: 1 },
};
export const pose = (name, extra) => ({ ...REST, ...POSES[name], ...extra });

// Frames between key poses: keys = [[time 0..1, pose], ...]; n frames evenly in time.
function sample(keys, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : i / (n - 1);
    let a = keys[0], b = keys.at(-1);
    for (let j = 0; j < keys.length - 1; j++) if (u >= keys[j][0] && u <= keys[j + 1][0]) { a = keys[j]; b = keys[j + 1]; break; }
    const t = b[0] === a[0] ? 1 : (u - a[0]) / (b[0] - a[0]), e = t * t * (3 - 2 * t), p = {};
    for (const key of Object.keys(a[1])) p[key] = mix(a[1][key], b[1][key], e);
    out.push(p);
  }
  return out;
}

// The moves: how many frames, and the key poses they pass through.
const P = pose;
export const MOVES = {
  idle: { n: 2, keys: [[0, P('rest')], [1, P('rest', { crouch: 1.5, a1: 0.4, b1: -0.15 })]] },
  guard: { n: 2, keys: [[0, P('guard')], [1, P('guard', { crouch: 4.5, a1: 1.0, a2: 2.35 })]] },
  // a straight punch: draw the arm back, drive it out with a step, bring it back
  jab: { n: 7, keys: [[0, P('guard')], [0.25, P('windJab')], [0.45, P('jab')], [0.6, P('jab', { fx: 18 })], [1, P('guard')]] },
  // an overhand swing: arm up and back, then down through the target
  hook: { n: 8, keys: [[0, P('guard')], [0.3, P('windHook')], [0.55, P('hook')], [0.7, P('hook', { fx: 19 })], [1, P('guard')]] },
  reach: { n: 4, keys: [[0, P('guard')], [1, P('reach')]] },
  clamp: { n: 3, keys: [[0, P('reach')], [1, P('clamp')]] },
  lift: { n: 5, keys: [[0, P('clamp')], [1, P('lift')]] },
  slam: { n: 5, keys: [[0, P('lift')], [0.35, P('lift', { lean: -0.12, a1: 2.6 })], [0.7, P('slam')], [1, P('slam', { crouch: 9 })]] },
  recover: { n: 3, keys: [[0, P('slam', { crouch: 9 })], [1, P('guard')]] },
  hurt: { n: 3, keys: [[0, P('guard')], [0.4, P('hurt')], [1, P('hurt', { crouch: 5 })]] },
  stomp: { n: 4, keys: [[0, P('guard')], [0.4, P('stomp')], [0.7, P('stomp', { fl: 0, fx: 15, crouch: 5 })], [1, P('guard')]] },
  victory: { n: 3, keys: [[0, P('guard')], [0.5, P('victory', { crouch: 3 })], [1, P('victory')]] },
};
// Turning into the loader: k goes from 0 to 1 in this many steps, ending standing up.
export const MORPH_FRAMES = 20;
const morph = () => Array.from({ length: MORPH_FRAMES }, (_, i) => ({ ...REST, k: i / (MORPH_FRAMES - 1), lean: 0.06 * beat(i / (MORPH_FRAMES - 1), 0.5, 1) }));

// ---------- the rig: where every joint is for a pose ----------

function bones(h, ankle) {            // two-bone leg: knee for a hip h and ankle a, bulging forward
  const dx = ankle[0] - h[0], dy = ankle[1] - h[1];
  let d = Math.hypot(dx, dy); d = Math.max(1, Math.min(LEG1 + LEG2 - 0.05, d));
  const a = (LEG1 * LEG1 - LEG2 * LEG2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, LEG1 * LEG1 - a * a));
  const mx = h[0] + dx * a / d, my = h[1] + dy * a / d;
  let nx = dy / d, ny = -dx / d; if (nx < 0) { nx = -nx; ny = -ny; }   // the knee points forward
  return [mx + nx * hh, my + ny * hh];
}

export function joints(p) {
  const k = p.k;
  const s1 = beat(k, 0.12, 0.5), s2 = beat(k, 0.35, 0.8), s3 = beat(k, 0.6, 0.97);
  const hipY = mix(-9, -28 + p.crouch, s2);
  const len = mix(32, 22, s1), thick = mix(6, 19, s1);
  const th = mix(0, -Math.PI / 2, s1) + p.lean * s1;
  const B = [mix(-16, -2, s1), hipY + 3 * s1];
  const d = [Math.cos(th), Math.sin(th)], n = [-Math.sin(th), Math.cos(th)];
  const T = [B[0] + d[0] * len, B[1] + d[1] * len];
  const a = thick * 0.28;
  const hipR = [B[0] - n[0] * a, B[1] - n[1] * a], hipF = [B[0] + n[0] * a, B[1] + n[1] * a];
  const wheelF = [12, -5], wheelR = [-12, -5];
  const ankF = [mix(wheelF[0], p.fx, s2), mix(wheelF[1], -4 - p.fl, s2)], ankR = [mix(wheelR[0], p.rx, s2), mix(wheelR[1], -4 - p.rl, s2)];
  const kneeF = bones(hipF, ankF), kneeR = bones(hipR, ankR);
  // arms: the shoulders sit on the torso's upper end; before they unfold they lie back along the sides
  const shF = [T[0] - d[0] * 5 + n[0] * thick * 0.28, T[1] - d[1] * 5 + n[1] * thick * 0.28];
  const shR = [T[0] - d[0] * 5 - n[0] * thick * 0.28, T[1] - d[1] * 5 - n[1] * thick * 0.28];
  const fold = -1.55;                                    // pointing back along the chassis
  const arm = (sh, a1, a2) => {
    const A1 = mix(fold, a1, s3), A2 = mix(fold - 0.05, a2, s3);
    const el = [sh[0] + Math.sin(A1) * ARM1, sh[1] + Math.cos(A1) * ARM1];
    const hand = [el[0] + Math.sin(A2) * ARM2, el[1] + Math.cos(A2) * ARM2];
    return { sh, el, hand, A2 };
  };
  return { s1, s2, s3, B, T, d, n, len, thick, th, hipR, hipF, kneeR, kneeF, ankF, ankR, front: arm(shF, p.a1, p.a2), rear: arm(shR, p.b1, p.b2), r: mix(5, 3.8, s2) };
}

// Where the claw is, in sprite pixels from the feet's origin, for a baked frame's pose.
export function clawAt(p) {
  const { front } = joints(p), ca = front.A2;
  return [(front.hand[0] + Math.sin(ca) * CLAW * 0.6) * SCALE, (front.hand[1] + Math.cos(ca) * CLAW * 0.6) * SCALE];
}

// ---------- drawing ----------

function drawWheel(L, x, y, r, spin) {
  L.shape(ellipse(x, y, r, r), { fill: '#20232c', ol: '#0b0d12', olw: 1 });
  L.shape(ellipse(x, y, r * 0.55, r * 0.55), { fill: '#7b8396' });
  for (let i = 0; i < 3; i++) {
    const a = spin + i * Math.PI / 3, dx = Math.cos(a) * r * 0.9, dy = Math.sin(a) * r * 0.9;
    L.shape(line([x - dx, y - dy, x + dx, y + dy]), { line: '#566075', lw: 0.8 });
  }
}

// The pilot: helmet and shoulders, the middle of the helmet at (x, y). turn looks left or right.
function drawPilot(L, x, y, face = 1) {
  L.shape(rrect(x - 3.4, y + 3, 7, 7, 2.5), { fill: SUIT, ol: INK });
  L.shape(ellipse(x, y, 4.5, 4.3), { fill: SUIT, ol: INK });
  L.shape(ellipse(x + 1.9 * face, y, 3, 2.5), { fill: YELLOW, ol: '#6b4a0a', olw: 1 });
  L.rect(x - 3.9 + (face < 0 ? 5.5 : 0), y + 0.5, 1.3, 2, SUIT_SHADE);
}

function drawLeg(L, hip, knee, ank, r, spin, dark) {
  const c = dark ? '#a8650f' : ORANGE;
  L.shape(line([hip[0], hip[1], knee[0], knee[1], ank[0], ank[1]]), { line: c, lw: 4, ol: ORANGE_DARK });
  L.shape(line([hip[0] + 2, hip[1] + 1, knee[0] + 1.5, knee[1]]), { line: STEEL, lw: 0.8 });   // hydraulic ram
  L.shape(ellipse(knee[0], knee[1], 2.4, 2.4), { fill: IRON, ol: '#0b0d12', olw: 1 });
  L.shape(ellipse(hip[0], hip[1], 2.2, 2.2), { fill: IRON });
  drawWheel(L, ank[0], ank[1], r, spin);
}

function drawArm(L, a, claw, dark) {
  const c = dark ? '#a8650f' : ORANGE;
  const { sh, el, hand, A2 } = a;
  L.shape(line([sh[0], sh[1], el[0], el[1], hand[0], hand[1]]), { line: c, lw: 3.6, ol: ORANGE_DARK });
  L.shape(line([sh[0] + 1, sh[1] + 2, el[0] + 1, el[1] + 1]), { line: STEEL, lw: 0.8 });
  L.shape(ellipse(el[0], el[1], 2.3, 2.3), { fill: IRON, ol: '#0b0d12', olw: 1 });
  L.shape(ellipse(sh[0], sh[1], 2.8, 2.8), { fill: dark ? '#a8650f' : ORANGE_HI, ol: ORANGE_DARK, olw: 1 });
  const open = 0.12 + 0.5 * claw;
  for (const side of [-1, 1]) {                                        // two prongs that open and close
    const ca = A2 + side * open, tip = [hand[0] + Math.sin(ca) * CLAW, hand[1] + Math.cos(ca) * CLAW];
    const mid = [hand[0] + Math.sin(ca + side * 0.25) * CLAW * 0.5, hand[1] + Math.cos(ca + side * 0.25) * CLAW * 0.5];
    L.shape(line([hand[0], hand[1], mid[0], mid[1], tip[0], tip[1]]), { line: STEEL, lw: 1.8, ol: IRON });
  }
  L.shape(ellipse(hand[0], hand[1], 2.4, 2.4), { fill: IRON, ol: '#0b0d12', olw: 1 });
}

export function drawMech(L, p, o = {}) {
  const J = joints(p), k = p.k, up = J.s1;
  const spin = o.spin || 0;
  // the far arm and leg, a darker orange, behind the body
  if (J.s3 > 0.02) drawArm(L, J.rear, p.claw, true);
  if (J.s2 > 0.12) drawLeg(L, J.hipR, J.kneeR, J.ankR, J.r, spin, true); else drawWheel(L, J.ankR[0], J.ankR[1], J.r, spin);
  // the torso: a slab that tips up into a cage
  const half = J.thick / 2, c = (u, v) => [J.B[0] + J.d[0] * u + J.n[0] * v, J.B[1] + J.d[1] * u + J.n[1] * v];
  const body = poly([...c(0, -half), ...c(J.len, -half), ...c(J.len, half), ...c(0, half)]);
  L.shape(body, { fill: up < 0.5 ? '#c5cad6' : '#1a1d26', ol: up < 0.5 ? INK : ORANGE_DARK });
  if (up < 0.6) {                                                      // rover deck: seat stripe, panel lines
    L.shape(poly([...c(J.len * 0.35, -half), ...c(J.len * 0.62, -half), ...c(J.len * 0.62, -half + 2.2), ...c(J.len * 0.35, -half + 2.2)]), { fill: YELLOW });
    L.shape(line([...c(2, half - 1.5), ...c(J.len - 2, half - 1.5)]), { line: '#7b8396', lw: 0.8 });
  }
  if (o.driver !== false) {
    const px = mix(3.8, J.B[0] + J.d[0] * J.len * 0.5, up), py = mix(-21, J.B[1] + J.d[1] * J.len * 0.5 - 1, up);
    drawPilot(L, px, py, 1);
  }
  if (up > 0.35) {                                                     // cage: frame, bars, roof, exhaust, lamp
    const fa = Math.min(1, (up - 0.35) / 0.4);
    L.shape(line([...c(0, -half), ...c(J.len, -half), ...c(J.len, half), ...c(0, half), ...c(0, -half)]), { line: ORANGE, lw: 1.8, ol: ORANGE_DARK, olw: 1.2 });
    for (let i = 1; i < 4; i++) L.shape(line([...c(J.len * i / 4, -half), ...c(J.len * i / 4, half)]), { line: STEEL, lw: 0.8, alpha: fa });
    L.shape(line([...c(J.len * 0.5, -half), ...c(J.len * 0.5, half)]), { line: ORANGE_DARK, lw: 0.8 });
    const top = c(J.len + 1, -half * 0.2);
    L.shape(ellipse(top[0] + J.n[0] * 3, top[1] + J.n[1] * 3, 2.2, 1.6), { fill: YELLOW, ol: ORANGE_DARK, olw: 1 });       // roof light
    const ex = c(J.len * 0.7, -half - 3); L.shape(rrect(ex[0] - 1.5, ex[1] - 4, 3, 7, 1), { fill: STEEL, ol: IRON, olw: 1 }); // exhaust stack
    const lamp = c(J.len * 0.78, half + 1); L.shape(ellipse(lamp[0], lamp[1], 2, 1.6), { fill: '#fff6c8', ol: ORANGE_DARK, olw: 1 });
    // chest plate and shoulder pads
    L.shape(poly([...c(2, half - 6), ...c(J.len * 0.45, half - 6), ...c(J.len * 0.45, half), ...c(2, half)]), { fill: ORANGE, ol: ORANGE_DARK });
  }
  // the near leg and wheel
  if (J.s2 > 0.12) drawLeg(L, J.hipF, J.kneeF, J.ankF, J.r, spin, false); else drawWheel(L, J.ankF[0], J.ankF[1], J.r, spin);
  // rover details that fold away: antenna and dish, steering bar
  if (up < 0.7) {
    const f = 1 - beat(up, 0, 0.7), ax = mix(-14, -16, 1 - f), ay = -12;
    const tip = [ax - (1 - f) * 12, ay - 14 * f];
    L.shape(line([ax, ay, tip[0], tip[1]]), { line: STEEL, lw: 1, ol: IRON, olw: 1 });
    L.shape(ellipse(tip[0], tip[1] - 1, 3.4, 1.8, (1 - f) * 0.6), { fill: '#e7eaf0', ol: IRON, olw: 1 });
    if (up < 0.3) L.shape(line([8, -12, 11, -21]), { line: STEEL, lw: 1, ol: IRON, olw: 1 });
  }
  // the near arm, in front of everything
  if (J.s3 > 0.02) drawArm(L, J.front, p.claw, false);
}

// ---------- baking ----------

// The empty or driven rover, and every frame of the transformation and the loader's moves.
export function bakeMech(makeCanvas) {
  const W = 140, H = 124, AX = 62, AY = 116;
  const spr = (p, o) => makeSprite(makeCanvas, W, H, AX, AY, L => L.at(AX, AY, { s: SCALE }, () => drawMech(L, p, o)));
  const out = { rover: {}, morph: [], moves: {} };
  const k0 = { ...REST, k: 0 };
  out.rover.empty = spr(k0, { driver: false }); out.rover.drive0 = spr(k0, { spin: 0 }); out.rover.drive1 = spr(k0, { spin: 0.5 });
  out.morph = morph().map(p => ({ pose: p, spr: spr(p) }));
  for (const [name, m] of Object.entries(MOVES)) out.moves[name] = sample(m.keys, m.n).map(p => ({ pose: p, spr: spr(p) }));
  return out;
}
