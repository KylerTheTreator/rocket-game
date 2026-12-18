// The canvas everything is drawn on, and the mapping from the world (metres, y up) to the
// screen (CSS pixels, y down) for the camera in use.
//
// ctx, W and H are live bindings: modules that import them see the current values.
export let ctx = null;
export let W = 0, H = 0;
let cam = { x: 0, y: 0, s: 1, rot: 0 };

export function setContext(c) { ctx = c; }
export function setSize(w, h) { W = w; H = h; }
export function useCamera(c) { cam = c; }
export const camera = () => cam;

export const SX = x => W / 2 + (x - cam.x) * cam.s;
export const SY = y => H / 2 - (y - cam.y) * cam.s;

// Draw with fn() in a frame at world point (x, y), turned so that +y on the canvas points away
// from angle ang (things drawn nose-up face along ang), and scaled by `scale` pixels per unit.
export function at(x, y, ang, scale, fn) {
  ctx.save(); ctx.translate(SX(x), SY(y)); ctx.rotate(Math.PI / 2 - ang); ctx.scale(scale, scale);
  fn(); ctx.restore();
}

// Filled shapes in the current frame.
export function poly(pts, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); ctx.fill();
}
export function box(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
