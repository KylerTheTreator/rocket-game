// The docking with the waiting tug and command module in orbit round Mars, played out by itself
// once the ascent vehicle is close enough and slow enough. 3 s to swing round and close nose to
// nose, a pause while the crew move across, then the ascent vehicle is cast off and the tug is the
// craft you fly. (Undocked too early? The lander can come back too: still in its heat shield it
// stays on the tug, whole again; without the shield it can't enter the air any more, so it is cast
// off.) The same scene as Apollo's (src/levels/apollo/scenes.js), for this ship.
import { ctx, SX, SY } from '../../render/view.js';
import { wrapAngle } from '../../lib/math.js';
import { closeUp } from '../../engine/camera.js';
import { addDebris, flash, shipHalf, removeCraft } from '../../engine/flight.js';
import { CFG, ARES } from '../../vehicles/ares.js';

export const DOCK_LEN = 3;   // seconds to close up

export function startDocking(f, tug) {
  const ship = f.ship;
  f.m.dock = { t: 0, pinched: false, zoom0: f.cam.zoom, ox: ship.x - tug.x, oy: ship.y - tug.y, a0: ship.ang, latched: false };
}

export function updateDocking(f, tug, dt) {
  const ship = f.ship, dock = f.m.dock;
  dock.t += dt;
  closeUp(f, dock, dt, 7);
  let k = Math.min(1, dock.t / DOCK_LEN); k = k * k * (3 - 2 * k);
  const cx = Math.cos(tug.ang), cy = Math.sin(tug.ang), off = tug.half + shipHalf(f);
  const turnBy = wrapAngle(tug.ang + Math.PI - dock.a0);
  Object.assign(ship, { x: tug.x + dock.ox + (cx * off - dock.ox) * k, y: tug.y + dock.oy + (cy * off - dock.oy) * k,
                        vx: tug.vx, vy: tug.vy, ang: dock.a0 + turnBy * k, landed: null });
  if (!dock.latched && dock.t >= DOCK_LEN) { dock.latched = true; flash(f, ship.cfg === CFG.ENTRY ? 'Docked. The lander is back on the tug.' : 'Docked. Time to go home.'); }
  if (dock.t >= DOCK_LEN + 1.8) {
    const whole = ship.cfg === CFG.ENTRY, cfg = whole ? CFG.STACK : tug.cfg;
    if (!whole) addDebris(f, ship.cfg === CFG.ASCENT ? 'ASCENT' : 'LANDER', 2 * shipHalf(f), ship.x, ship.y, null);
    const ahead = ARES.configs[cfg].len / 2 - tug.half;   // the middle of the craft moves forward if it got longer
    Object.assign(ship, { x: tug.x + cx * ahead, y: tug.y + cy * ahead, vx: tug.vx, vy: tug.vy, ang: tug.ang, cfg, landed: null, chute: 0 });
    if (!dock.pinched && f.cam.zoom > dock.zoom0) f.cam.zoomBack = dock.zoom0;
    removeCraft(f, tug);
    f.pred = null; f.m.dock = null;
  }
}

// A ring flashes at the joint as the two lock together.
export function drawDockingFlash(f, tug) {
  const dock = f.m.dock, s = f.cam.s;
  if (!dock || !dock.latched || dock.t >= DOCK_LEN + 0.8) return;
  const k = (dock.t - DOCK_LEN) / 0.8;
  ctx.strokeStyle = 'rgba(141,240,168,' + (1 - k).toFixed(3) + ')'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(SX(tug.x + Math.cos(tug.ang) * tug.half), SY(tug.y + Math.sin(tug.ang) * tug.half), (2 + 8 * k) * s, 0, 2 * Math.PI); ctx.stroke();
}
