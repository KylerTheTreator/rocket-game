// Play the whole cave run with the tests' bot, and say what it hit and whether it got out.
import { alienCave } from '../../src/minigames/alien-cave/index.js';
import { botInput } from '../../tests/helpers/cave-bot.js';
import { fakeDom } from '../../tests/helpers/fake-dom.js';
const dom = fakeDom(), makeCanvas = (width, height) => Object.assign(dom.document.createElement('canvas'), { width, height });
const g = alienCave.create({ makeCanvas });
const name = o => o.kind[0] + Math.round(o.x);
console.log(g.course.length, 'obstacles:', g.course.map(o => name(o) + (o.kind === 'rock' ? 'h' + o.h : 'L' + o.len)).join(' '));
const log = [];
for (let t = 0; t < 120 && !alienCave.result(g); t += 1 / 60) {
  const before = g.course.filter(o => o.hit).length;
  alienCave.update(g, 1 / 60, botInput(g));
  const hit = g.course.filter(o => o.hit);
  if (hit.length > before) log.push(hit.map(name).join(','));
  if (g.phase === 'caught' && !log.includes('caught' + g.deaths)) log.push('caught' + g.deaths);
}
console.log('result', alienCave.result(g), 'phase', g.phase, 'hits:', log.join(' | ') || 'none');
