// Small maths helpers shared by the engine, the levels and the drawing code.

export const clamp01 = x => Math.max(0, Math.min(1, x));

// An angle brought into -PI..PI.
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

// A repeatable random sequence (a linear congruential generator), for scenery that must look
// the same every time the game loads. Returns a function giving numbers in [0, 1).
export function lcg(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
