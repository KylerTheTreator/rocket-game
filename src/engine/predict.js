// Coast a craft forward with the engine off, to draw its path and find the points that matter.
//
// The result:
//   abs          the path as seen from the primary: [x0, y0, x1, y1, ...]
//   rel[id]      the same path as seen from each satellite, the view in which an orbit of
//                that satellite looks like an orbit
//   at[id]       for every body, as seen from that body:
//                  ap, pe     the first high and low points, { x, y, r }
//                  near       satellites only: the first closest pass, { x, y, r }
//                  impact     where the path meets the ground: { x, y } on screen-free world
//                             coordinates, plus rel[id] = { x, y } as seen from each satellite
//                  closed     the path goes once round this body without hitting anything
//   encounter    null, or { body, x, y }: where a satellite will be when the path first enters its pull
//   encounters   every such entry, in order, for when a path meets more than one (the Moon on
//                the way out, then Mars)
//   escape       the path leaves the system
//   minR, maxR   the closest and furthest the path gets from the primary
//
// The path starts in the frame of whichever body's pull dominates (the smallest sphere of
// influence it is in: the Moon's, not Earth's). Leaving a satellite's pull, it carries on in the
// frame of the body that satellite circles; leaving a planet's, it carries on round the primary
// once more, so the way home is drawn too.
import { rk4 } from './physics.js';

const MAX_STEPS = 8000;

