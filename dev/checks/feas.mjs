// How hard is each obstacle? For every cluster in the course, count the single hops (where to
// jump, how long to hold) that clear it. Few = hard. "plans 0" means one hop can't do it, which is
// right for pairs meant to be two hops (twin, steps); botrun.mjs says if the course can be won.
import { stepRunner, touches } from '../../src/minigames/alien-cave/index.js';
import { makeCourse } from '../../src/minigames/alien-cave/world.js';
const DT = 1 / 60, clusters = [];
for (const o of makeCourse()) { const c = clusters.at(-1); if (c && c[0].x - o.x < 40) c.push(o); else clusters.push([o]); }

// Does he get past the cluster untouched if he jumps at x = at and holds for `hold` seconds?
function clears(c, start, far, at, hold) {
  const p = { x: start, h: 0, vh: 0, buffer: 0, stumble: 0 };
  let held = 0, pressed = false;
  for (let t = 0; t < 6 && p.x > far; t += DT) {
    const input = { pressed: false, held: false };
    if (!pressed && p.x <= at) input.pressed = pressed = true;
    if (pressed) { input.held = held < hold; held += DT; }
    stepRunner(p, DT, input);
    if (c.some(o => touches(p, o))) return false;
  }
  return true;
}
for (const c of clusters) {
  const start = c[0].x + 60, far = c.at(-1).x - 20, good = [];
  for (let at = start; at > far; at -= 0.5) for (let hold = 0; hold <= 0.5; hold += 0.02) if (clears(c, start, far, at, hold)) good.push([at, hold]);
  const span = i => { const v = good.map(p => p[i]); return v.length ? `${Math.min(...v).toFixed(2)}..${Math.max(...v).toFixed(2)}` : '-'; };
  console.log(c.map(o => o.kind[0] + Math.round(o.x) + (o.kind === 'rock' ? 'h' + o.h : 'L' + o.len)).join(' '),
    '| walk under:', clears(c, start, far, -Infinity, 0), '| plans', good.length, '| jump at', span(0), '| hold', span(1));
}
