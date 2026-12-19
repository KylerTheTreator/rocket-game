// A player for the cave run, used by the tests and the screenshot page. It works like a careful
// human: when the next obstacles are close it tries hops (when to start, how long to hold) on a
// copy of the astronaut, and takes one that clears everything (or, for two rocks close together,
// one that leaves room for a second hop).
import { stepRunner, touches } from '../../src/minigames/alien-cave/index.js';

const DT = 1 / 60, LOOK = 52, HORIZON = 3;
const idle = { pressed: false, held: false };

// Run a copy of p forward under a plan (one hop). Null if it touches anything in `near`. Otherwise
// where it got to: done if it is past them all, or the state when the hop ended (landed) with
// more still ahead, so a second hop can be tried from there.
function simulate(p0, near, plan) {
  const p = { x: p0.x, h: p0.h, vh: p0.vh, buffer: 0, stumble: 0 };
  const far = Math.min(...near.map(o => o.x)) - 14;
  let held = 0, pressed = false, air = 0;
  for (let t = 0; t < HORIZON && p.x > far; t += DT) {
    const input = { pressed: false, held: false };
    if (plan && !pressed && p.x <= plan.at) { input.pressed = true; pressed = true; }
    if (plan && pressed) { input.held = held < plan.hold; held += DT; }
    stepRunner(p, DT, input);
    if (near.some(o => touches(p, o))) return null;
    if (pressed && (air += DT) > 0.08 && p.h === 0) return { done: false, p };
  }
  return { done: true, p };
}

// Can a player at p get through `near` with at most `hops` hops? (A coarse search.)
function solvable(p, near, hops) {
  if (simulate(p, near, null)) return true;
  if (!hops) return false;
  for (let at = p.x; at > p.x - LOOK; at -= 1) for (let hold = 0; hold <= 0.5; hold += 0.06) {
    const r = simulate(p, near, { at, hold });
    if (r && (r.done || solvable(r.p, near.filter(o => o.x < r.p.x + 2), hops - 1))) return true;
  }
  return false;
}

// The input for this frame. Keeps its plan in g.botPlan.
export function botInput(g) {
  if (g.phase !== 'run') { g.botPlan = null; return idle; }
  const ahead = g.course.filter(o => !o.hit && o.x < g.x + 2 && o.x > g.x - 90);
  const plan = g.botPlan;
  if (plan) {
    const t = g.clock - plan.t0;
    const input = { pressed: !plan.fired && g.x <= plan.at, held: plan.fired && t - plan.firedAt < plan.hold };
    if (input.pressed) { plan.fired = true; plan.firedAt = g.clock - plan.t0; input.held = true; }
    if (plan.fired && g.h === 0 && g.clock - plan.t0 - plan.firedAt > 0.05) g.botPlan = null;
    return input;
  }
  if (g.h > 0 || g.stumble > 0 || !ahead.length || g.x - ahead[0].x > LOOK) return idle;
  if (simulate(g, ahead, null)) return idle;
  let good = [];
  for (let at = g.x; at > g.x - LOOK; at -= 0.5) for (let hold = 0; hold <= 0.5; hold += 0.02) if (simulate(g, ahead, { at, hold })?.done) good.push({ at, hold });
  if (!good.length) {                                               // no single hop: look for one that leaves room for a second
    for (let at = g.x; at > g.x - LOOK; at -= 1) for (let hold = 0; hold <= 0.5; hold += 0.06) {
      const r = simulate(g, ahead, { at, hold });
      if (r && !r.done && solvable(r.p, ahead.filter(o => o.x < r.p.x + 2), 1)) good.push({ at, hold });
    }
  }
  if (!good.length) return idle;                                   // no way through: take the hit
  const pick = good[Math.floor(good.length / 2)];
  g.botPlan = { ...pick, t0: g.clock, fired: false, firedAt: 0 };
  return botInput(g);
}
