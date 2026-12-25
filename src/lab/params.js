// The test lab's numbers: everything that can be tuned while the game runs, and how each is set.
// Only what differs from the game's own values is kept, so a changed default in the code still counts.
import { atmosphere, G0, DRAG, setDrag, setHeating } from '../engine/physics.js';
import { createSolarSystem } from '../worlds/solar-system.js';
import { SATURN_V, BARE_HEATING, SHIELD_HEATING, EARTH_CHUTE } from '../vehicles/saturn-v.js';
import { ARES } from '../vehicles/ares.js';

const KELVIN = 273;
const list = [];
// One number: default `base`, set(v) puts it into the game (air is different: see tuneAir).
const add = (group, id, label, unit, min, max, step, base, set) => list.push({ group, id, label, unit, min, max, step, base, set });

const AIR = {
  height: ['Top of the air', 'm', 100, 800, 5, a => a.height, v => ({ height: v })],
  halving: ['Halves every', 'm', 5, 100, 1, a => a.scaleHeight * Math.LN2, v => ({ scaleHeight: v / Math.LN2 })],
  cushion: ['Thick layer', 'm', 0, 200, 5, a => a.cushion, v => ({ cushion: v })],
  cushionTop: ['Left at the top of it', '%', 5, 100, 5, a => a.cushionTop * 100, v => ({ cushionTop: v / 100 })],
  surface: ['Density at the ground', '%', 0.5, 200, 0.5, a => a.surface * 100, v => ({ surface: v / 100 })],
};
const world = createSolarSystem().at(0);
for (const [body, name] of [['earth', 'Earth\'s air'], ['mars', 'Mars\'s air']]) {
  for (const [key, [label, unit, min, max, step, read]] of Object.entries(AIR)) {
    add(name, body + '.' + key, label, unit, min, max, step, +read(world.body(body).atmosphere).toFixed(3), null);
  }
}

add('Drag and heat', 'drag', 'Fall speed (lower = more drag)', 'm/s', 4, 50, 0.5, +Math.sqrt(G0 / DRAG).toFixed(3), setDrag);
add('Drag and heat', 'heat', 'Heating', '×', 0.1, 5, 0.05, 1, setHeating);
for (const [id, name, h] of [['bare', 'Bare ship', BARE_HEATING], ['shield', 'Heat shield', SHIELD_HEATING]]) {
  add('Drag and heat', id + '.limit', name + ' fails at', '°C', 200, 4000, 10, h.limit - KELVIN, v => { h.limit = v + KELVIN; });
  add('Drag and heat', id + '.skin', name + ' thickness (slower to heat)', '', 100, 12000, 100, h.skin, v => { h.skin = v; });
}

const MARS_CHUTE = ARES.configs.find(c => c.id === 'entry').chute;
for (const [id, name, c] of [['earthChute', 'Capsule chute', EARTH_CHUTE], ['marsChute', 'Mars drogue', MARS_CHUTE]]) {
  const drag = c.drag;
  add('Parachutes', id + '.max', name + ' rips above', 'm/s', 10, 200, 5, c.maxSpeed, v => { c.maxSpeed = v; });
  add('Parachutes', id + '.drag', name + ' strength', '×', 0.1, 5, 0.1, 1, v => { c.drag = drag * v; });
}

for (const [prefix, vehicle] of [['saturn', SATURN_V], ['ares', ARES]]) {
  vehicle.tanks.forEach((T, i) => {
    const id = prefix + '.' + i, group = 'Engine: ' + T.name;
    add(group, id + '.thrust', 'Push, full tank', 'm/s²', 0.5, 40, 0.1, T.thrust, v => { T.thrust = v; });
    add(group, id + '.ratio', 'Push grows by', '×', 1, 5, 0.1, T.ratio ?? 1, v => { T.ratio = v > 1 ? v : undefined; });
    add(group, id + '.dv', 'Speed in a full tank', 'm/s', 5, 500, 1, T.dv, v => { T.dv = v; });
    for (const p of list.slice(-3)) p.vehicle = vehicle;   // shown only while flying this vehicle
  });
}

export const PARAMS = list;
const byId = new Map(list.map(p => [p.id, p]));

// `changed` is { id: value }, only what differs from the game's own numbers. Put them all in place, and the rest back.
export function tune(changed) {
  for (const p of PARAMS) if (p.set) p.set(changed[p.id] ?? p.base);
}
// The air belongs to each flight's own world, so it is set there.
export function tuneAir(f, changed) {
  for (const body of ['earth', 'mars']) {
    const b = f.system.bodies.find(o => o.id === body);
    if (!b?.atmosphere) continue;
    const a = b.atmosphere;
    for (const [key, def] of Object.entries(AIR)) { const id = body + '.' + key; Object.assign(a, def[6](changed[id] ?? byId.get(id).base)); }
    a.cushion = Math.min(a.cushion, a.height - 5);
    Object.assign(a, atmosphere(a));   // works out what follows from them
  }
}
// Keep only known numbers, inside their limits (they may come from an older version of the game).
export function clean(saved) {
  const out = {};
  for (const [id, v] of Object.entries(saved || {})) {
    const p = byId.get(id);
    if (p && Number.isFinite(v)) out[id] = Math.min(p.max, Math.max(p.min, v));
    if (p && out[id] === p.base) delete out[id];
  }
  return out;
}
export const describe = changed => Object.entries(changed).map(([id, v]) => {
  const p = byId.get(id);
  return `${p.group}, ${p.label}: ${v} ${p.unit} (was ${p.base}) [${id}]`;
}).join('\n');
