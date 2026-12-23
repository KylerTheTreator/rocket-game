// Where everything is in the fight: node dev/checks/finrun.mjs [seconds after the cut ...]
// Default: the moments the blows land, where the creature should be at the claw.
import { alienCave } from '../../src/minigames/alien-cave/index.js';
import { finaleAt, T } from '../../src/minigames/alien-cave/finale.js';
import { clawAt } from '../../src/minigames/alien-cave/mech.js';
import { fakeDom } from '../../tests/helpers/fake-dom.js';
const dom = fakeDom(), makeCanvas = (width, height) => Object.assign(dom.document.createElement('canvas'), { width, height });
const g = alienCave.create({ makeCanvas }), idle = { pressed: false, held: false };
while (g.phase !== 'run') alienCave.update(g, 1 / 60, idle);
g.course.length = 0; g.x = -9.9;
alienCave.update(g, 1 / 60, idle);
const times = process.argv.slice(2).map(Number);
for (const t of times.length ? times : [T.jabHit, T.reachHit, T.slamHit, T.hookHit]) {
  const { L, B } = finaleAt(g, t), claw = L.pose && clawAt(L.pose).map(Math.round);
  console.log(`t=${t} loader ${L.name}${L.i} at ${Math.round(L.x)}, claw ${claw}; creature ${B.frame} at ${Math.round(B.x)}, ${Math.round(B.lift)} up`);
}
