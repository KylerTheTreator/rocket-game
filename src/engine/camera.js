// The camera. In follow mode it rides with the craft, offset by however far the player has
// dragged it (ox, oy). In free mode it rides with the focus (a body, or another craft such as
// the waiting command module), at fx, fy from it. Close to the ground it turns so that down is
// down. Zoom is the player's, except that cutscenes move in close.
import { wrapAngle } from '../lib/math.js';

// The size of the screen in CSS pixels, set by the page.
export const viewport = { w: 0, h: 0 };

const pixelsPerMetre = zoom => Math.min(viewport.w, viewport.h) / 2 / 300 * zoom;

export function createCamera(focus) {
  return {
    x: 0, y: 0, s: 1,           // centre of the view (metres) and its scale (pixels per metre)
    zoom: 1, zoomBack: 0,       // the player's zoom, and a zoom to ease back to after a cutscene
    free: false, fx: 0, fy: 0, ox: 0, oy: 0,
    rot: 0, ground: false,      // the view's turn, and whether it is turning to the ground
    focus, focusHome: focus,    // what the view centres on in free mode; focusHome: a craft's body
    offCentre: false,           // the view is not on the craft (the Recenter button shows)
  };
}

const findCraft = (f, id) => f.craft.find(c => c.id === id);

// The thing in focus: a body, or a craft (when a craft in focus is gone, the body it was near).
export function focusTarget(f) {
  const cam = f.cam;
  f.system.at(f.t);
  return f.system.body(cam.focus) || findCraft(f, cam.focus) || f.system.body(cam.focusHome);
}
// The body whose view paths are drawn in: the focus, or the body a focused craft is near.
export function pathFrame(f) {
  const b = f.system.body(f.cam.focus);
  return b || f.system.body(f.cam.focusHome);
}
export const focusName = f => 'Focus: ' + (focusTarget(f).name);

export function setCamFree(f, free) {
  const cam = f.cam;
  cam.free = free;
  if (free) { const o = focusTarget(f); cam.fx = f.ship.x + cam.ox - o.x; cam.fy = f.ship.y + cam.oy - o.y; }
  cam.ox = cam.oy = 0;
}

export function setFocus(f, id) {
  const cam = f.cam;
  if (!f.system.body(id) && !findCraft(f, id)) id = cam.focusHome;
  const a = focusTarget(f);
  cam.focus = id;
  const craft = findCraft(f, id);
  if (craft) cam.focusHome = craft.home;
  const b = focusTarget(f);
  cam.fx += a.x - b.x; cam.fy += a.y - b.y;   // keep the view where it is
  if (craft) { if (!cam.free) setCamFree(f, true); cam.fx = cam.fy = 0; }   // a craft: centre on it
}

// The zoom (see createCamera) that puts about `extent` metres between the middle of the screen
// and its nearest edge.
const zoomForExtent = extent => 300 / extent;

// The zoom that shows all of a body's neighbourhood: the whole system for the primary, a
// satellite's sphere of influence for a satellite.
export function fitZoom(f, body) {
  const sys = f.system;
  if (body === sys.primary) return zoomForExtent(1.15 * Math.max(body.radius, ...sys.satellites.filter(b => b.parent === body).map(b => b.orbit.distance)));
  return zoomForExtent(1.1 * Math.max(body.soi, 4 * body.radius));
}
// The zoom that shows the ship and the body it is near, for flying.
export function followZoom(f) {
  const sys = f.system.at(f.t), near = sys.near(f.ship.x, f.ship.y);
  return zoomForExtent(2.5 * Math.hypot(f.ship.x - near.x, f.ship.y - near.y) + 100);
}

// Earth, the Moon, then any other craft, round and round. A level with fitFocus (a whole solar
// system is too big for one zoom) also shows a body's neighbourhood when it takes the focus.
export function nextFocus(f) {
  const ids = [...f.system.bodies.map(b => b.id), ...f.craft.filter(c => c.marker !== false).map(c => c.id)];
  setFocus(f, ids[(ids.indexOf(f.cam.focus) + 1) % ids.length]);
  const body = f.level.fitFocus && f.system.body(f.cam.focus);
  if (body) {
    if (!f.cam.free) setCamFree(f, true);
    f.cam.fx = f.cam.fy = 0;
    f.cam.zoomBack = fitZoom(f, body);
  }
}

export function recenter(f) {
  if (f.cam.free) setCamFree(f, false);
  f.cam.ox = f.cam.oy = 0;
  if (f.level.fitFocus) f.cam.zoomBack = followZoom(f);
}

// Drag by (dx, dy) screen pixels.
export function pan(f, dx, dy) {
  const cam = f.cam, c = Math.cos(cam.rot), sn = Math.sin(cam.rot);
  const wx = (dx * c + dy * sn) / cam.s, wy = (dy * c - dx * sn) / cam.s;
  if (cam.free) { cam.fx -= wx; cam.fy += wy; }
  else { cam.ox -= wx; cam.oy += wy; }
}

export function zoomBy(f, k) {
  f.cam.zoom = Math.max(f.level.zoomMin ?? 0.012, Math.min(24, f.cam.zoom * k));
  f.cam.zoomBack = 0;
  f.level.onPlayerZoom?.(f);   // the player's own zoom wins over a cutscene's close-up
}

// A cutscene moves the view in close (to px pixels per metre) over its first two seconds,
// unless the player is in free mode or has zoomed (scene.pinched).
export function closeUp(f, scene, dt, px) {
  const cam = f.cam, want = px / pixelsPerMetre(1);
  if (!cam.free && !scene.pinched && scene.t < 2 && cam.zoom < want) cam.zoom *= Math.pow(want / cam.zoom, Math.min(1, 4 * dt));
}

export function updateCamera(f, dt, half) {
  const { cam, ship, system: sys } = f;
  sys.at(f.t);
  // A focused craft that has gone (docked): back to following, looking at its body.
  if (!sys.body(cam.focus) && !findCraft(f, cam.focus)) { setCamFree(f, false); setFocus(f, cam.focusHome); }
  if (cam.free) { const o = focusTarget(f); cam.x = cam.fx + o.x; cam.y = cam.fy + o.y; }
  else { cam.x = ship.x + cam.ox; cam.y = ship.y + cam.oy; }
  cam.offCentre = cam.free || Math.hypot(cam.ox, cam.oy) * cam.s > 4;
  // Close to the ground (in follow mode), turn the view so that down is down. It switches on
  // below 150 m and off above 250 m, and eases between the two.
  const b = sys.near(ship.x, ship.y), gx = ship.x - b.x, gy = ship.y - b.y;
  const alt = Math.hypot(gx, gy) - b.radius - half;
  if (alt < 150) cam.ground = true; else if (alt > 250) cam.ground = false;
  const want = cam.ground && !cam.free ? Math.atan2(gy, gx) - Math.PI / 2 : 0;
  const diff = wrapAngle(want - cam.rot);
  cam.rot += diff * Math.min(1, 3 * dt);
  cam.rot = wrapAngle(cam.rot);
  if (cam.zoomBack) {
    cam.zoom *= Math.pow(cam.zoomBack / cam.zoom, Math.min(1, 3 * dt));
    if (Math.abs(cam.zoom / cam.zoomBack - 1) < 0.01) { cam.zoom = cam.zoomBack; cam.zoomBack = 0; }
  }
  cam.s = pixelsPerMetre(cam.zoom);
}
