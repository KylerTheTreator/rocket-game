// The outline of a craft as it is really drawn, so that the air can wrap round its true front: the
// drawing is made once, small and off screen, and its edge kept as points. Then for any direction of
// flight, frontOf() says how far forward the craft reaches across its width.
import { ctx, setContext } from './view.js';

const PX = 5;            // pixels per metre of the off-screen drawing
const REACH = 18;        // m to each side, for solar wings
export const STRIPS = 28;
const cache = new Map();

// The edge points [x, y, x, y, ...] in metres, x to the right and y down, of draw(), which draws nose-up
// about its middle; half is half its length. Without a real canvas (tests) or before one can be read: a plain box.
function outline(key, half, halfWidth, draw) {
  let pts = cache.get(key);
  if (pts) return pts;
  pts = [];
  const h = Math.ceil((half + 3) * PX), w = Math.ceil(REACH * PX), W = 2 * w, H = 2 * h, screen = ctx;
  const cv = globalThis.document?.createElement?.('canvas'), off = cv && (cv.width = W, cv.height = H, cv.getContext('2d', { willReadFrequently: true }));
  if (off) {
    setContext(off);
    try { off.save(); off.translate(w, h); off.scale(PX, PX); draw(); off.restore(); } finally { setContext(screen); }
    const a = off.getImageData(0, 0, W, H).data, solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && a[(y * W + x) * 4 + 3] > 100;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (solid(x, y) && !(solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) pts.push((x + 0.5 - w) / PX, (y + 0.5 - h) / PX);
    }
  }
  if (!pts.length) for (let k = -1; k <= 1; k += 0.125) pts.push(-halfWidth, k * half, halfWidth, k * half, k * halfWidth, -half, k * halfWidth, half);
  cache.set(key, pts);
  return pts;
}

// The front of the craft turned by phi (radians, clockwise on screen, from nose-up), flying towards +x:
// front[i] is how far forward (m) it reaches in strip i, -Infinity where a strip is empty, the strips running from
// y0 to y0 + STRIPS * dy; back is its rearmost point. The result is reused between calls.
const F = { front: new Float64Array(STRIPS), y0: 0, dy: 1, back: 0, lead: 0 };
export function frontOf(key, half, halfWidth, draw, phi) {
  const p = outline(key, half, halfWidth, draw), c = Math.cos(phi), s = Math.sin(phi);
  let lo = Infinity, hi = -Infinity;
  F.back = Infinity; F.lead = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i] * c - p[i + 1] * s, y = p[i] * s + p[i + 1] * c;
    lo = Math.min(lo, y); hi = Math.max(hi, y); F.back = Math.min(F.back, x); F.lead = Math.max(F.lead, x);
  }
  F.y0 = lo; F.dy = (hi - lo) / STRIPS || 1;
  F.front.fill(-Infinity);
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i] * c - p[i + 1] * s, n = Math.min(STRIPS - 1, Math.floor((p[i] * s + p[i + 1] * c - lo) / F.dy));
    if (x > F.front[n]) F.front[n] = x;
  }
  return F;
}