export function predict(sys, s0, t0, k, half) {
  const s = { x: s0.x, y: s0.y, vx: s0.vx, vy: s0.vy };
  const P = sys.primary, sats = sys.satellites, n = sats.length;
  const gP = P.radius + half;
  let t = t0;
  sys.at(t);
  const r0 = Math.hypot(s.x, s.y);
  const res = { abs: [s.x, s.y], rel: {}, at: {}, encounter: null, encounters: [], escape: false, minR: r0, maxR: r0 };
  res.at[P.id] = { ap: null, pe: null, near: null, impact: null, closed: false };
  for (const m of sats) {
    res.rel[m.id] = [s.x - m.x, s.y - m.y];
    res.at[m.id] = { ap: null, pe: null, near: null, impact: null, closed: false };
  }
  // The satellite whose sphere of influence the ship is deepest in, or -1.
  let inside = -1;
  for (let j = 0, best = Infinity; j < n; j++) {
    if (sats[j].soi < best && Math.hypot(s.x - sats[j].x, s.y - sats[j].y) < sats[j].soi) { inside = j; best = sats[j].soi; }
  }
  let swept = 0, rising = null, leftSat = false;
  let prevAng = inside >= 0 ? Math.atan2(s.y - sats[inside].y, s.x - sats[inside].x) : Math.atan2(s.y, s.x);
  // Per satellite: where it was at the start of the step, how far we were from it, and whether
  // that distance was growing (to find the first closest pass).
  const pmx = new Array(n), pmy = new Array(n), dPrev = new Array(n), d2 = new Array(n), rx = new Array(n), ry = new Array(n);
  const nearRising = new Array(n).fill(null);
  const pushRel = () => { for (let j = 0; j < n; j++) res.rel[sats[j].id].push(rx[j], ry[j]); };

  for (let i = 0; i < MAX_STEPS; i++) {
    const px = s.x, py = s.y;
    const r = Math.hypot(px, py);
    let tStep = Math.sqrt(r * r * r / P.mu);
    for (let j = 0; j < n; j++) {
      const m = sats[j];
      pmx[j] = m.x; pmy[j] = m.y;
      const d = dPrev[j] = Math.hypot(px - m.x, py - m.y);
      tStep = Math.min(tStep, Math.sqrt(d * d * d / m.mu));
    }
    const dt = sys.predK * tStep;
    rk4(sys, s, dt, 0, 0, t, k, half);
    t += dt;
    sys.at(t);
    const r2 = Math.hypot(s.x, s.y);
    for (let j = 0; j < n; j++) { rx[j] = s.x - sats[j].x; ry[j] = s.y - sats[j].y; d2[j] = Math.hypot(rx[j], ry[j]); }
    if (r2 < res.minR) res.minR = r2;
    if (r2 > res.maxR) res.maxR = r2;
    // The first closest pass of each satellite, anywhere along the path.
    for (let j = 0; j < n; j++) {
      const growing = d2[j] > dPrev[j], ev = res.at[sats[j].id];
      if (nearRising[j] === false && growing && !ev.near) ev.near = { x: px - pmx[j], y: py - pmy[j], r: dPrev[j] };
      nearRising[j] = growing;
    }
    let ang;
    if (inside < 0) {
      const ev = res.at[P.id];
      if (r2 <= gP) {
        const imp = ev.impact = { x: s.x / r2 * gP, y: s.y / r2 * gP, rel: {} };
        for (const m of sats) imp.rel[m.id] = { x: imp.x - m.x, y: imp.y - m.y };
        res.abs.push(imp.x, imp.y);
        for (const m of sats) res.rel[m.id].push(imp.rel[m.id].x, imp.rel[m.id].y);
        res.minR = gP;
        break;
      }
      let j = -1;
      for (let jj = 0, best = Infinity; jj < n; jj++) if (sats[jj].soi < best && d2[jj] < sats[jj].soi) { j = jj; best = sats[jj].soi; }
      if (j >= 0) {
        // Entering a satellite's pull: remember where it will be and switch to its view.
        inside = j;
        res.encounter = { body: sats[j].id, x: sats[j].x, y: sats[j].y };
        res.encounters.push(res.encounter);
        res.abs.push(s.x, s.y);
        pushRel();
        swept = 0; rising = null; prevAng = Math.atan2(ry[j], rx[j]);
        continue;
      }
      const nowRising = r2 > r;
      if (rising !== null && nowRising !== rising) {
        if (rising && !ev.ap) ev.ap = { x: px, y: py, r };
        if (!rising && !ev.pe) ev.pe = { x: px, y: py, r };
      }
      rising = nowRising;
      res.abs.push(s.x, s.y);
      pushRel();
      if (r2 > sys.escapeRadius) { res.escape = true; break; }
      ang = Math.atan2(s.y, s.x);
    } else {
      const M = sats[inside], ev = res.at[M.id], gM = M.radius + half, dm2 = d2[inside], dm = dPrev[inside];
      if (dm2 <= gM) {
        const lx = rx[inside] / dm2 * gM, ly = ry[inside] / dm2 * gM;
        const imp = ev.impact = { x: M.x + lx, y: M.y + ly, rel: {} };
        for (const m of sats) imp.rel[m.id] = m === M ? { x: lx, y: ly } : { x: imp.x - m.x, y: imp.y - m.y };
        res.abs.push(imp.x, imp.y);
        for (const m of sats) res.rel[m.id].push(imp.rel[m.id].x, imp.rel[m.id].y);
        break;
      }
      if (sys.nested) {
        // A satellite of this satellite (the Moon, inside Earth's pull): switch to its view.
        let k = -1;
        for (let jj = 0, best = Infinity; jj < n; jj++) {
          if (jj === inside || !(sats[jj].soi < best && d2[jj] < sats[jj].soi)) continue;
          let p = sats[jj].parent;
          while (p && p !== M) p = p.parent;
          if (p === M) { k = jj; best = sats[jj].soi; }
        }
        if (k >= 0) {
          inside = k;
          const enc = { body: sats[k].id, x: sats[k].x, y: sats[k].y };
          if (!res.encounter) res.encounter = enc;
          res.encounters.push(enc);
          res.abs.push(s.x, s.y);
          pushRel();
          swept = 0; rising = null; prevAng = Math.atan2(ry[k], rx[k]);
          continue;
        }
      }
      if (dm2 > M.soi * 1.1 && M.parent !== P) {
        // Out of a moon's pull but still in its planet's: carry on in the planet's view.
        inside = sats.indexOf(M.parent);
        res.abs.push(s.x, s.y);
        pushRel();
        swept = 0; rising = null; prevAng = Math.atan2(ry[inside], rx[inside]);
        continue;
      }
      if (dm2 > M.soi * 1.1) {
        // Out of the satellite's pull: carry on round the primary, so the way home is drawn too.
        if (leftSat) break;
        leftSat = true; inside = -1;
        res.abs.push(s.x, s.y);
        pushRel();
        swept = 0; rising = null; prevAng = Math.atan2(s.y, s.x);
        continue;
      }
      const nowRising = dm2 > dm;
      if (rising !== null && nowRising !== rising) {
        if (rising && !ev.ap) ev.ap = { x: px - pmx[inside], y: py - pmy[inside], r: dm };
        if (!rising && !ev.pe) ev.pe = { x: px - pmx[inside], y: py - pmy[inside], r: dm };
      }
      rising = nowRising;
      res.abs.push(s.x, s.y);
      pushRel();
      ang = Math.atan2(ry[inside], rx[inside]);
    }
    let da = ang - prevAng;
    if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
    swept += da; prevAng = ang;
    if (Math.abs(swept) >= 2 * Math.PI) { (inside >= 0 ? res.at[sats[inside].id] : res.at[P.id]).closed = true; break; }
  }
  return res;
}
