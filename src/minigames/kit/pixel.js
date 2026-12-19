// Pixel art for minigames, made from smooth shapes. Each shape is drawn once into a small
// offscreen canvas and its edge is then snapped to whole pixels (no anti-aliasing), so it looks
// hand-placed. All of that happens while loading: each frame only copies finished sprites to the
// screen, which is cheap even on a phone.
//
// One unit in a pixel canvas is one pixel of art; the minigame scales the art up when it draws.

// makeCanvas(w, h) gives a blank canvas; the app supplies it (the tests supply a fake one).
export function pixelCanvas(makeCanvas, w, h) {
  const cv = makeCanvas(w, h), c = cv.getContext('2d', { willReadFrequently: true });
  const scratch = makeCanvas(w, h), t = scratch.getContext('2d', { willReadFrequently: true });
  const EDGE = 120;   // a pixel more than about half covered counts as covered

  const L = {
    cv, c, w, h,
    // One hard-edged shape. build(p) adds the path to p. o: fill, line + lw (a stroke), ol (an
    // outline round the fill or the stroke, olw wide), alpha (to blend the finished shape).
    shape(build, o) {
      t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, w, h); t.setTransform(c.getTransform());
      t.lineJoin = 'round'; t.lineCap = 'round';
      t.beginPath(); build(t);
      if (o.ol) { t.lineWidth = (o.line ? o.lw : 0) + (o.olw || 2); t.strokeStyle = o.ol; t.stroke(); }
      if (o.line) { t.lineWidth = o.lw; t.strokeStyle = o.line; t.stroke(); }
      if (o.fill) { t.fillStyle = o.fill; t.fill(); }
      t.setTransform(1, 0, 0, 1, 0, 0);
      const img = t.getImageData(0, 0, w, h);
      if (img && img.data) {
        const d = img.data;
        for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= EDGE ? 255 : 0;
        t.putImageData(img, 0, 0);
      }
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha *= (o.alpha ?? 1); c.drawImage(scratch, 0, 0); c.restore();
    },
    // A rectangle on whole pixels needs no snapping.
    rect(x, y, rw, rh, color) { c.fillStyle = color; c.fillRect(x, y, rw, rh); },
    // Draw something small (fn gets its own pixel canvas pw x ph) and place it with its top left
    // at (x, y). Much cheaper than snapping shapes on a huge canvas: use it for details on big pictures.
    patch(x, y, pw, ph, fn) {
      const sub = pixelCanvas(makeCanvas, pw, ph);
      fn(sub);
      c.drawImage(sub.cv, x, y);
    },
    // Draw fn() with the origin moved to (x, y), optionally turned, scaled or mirrored.
    at(x, y, { rot = 0, s = 1, flip = false } = {}, fn) {
      c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(flip ? -s : s, s); fn(); c.restore();
    },
  };
  return L;
}

// Path builders for L.shape.
export const poly = pts => p => { p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); p.closePath(); };
export const line = pts => p => { p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); };
export const ellipse = (x, y, rx, ry, rot = 0) => p => p.ellipse(x, y, rx, ry, rot, 0, 7);
export const rrect = (x, y, w, h, r = 0) => p => p.roundRect(x, y, w, h, r);

// A finished sprite: its canvas, size, and the point (ax, ay) that counts as its position.
export function makeSprite(makeCanvas, w, h, ax, ay, draw) {
  const L = pixelCanvas(makeCanvas, w, h);
  draw(L);
  return { cv: L.cv, w, h, ax, ay };
}

// Copy a sprite to ctx with its origin at (x, y), mirrored if flip. ctx is already scaled up, so
// positions are in art pixels; they are rounded to keep the art on the pixel grid.
export function blit(ctx, spr, x, y, flip = false, alpha = 1) {
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(spr.cv, -spr.ax, -spr.ay);
  ctx.restore();
}

// Like blit, but turned by rot (radians) about a point `pivot` pixels above the sprite's origin.
export function blitRot(ctx, spr, x, y, rot, flip = false, pivot = 0) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - pivot));
  ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(spr.cv, -spr.ax, -spr.ay + pivot);
  ctx.restore();
}
