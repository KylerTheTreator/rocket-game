// The player's controls: the on-screen buttons, the keyboard, and dragging, pinching and the
// scroll wheel on the canvas. Also keeps the buttons showing the state of the flight.
import { setWarp, openChute, tryDocking, dockingChance, shipConfig } from '../engine/flight.js';
import { setCamFree, nextFocus, recenter, pan, zoomBy, focusName } from '../engine/camera.js';
import { airAt } from '../engine/physics.js';

const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
               ArrowUp: 'thrust', w: 'thrust', W: 'thrust', ' ': 'thrust' };

// The engine-power slider: from MIN_THROTTLE (engines cannot run at a trickle) to 1, in steps.
const MIN_THROTTLE = 0.1, THROTTLE_STEP = 0.05, SLIDER_END = 10;   // px at each end that count as all the way
const setThrottle = (input, v) => { input.throttle = Math.min(1, Math.max(MIN_THROTTLE, Math.round(v / THROTTLE_STEP) * THROTTLE_STEP)); };

export function attachControls(app, doc, win) {
  const $ = id => doc.getElementById(id);
  const canvas = $('c'), input = app.input;
  const actions = {
    warpUp: f => setWarp(f, f.warp + 1),        // no wrap-around at either end
    warpDown: f => setWarp(f, f.warp - 1),
    cam: f => setCamFree(f, !f.cam.free),
    focus: f => nextFocus(f),
    recenter: f => recenter(f),
    stage: f => f.level.stage(f),
    dock: f => tryDocking(f),
    chute: f => openChute(f),
    menu: () => app.setMenu(true),
    mgExit: () => app.exitMinigame(),
  };
  const act = name => actions[name](app.flight);

  // Held buttons: on while pressed.
  for (const id of ['left', 'right', 'thrust']) {
    const el = $(id);
    const down = e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} input[id] = true; el.classList.add('on'); };
    const up = () => { input[id] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }
  // The slider sets the power only; the thrust button fires the engine. It follows the finger, also outside it.
  const slider = $('throttle');
  let sliding = null;
  const slide = e => {
    const r = slider.getBoundingClientRect();
    setThrottle(input, (e.clientX - r.left - SLIDER_END) / (r.right - r.left - 2 * SLIDER_END));
  };
  slider.addEventListener('pointerdown', e => { e.preventDefault(); try { slider.setPointerCapture(e.pointerId); } catch (_) {} sliding = e.pointerId; slide(e); });
  slider.addEventListener('pointermove', e => { if (e.pointerId === sliding) slide(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) slider.addEventListener(ev, e => { if (e.pointerId === sliding) sliding = null; });
  // Tapped buttons: act as soon as they are touched.
  const TAPS = { warpUp: 'warpUp', warpDown: 'warpDown', cam: 'cam', focus: 'focus', recenter: 'recenter',
                 menuBtn: 'menu', stage: 'stage', dock: 'dock', chute: 'chute', mgExit: 'mgExit' };
  for (const [id, name] of Object.entries(TAPS)) $(id).addEventListener('pointerdown', e => { e.preventDefault(); act(name); });

  // In a minigame the whole screen is one button (tap or Space), and the flight's controls are off.
  const mgDown = () => { app.mgInput.pressed = true; app.mgInput.held = true; };
  const mgUp = () => { app.mgInput.held = false; };

  win.addEventListener('keydown', e => {
    if (app.menuOpen || /^(INPUT|TEXTAREA)$/.test(e.target?.tagName)) return;
    if (app.minigame) {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { if (!e.repeat) mgDown(); e.preventDefault(); }
      return;
    }
    if (KEYS[e.key]) { input[KEYS[e.key]] = true; e.preventDefault(); return; }
    if (e.key === '.') act('warpUp');
    else if (e.key === ',') act('warpDown');
    else if (e.key === ']') setThrottle(input, input.throttle + THROTTLE_STEP);
    else if (e.key === '[') setThrottle(input, input.throttle - THROTTLE_STEP);
    else if (e.repeat) return;
    else if (e.key === 'Enter' || e.key === 'x' || e.key === 'X') act('stage');
    else if (e.key === 'k' || e.key === 'K') act('dock');
    else if (e.key === 'p' || e.key === 'P') act('chute');
    else if (e.key === 'f' || e.key === 'F') act('cam');
    else if (e.key === 'm' || e.key === 'M') act('focus');
    else if (e.key === 'c' || e.key === 'C') act('recenter');
  });
  win.addEventListener('keyup', e => { if (KEYS[e.key]) input[KEYS[e.key]] = false; if (app.minigame) mgUp(); });
  win.addEventListener('blur', () => { input.left = input.right = input.thrust = false; });

  // Zoom with the scroll wheel or a two-finger pinch. Drag to pan: in follow mode the view keeps
  // the dragged offset and moves along with the craft, until Recenter.
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (app.minigame) return;
    zoomBy(app.flight, Math.exp(-(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * 0.0015));
  }, { passive: false });
  const touches = new Map();
  let pinchDist = 0;
  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    if (app.minigame) { mgDown(); return; }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinchDist = 0;
  });
  canvas.addEventListener('pointermove', e => {
    const p = touches.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (touches.size === 1) pan(app.flight, dx, dy);
    else if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && d > 0) zoomBy(app.flight, d / pinchDist);
      pinchDist = d;
    }
  });
  const endTouch = e => { touches.delete(e.pointerId); pinchDist = 0; mgUp(); };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);
  doc.addEventListener('contextmenu', e => e.preventDefault());
  doc.addEventListener('gesturestart', e => e.preventDefault());
}

