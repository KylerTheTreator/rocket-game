// The test lab: a panel over any mission for tuning the game's numbers while it runs, putting the craft
// anywhere, and trying out re-entries. Switched on from the menu; while it is on, the changed numbers count in
// every mission. What it does is in src/lab/; this is only the panel. The settings stay on this device.
import { PARAMS, tune, tuneAir, clean, describe } from '../lab/params.js';
import { teleport, startEntry, simulate, airG, PLACES, ENTRIES } from '../lab/place.js';
import { shipConfig, shipHalf, engine } from '../engine/flight.js';
import { airAt, G0 } from '../engine/physics.js';
import { apollo } from '../levels/apollo/apollo.js';
import { mars } from '../levels/mars/mars.js';

const STORE = 'rocket-lab';
const TABS = { tune: 'Tune', go: 'Teleport', entry: 'Re-entry' };
const COLORS = { heat: '#ff8a4c', v: '#7cc4ff', h: '#8df0a8' };

export function createLab(app, doc, win) {
  const $ = id => doc.getElementById(id);
  const el = (tag, cls = '', text = '') => { const e = doc.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  const load = () => { try { return JSON.parse(win.localStorage.getItem(STORE)) || {}; } catch (_) { return {}; } };
  const save = () => { try { win.localStorage.setItem(STORE, JSON.stringify({ on: lab.on, changed: lab.changed, live: lab.live })); } catch (_) {} };

  const saved = load();
  const lab = {
    on: !!saved.on, open: false, running: false, tab: 'tune',
    live: saved.live ?? true,        // the live numbers show
    changed: clean(saved.changed),   // { id: value } that differ from the game's own
    rules: {},                       // unlimitedFuel, indestructible: set over the level's own
    go: { cfg: 0, body: 'earth', place: 'orbit', alt: 500 },
    entry: { cfg: 0, body: 'earth', from: 0, low: 200, chute: 0 },
    // Nothing moves while the panel is open, unless asked to.
    get paused() { return lab.on && lab.open && !lab.running; },
    prepare(f) { if (lab.on) { tuneAir(f, lab.changed); f.rules = { ...f.level.rules, ...lab.rules }; } },
    turn(on) {
      lab.on = on; lab.open = on; lab.running = false;
      if (!on) lab.rules = {};
      tune(on ? lab.changed : {}); if (app.flight) { tuneAir(app.flight, on ? lab.changed : {}); app.flight.rules = { ...app.flight.level.rules, ...lab.rules }; }
      save(); show();
    },
    update() { if (lab.on && lab.live && !app.menuOpen) showLive(app.flight); },
  };
  tune(lab.on ? lab.changed : {});

  const changedNow = () => { tune(lab.changed); tuneAir(app.flight, lab.changed); save(); };
  function set(p, v) {
    v = Math.min(p.max, Math.max(p.min, +v.toFixed(3)));
    if (Math.abs(v - p.base) < 1e-6) delete lab.changed[p.id]; else lab.changed[p.id] = v;
    changedNow();
  }

  // ---------- pieces ----------
  const button = (text, onTap, cls = '') => { const b = el('div', 'labBtn ' + cls, text); b.addEventListener('click', () => onTap(b)); return b; };
  // A row of choices, one lit.
  function choices(options, value, onPick) {
    const row = el('div', 'labChoices');
    for (const [key, name] of options) row.append(button(name, () => onPick(key), key === value ? 'on' : ''));
    return row;
  }
  // A name, its value, and a slider with a button at each end for single steps.
  function slider({ label, unit = '', min, max, step, base }, get, onSet) {
    const row = el('div', 'labRow'), head = el('div', 'labHead'), name = el('span', '', label), val = el('span', 'labVal'), line = el('div', 'labLine');
    const range = el('input'); range.type = 'range'; range.min = min; range.max = max; range.step = step;
    const paint = () => {
      const v = get(), moved = base !== undefined && Math.abs(v - base) > 1e-6;
      range.value = v; val.textContent = `${+v.toFixed(2)} ${unit}` + (moved ? ` (was ${+base.toFixed(2)})` : '');
      val.className = 'labVal' + (moved ? ' moved' : '');
    };
    const put = v => { onSet(Math.min(max, Math.max(min, v))); paint(); };
    range.addEventListener('input', () => put(+range.value));
    if (base !== undefined) val.addEventListener('click', () => put(base));   // tap the value: back to the game's own
    head.append(name, val); line.append(button('−', () => put(get() - step), 'step'), range, button('+', () => put(get() + step), 'step'));
    row.append(head, line); paint();
    return row;
  }
  const title = text => el('div', 'labTitle', text);

  // ---------- tabs ----------
  const openGroups = new Set();
  function tuneTab(body) {
    body.append(el('div', 'labNote', 'Changes count at once, in every mission, until you reset them or turn the lab off. Tap an orange value to put it back.'));
    const vehicle = app.flight.vehicle, groups = new Map();
    for (const p of PARAMS) if (!p.vehicle || p.vehicle === vehicle) groups.set(p.group, [...(groups.get(p.group) || []), p]);
    for (const [name, params] of groups) {
      const n = params.filter(p => p.id in lab.changed).length, isOpen = openGroups.has(name);
      body.append(button((isOpen ? '▾ ' : '▸ ') + name + (n ? `  · ${n} changed` : ''), () => { isOpen ? openGroups.delete(name) : openGroups.add(name); show(); }, 'group'));
      if (isOpen) for (const p of params) body.append(slider(p, () => lab.changed[p.id] ?? p.base, v => set(p, v)));
    }
    const row = el('div', 'labChoices');
    row.append(button('Copy my changes', b => {
      const text = describe(lab.changed) || 'Nothing changed.';
      const shown = () => { const t = el('textarea', 'labText'); t.value = text; t.readOnly = true; row.append(t); };
      try { win.navigator.clipboard.writeText(text).then(() => { b.textContent = 'Copied'; }, shown); } catch (_) { shown(); }
    }), button('Reset all', () => { lab.changed = {}; changedNow(); show(); }));
    body.append(row);
  }

  const crafts = () => app.flight.vehicle.configs.map((c, i) => [i, c.name ?? NAMES[c.id] ?? c.id]).filter(([i]) => app.flight.vehicle.configs[i].id !== 'station');
  // Which mission's craft and worlds to use. A lab flight is always the main mission of its kind.
  function vehicleRow(body) {
    const now = app.level.vehicle === mars.vehicle ? 'mars' : 'apollo';
    body.append(title('Ship'), choices([['apollo', 'Saturn V'], ['mars', 'Mars ship']], now, k => {
      if (k === now) return;
      app.start(k === 'mars' ? mars : apollo); app.inProgress = true;
      for (const o of [lab.go, lab.entry]) { o.cfg = 0; o.body = 'earth'; o.from = 0; }
      show();
    }));
  }
  const fly = f => { app.takeOver(f); lab.open = false; lab.running = false; show(); };

  function goTab(body) {
    const g = lab.go, sys = app.flight.system, bodies = sys.bodies.filter(b => b.id !== 'sun');
    if (!bodies.some(b => b.id === g.body)) g.body = 'earth';
    vehicleRow(body);
    body.append(title('Craft'), choices(crafts(), g.cfg, k => { g.cfg = k; show(); }));
    body.append(title('Where'), choices(bodies.map(b => [b.id, b.name]), g.body, k => { g.body = k; show(); }));
    const places = Object.entries(PLACES).filter(([k]) => k !== 'dock' || (app.level.waiting.home === g.body && app.level.waiting.configs.includes(g.cfg)));
    if (!places.some(([k]) => k === g.place)) g.place = 'orbit';
    body.append(choices(places, g.place, k => { g.place = k; show(); }));
    if (g.place === 'orbit' || g.place === 'drop') body.append(slider({ label: 'Height', unit: 'm', min: 10, max: 3000, step: 10 }, () => g.alt, v => { g.alt = v; }));
    body.append(button('Go there', () => fly(teleport(app.level, lab.prepare, g)), 'main'));
    body.append(title('This flight'));
    const f = app.flight, rule = (key, name) => button(name, () => { lab.rules[key] = !f.rules[key]; f.rules = { ...f.rules, ...lab.rules }; show(); }, f.rules[key] ? 'on' : '');
    const row = el('div', 'labChoices');
    row.append(rule('unlimitedFuel', 'Endless fuel'), rule('indestructible', 'Unbreakable'),
      button('Fill the tanks', b => { f.fuel = f.fuel.map(() => 1); b.textContent = 'Filled'; }),
      button('Cool down', b => { f.ship.heatH = 0; b.textContent = 'Cooled'; }));
    body.append(row);
  }

  function entryTab(body) {
    const e = lab.entry, sys = app.flight.system;
    const bodies = Object.keys(ENTRIES).filter(id => sys.bodies.some(b => b.id === id));
    if (!bodies.includes(e.body)) { e.body = 'earth'; e.from = 0; }
    vehicleRow(body);
    body.append(title('Craft'), choices(crafts(), e.cfg, k => { e.cfg = k; show(); }));
    if (bodies.length > 1) body.append(title('Planet'), choices(bodies.map(id => [id, sys.body(id).name]), e.body, k => { e.body = k; e.from = 0; show(); }));
    body.append(title('Coming from'), choices(ENTRIES[e.body].map((o, i) => [i, o.name]), e.from, k => { e.from = k; show(); }));
    const top = Math.round(sys.body(e.body).atmosphere.height);
    e.low = Math.min(e.low, top - 5);
    body.append(slider({ label: 'Lowest point aimed at', unit: 'm', min: -100, max: top - 5, step: 5 }, () => e.low, v => { e.low = v; }));
    if (app.flight.vehicle.configs[e.cfg].chute) body.append(slider({ label: 'Simulation opens the chute at (0 = never)', unit: 'm', min: 0, max: 400, step: 10 }, () => e.chute, v => { e.chute = v; }));
    const result = el('div', 'labResult'), row = el('div', 'labChoices');
    const run = low => simulate(app.level, lab.prepare, { ...e, low }, e.chute);
    row.append(
      button('Simulate', () => { result.replaceChildren(); showRun(result, run(e.low)); }, 'main'),
      button('Compare depths', () => { result.replaceChildren(); showSweep(result, top, run); }),
      button('Fly it', () => fly(startEntry(app.level, lab.prepare, e))));
    body.append(row, result);
  }

  // ---------- results ----------
  function showRun(box, r) {
    box.append(el('div', 'labEnd ' + r.kind, r.end),
      el('div', 'labNote', `Peak heat ${Math.round(r.heat * 100)}% (${Math.round(r.temp - 273)} °C) · peak braking ${r.g.toFixed(1)} g · ${(r.track.at(-1)?.t ?? 0).toFixed(0)} s`));
    const c = el('canvas', 'labChart'), W = 340, H = 150; c.width = W * 2; c.height = H * 2;
    const x = c.getContext('2d'); x.scale(2, 2);
    const T = r.track.at(-1)?.t || 1, L = 6, B = H - 18, tall = B - 8;
    x.strokeStyle = 'rgba(255,255,255,.15)'; x.lineWidth = 1; x.font = '10px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,.6)';
    for (const k of [0, 0.5, 1]) { x.beginPath(); x.moveTo(L, B - k * tall); x.lineTo(W - L, B - k * tall); x.stroke(); }
    x.fillText('0 s', L, H - 5); x.fillText(T.toFixed(0) + ' s', W - L - 26, H - 5);
    const max = { heat: 1, v: Math.max(...r.track.map(p => p.v), 1), h: Math.max(...r.track.map(p => p.h), 1) };
    for (const key of ['h', 'v', 'heat']) {
      x.strokeStyle = COLORS[key]; x.lineWidth = 2; x.beginPath();
      r.track.forEach((p, i) => { const px = L + p.t / T * (W - 2 * L), py = B - Math.max(0, p[key]) / max[key] * tall; if (i) x.lineTo(px, py); else x.moveTo(px, py); });
      x.stroke();
    }
    const legend = el('div', 'labLegend');
    for (const [key, text] of [['heat', 'Heat (top = 100%)'], ['v', `Speed (top = ${max.v.toFixed(0)} m/s)`], ['h', `Height (top = ${max.h.toFixed(0)} m)`]]) { const s = el('span', '', '● ' + text); s.style.color = COLORS[key]; legend.append(s); }
    box.append(c, legend);
  }
  function showSweep(box, top, run) {
    const step = Math.ceil(top / 9 / 10) * 10;
    for (let low = Math.floor((top - 10) / step) * step; low >= 0; low -= step) {
      const r = run(low), line = el('div', 'labSweep'), bar = el('div', 'labBar'), fill = el('i');
      fill.style.width = Math.round(Math.min(1, r.heat) * 100) + '%'; bar.append(fill);
      line.append(el('span', '', low + ' m'), bar, el('span', '', Math.round(r.heat * 100) + '%'), el('span', 'labEnd ' + r.kind,
        r.kind === 'burned' ? 'burns up' : r.kind === 'down' ? 'comes down' : r.kind === 'air' ? 'still in the air' : `−${r.lost.toFixed(1)} m/s${r.captured ? ', orbit' : ''}`));
      line.addEventListener('click', () => { lab.entry.low = low; show(); });
      box.append(line);
    }
    box.append(el('div', 'labNote', 'The bar is peak heat. Tap a line to aim there.'));
  }

  // ---------- the live numbers ----------
  let nextLive = 0;
  function showLive(f) {
    const now = Date.now();
    if (now < nextLive) return;
    nextLive = now + 150;
    const s = f.ship, near = f.system.at(f.t).near(s.x, s.y), x = s.x - near.x, y = s.y - near.y, r = Math.hypot(x, y);
    const up = ((s.vx - near.vx) * x + (s.vy - near.vy) * y) / r, v = Math.hypot(s.vx - near.vx, s.vy - near.vy), side = Math.sqrt(Math.max(0, v * v - up * up));
    const T = f.vehicle.tanks[shipConfig(f).tank], push = f.burning && T ? engine(T, f.fuel[shipConfig(f).tank]).push * f.throttle / G0 : 0;
    const at = f.pred?.at[near.id], h = p => p ? Math.round(p.r - near.radius) + ' m' : '–', { rho } = airAt(f.system, s.x, s.y);
    $('labLive').textContent = [
      `up ${up.toFixed(1)}  side ${side.toFixed(1)} m/s`,
      `centre ${(r - near.radius).toFixed(0)} m  bottom ${(r - near.radius - shipHalf(f)).toFixed(0)} m`,
      `air ${(rho * 100).toPrecision(2)}%  drag ${airG(f).toFixed(2)} g`,
      `engine ${push.toFixed(2)} g  skin ${Math.round(f.temp - 273)} °C`,
      `high ${h(at?.ap)}  low ${h(at?.pe)}`,
    ].join('\n');
  }

  // ---------- the panel ----------
  function show() {
    const panel = $('lab');
    $('labBtn').style.display = lab.on ? '' : 'none';
    $('labLive').style.display = lab.on && lab.live && !lab.open ? '' : 'none';
    panel.style.display = lab.on && lab.open ? '' : 'none';
    if (!lab.on || !lab.open) return;
    const old = $('labBody').scrollTop || 0, head = el('div', 'labTop'), body = $('labBody');
    head.append(choices(Object.entries(TABS), lab.tab, k => { lab.tab = k; show(); $('labBody').scrollTop = 0; }), button('✕', () => { lab.open = false; show(); }, 'step'));
    $('labHead').replaceChildren(head);
    body.replaceChildren();
    ({ tune: tuneTab, go: goTab, entry: entryTab })[lab.tab](body);
    const foot = el('div', 'labChoices foot');
    foot.append(button(lab.running ? 'Game running' : 'Game paused', () => { lab.running = !lab.running; show(); }, lab.running ? 'on' : ''),
      button('Live numbers', () => { lab.live = !lab.live; save(); show(); }, lab.live ? 'on' : ''),
      button('Turn the lab off', () => lab.turn(false)));
    body.append(foot);
    body.scrollTop = old;
  }
  $('labBtn').addEventListener('click', () => { lab.open = !lab.open; lab.running = false; show(); });
  lab.show = show;
  return lab;
}

const NAMES = {
  stack: 'Whole ship', s2: 'Stage 2 up', s3: 'Stage 3 up', 'csm-lm': 'Module + lander', lm: 'Lander', 'lm-ascent': 'Lander top',
  csm: 'Service + capsule', cm: 'Capsule', tug: 'Tug + capsule', entry: 'Lander in shield', lander: 'Lander', ascent: 'Lander top',
};
