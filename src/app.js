// The game as a whole: the page, the level being played, and moving and drawing it each frame.
// Takes the document and window, so it can also run outside a browser (see tests/).
import { createFlight, update } from './engine/flight.js';
import { viewport } from './engine/camera.js';
import { setContext, setSize } from './render/view.js';
import { drawScene } from './render/scene.js';
import { attachControls, createButtonSync } from './ui/controls.js';
import { buildMenu } from './ui/menu.js';
import { LEVELS } from './levels/index.js';

export function createApp(doc, win) {
  const canvas = doc.getElementById('c'), top = doc.getElementById('top');
  const ctx = canvas.getContext('2d');
  setContext(ctx);

  const app = {
    level: null,
    flight: null,
    input: { left: false, right: false, thrust: false },
    menuOpen: true,
    // Start a level from the beginning.
    start(level) { app.level = level; app.flight = createFlight(level); },
    restart() { app.start(app.level); },
    setMenu(open) {
      app.menuOpen = open;
      doc.body.classList.toggle('menu', open);
      const input = app.input;
      input.left = input.right = input.thrust = false;
    },
    // Move on by dt seconds of real time. Nothing moves while the menu is open.
    step(dt) { if (!app.menuOpen) update(app.flight, app.input, dt); },
    render() { syncButtons(app.flight); drawScene(app.flight, top.getBoundingClientRect()); },
  };
  const syncButtons = createButtonSync(doc);

  // The canvas matches the screen's real pixels; drawing is in CSS pixels.
  function resize() {
    const dpr = Math.min(win.devicePixelRatio || 1, 3);
    const w = win.innerWidth, h = win.innerHeight;
    setSize(w, h); viewport.w = w; viewport.h = h;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  win.addEventListener('resize', resize);
  resize();

  attachControls(app, doc, win);
  buildMenu(doc, LEVELS, level => { app.start(level); app.setMenu(false); });
  app.start(LEVELS[0]);   // shown behind the menu
  return app;
}