// Show the flight's state on the buttons. Only touches the page when something changed.
export function createButtonSync(doc) {
  const shown = {};
  const set = (id, key, value, apply) => {
    if (shown[id + key] === value) return;
    shown[id + key] = value;
    apply(doc.getElementById(id), value);
  };
  return (f, throttle) => {
    const power = Math.round(throttle * 100) + '%';
    set('throttleText', 'text', power, (el, t) => { el.textContent = t; });
    set('throttleFill', 'width', power, (el, w) => { el.style.width = w; });
    const ship = f.ship, cfg = shipConfig(f);
    const action = (ship.dead || f.done) ? '' : (f.level.stageLabel?.(f) ?? cfg.action);
    set('stage', 'text', action, (el, a) => { el.textContent = a || 'Stage'; el.classList.toggle('off', !a); });
    // Dock shows up inside the circle round a craft you can dock with, and lights up once slow enough.
    const dock = dockingChance(f);
    set('dock', 'shown', !!dock, (el, on) => { el.style.display = on ? '' : 'none'; });
    set('dock', 'text', dock ? (dock.speed < dock.limit ? dock.label : 'Too fast') : '', (el, t) => { el.textContent = t; el.classList.toggle('on', !!dock && t === dock.label); el.classList.toggle('off', t === 'Too fast'); });
    const chuteOk = !ship.dead && !f.done && !!cfg.chute && ship.chute === 0;
    set('chute', 'off', chuteOk, (el, ok) => el.classList.toggle('off', !ok));
    // Lit up while it is safe to open: in the air and slow enough.
    const lit = chuteOk && Math.hypot(f.air.vx, f.air.vy) < cfg.chute.maxSpeed && airAt(f.system.at(f.t), ship.x, ship.y).rho > 0;
    set('chute', 'on', lit, (el, on) => el.classList.toggle('on', on));
    set('warpLabel', 'html', f.warps[f.warp] + '&times;', (el, h) => { el.innerHTML = h; });
    set('cam', 'text', f.cam.free ? 'Cam: Free' : 'Cam: Follow', (el, t) => { el.textContent = t; });
    set('focus', 'text', focusName(f), (el, t) => { el.textContent = t; });
    set('recenter', 'shown', f.cam.offCentre, (el, on) => { el.style.display = on ? '' : 'none'; });
  };
}
