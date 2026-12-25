// The game as a whole: the page, the level being played, and moving and drawing it each frame.
// Takes the document and window, so it can also run outside a browser (see tests/).
import { createFlight, update, shipHalf } from './engine/flight.js';
import { viewport, updateCamera } from './engine/camera.js';
import { setContext, setSize } from './render/view.js';
import { drawScene } from './render/scene.js';
import { attachControls, createButtonSync } from './ui/controls.js';
import { createLab } from './ui/lab.js';
import { buildMenu, attachResume } from './ui/menu.js';
import { LEVELS } from './levels/index.js';
import { MINIGAMES } from './minigames/index.js';

export function createApp(doc, win) {
  const canvas = doc.getElementById('c'), top = doc.getElementById('top');
  const ctx = canvas.getContext('2d');
  setContext(ctx);

  const app = {
    level: null,
    flight: null,
    input: { left: false, right: false, thrust: false, throttle: 1 },   // throttle: the share of full push
    menuOpen: true,
    inProgress: false,   // a mission has been started, so the menu offers Continue and Restart
    // A minigame takes over the screen while it runs, and the flight waits. { def, g, onDone }
    minigame: null,
    mgInput: { pressed: false, held: false },
    // Start a level from the beginning.
    start(level) { app.minigame = null; app.setBody(); app.input.throttle = 1; app.level = level; app.flight = createFlight(level); app.lab?.prepare(app.flight); },
    takeOver(flight) { app.flight = flight; app.input.throttle = 1; app.inProgress = true; },   // carry on with a flight made elsewhere (the test lab)
    restart() { app.start(app.level); },
    setMenu(open) {
      app.menuOpen = open;
      doc.body.classList.toggle('menu', open);
      if (open) syncResume();
      const input = app.input;
      input.left = input.right = input.thrust = false;
    },
    // Run a minigame (see src/minigames/README.md). onDone(result) is called when it ends with a
    // result; without it the minigame was started from the menu and ends back there.
    startMinigame(def, onDone) {
      app.minigame = { def, g: def.create({ makeCanvas }), onDone: onDone || null };
      app.mgInput.pressed = app.mgInput.held = false;
      app.setBody();
    },
    endMinigame(result) {
      const { onDone } = app.minigame;
      app.minigame = null; app.setBody();
      if (onDone) { app.fade = 1; onDone(result); } else app.setMenu(true);
    },
    exitMinigame() { if (app.minigame && !app.minigame.onDone) app.endMinigame(null); },
    // The page's look follows what is running (the flight's buttons hide during a minigame).
    setBody() {
      doc.body.classList.toggle('minigame', !!app.minigame);
      doc.body.classList.toggle('standalone', !!app.minigame && !app.minigame.onDone);
    },
    fade: 0,   // black over the flight, easing away: the way back from a minigame
    // Move on by dt seconds of real time. Nothing moves while the menu is open.
    step(dt) {
      if (app.menuOpen) return;
      const mg = app.minigame;
      if (mg) {
        mg.def.update(mg.g, dt, app.mgInput);
        app.mgInput.pressed = false;
        const result = mg.def.result(mg.g);
        if (result) app.endMinigame(result);
        return;
      }
      if (app.lab.paused) { updateCamera(app.flight, dt, shipHalf(app.flight)); return; }   // looking around still works
      update(app.flight, app.input, dt);
      app.fade = Math.max(0, app.fade - dt * 2);
      // A level can ask for a minigame, e.g. after a Moon walk.
      const ask = app.level.minigame && app.level.minigame(app.flight);
      if (ask) app.startMinigame(MINIGAMES.find(m => m.id === ask.id), result => app.level.onMinigameDone?.(app.flight, result));
    },
    render() {
      const mg = app.minigame;
      if (mg) { mg.def.draw(mg.g, ctx, win.innerWidth, win.innerHeight); return; }
      syncButtons(app.flight, app.input.throttle); drawScene(app.flight, top.getBoundingClientRect()); app.lab.update();
      if (app.fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, app.fade)})`; ctx.fillRect(0, 0, win.innerWidth, win.innerHeight); }
    },
  };
  const makeCanvas = (w, h) => { const e = doc.createElement('canvas'); e.width = w; e.height = h; return e; };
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

  app.lab = createLab(app, doc, win);
  attachControls(app, doc, win);
  const syncResume = attachResume(doc, app);
  buildMenu(doc, LEVELS, level => { app.start(level); app.inProgress = true; app.setMenu(false); },
            MINIGAMES, def => { app.startMinigame(def); app.setMenu(false); },
            () => { app.exitMinigame(); app.inProgress = true; app.setMenu(false); app.lab.turn(true); });
  app.start(LEVELS[0]);   // shown behind the menu
  app.lab.show();
  return app;
}
