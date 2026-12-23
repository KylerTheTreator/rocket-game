// The heads-up display: a small panel with speed, altitude and whatever matters right now, the
// goal and how the flight is going, and messages across the middle of the screen.
import { ctx, W, H } from './view.js';
import { shipConfig, shipHalf, temperature } from '../engine/flight.js';

const FONT = 'system-ui, sans-serif';

function wrapText(text, x, y, maxW, color) {
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,15,.8)';
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (line && ctx.measureText(test).width > maxW) {
      ctx.strokeText(line, x, y); ctx.fillStyle = color; ctx.fillText(line, x, y);
      line = word; y += 17;
    } else line = test;
  }
  ctx.strokeText(line, x, y); ctx.fillStyle = color; ctx.fillText(line, x, y);
  return y + 17;
}

// A distance for a level with planet-sized numbers: metres, then kilometres.
export function distance(m) {
  const a = Math.abs(m);
  return a < 10000 ? Math.round(m) + ' m' : (m / 1000).toFixed(a < 100000 ? 1 : 0) + ' km';
}

function bar(x, y, w, frac, color) {
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x, y, w, 6);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 6);
}

// topBox: where the buttons at the top right are, on screen. The panel starts level with them,
// below the phone's status bar.
export function drawHud(f, topBox) {
  const { ship, level, rules } = f, sys = f.system.at(f.t);
  // Near a moon, everything is measured from the moon instead of the planet.
  const near = sys.near(ship.x, ship.y), half = shipHalf(f);
  const px = ship.x - near.x, py = ship.y - near.y, ux = ship.vx - near.vx, uy = ship.vy - near.vy;
  const r = Math.hypot(px, py), v = Math.hypot(ux, uy);
  const alt = r - near.radius - half;
  // A short panel: speed, altitude, and only what matters right now (what the level adds, the
  // fuel of the stage that is burning), and always the heat bar.
  const x0 = 14 + Math.max(0, W - topBox.right - 10), pw = 150;
  const tank = shipConfig(f).tank;
  const extra = level.hudStats?.(f) ?? [];
  const showFuel = !rules.unlimitedFuel && tank >= 0 && !ship.dead;
  const showHeat = !ship.dead;
  let y = topBox.top;   // the buttons already start below the fade iOS draws under the status bar
  ctx.fillStyle = 'rgba(5,7,15,.6)';
  ctx.fillRect(x0 - 8, y - 6, pw + 16, 56 + 18 * extra.length + (showFuel ? 26 : 0) + (showHeat ? 26 : 0));
  ctx.textBaseline = 'top';
  const stat = (name, value, big) => {
    ctx.font = '12px ' + FONT; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fillText(name, x0, y + (big ? 7 : 0));
    ctx.font = big ? '600 20px ' + FONT : '13px ' + FONT;
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText(value, x0 + pw, y);
    y += big ? 27 : 18;
  };
  const gauge = (name, frac, color, warn) => {
    ctx.font = '12px ' + FONT; ctx.textAlign = 'left'; ctx.fillStyle = warn ? color : 'rgba(255,255,255,.7)';
    ctx.fillText(name, x0, y);
    bar(x0, y + 16, pw, frac, color);
    y += 26;
  };
  stat('Speed', v.toFixed(1) + ' m/s', true);
  stat('Altitude', f.level.kilometres ? distance(alt) : Math.round(alt) + ' m', false);
  for (const [name, value] of extra) stat(name, value, false);
  if (showFuel) gauge(f.vehicle.tanks[tank].name + ' fuel', f.fuel[tank], f.fuel[tank] > 0.25 ? '#8df0a8' : '#ff8f8f');
  if (showHeat) gauge('Heat  ' + Math.round((temperature(ship.heatH, shipConfig(f).heating) - 273) / 10) * 10 + ' °C', ship.heatH, ship.heatH > 0.6 ? '#ff6b3d' : '#ffd166', ship.heatH > 0.6);
  ctx.textAlign = 'left';

  // Goal and flight status
  y += 12;
  ctx.font = '600 13px ' + FONT;
  if (!ship.dead && !f.done) {
    const maxW = Math.min(W - 150, 300);
    if (rules.goals) y = wrapText('Goal: ' + level.goal(f, near), x0, y, maxW, '#fff');
    const [status, color] = flightStatus(f, near, r, v, half);
    if (status) wrapText(status, x0, y, maxW, color);
  }

  // Centre messages
  ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,7,15,.85)';
  const centre = (text, yy, font, color) => {
    ctx.font = font; ctx.strokeText(text, W / 2, yy); ctx.fillStyle = color; ctx.fillText(text, W / 2, yy);
  };
  if (ship.dead) {
    centre('Mission failed', H * 0.32, '600 24px ' + FONT, '#ff8f8f');
    centre(ship.dead, H * 0.32 + 34, '15px ' + FONT, '#fff');
    centre('Restart is in the menu', H * 0.32 + 58, '13px ' + FONT, 'rgba(255,255,255,.75)');
  } else if (f.done) {
    const [title, line] = level.endText(f);
    centre(title, H * 0.32, '600 24px ' + FONT, '#8df0a8');
    centre(line, H * 0.32 + 34, '15px ' + FONT, '#fff');
  } else if (performance.now() < f.flashUntil) {
    centre(f.flashText, H * 0.3, '600 15px ' + FONT, '#fff');
  } else if (!f.hasThrusted) {
    level.intro.forEach((line, i) => centre(line, H * 0.3 + 20 * i, '14px ' + FONT, '#fff'));
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// Where the path is going, in a few words, and the colour to show them in.
function flightStatus(f, near, r, v, half) {
  const pred = f.pred, P = f.system.primary;
  if (f.ship.landed) return ['', ''];
  const own = f.level.status?.(f, near);
  if (own) return own;
  if (near !== P) {
    const at = pred && pred.at[near.id];
    if (at && at.impact) return ['Path hits the ' + near.name, '#ff8f8f'];
    if (at && at.closed) return ['Orbiting the ' + near.name, '#8df0a8'];
    return ['Flying past the ' + near.name, '#ffd166'];
  }
  if (pred && pred.at[P.id].impact) return ['Path hits the ' + P.groundName, '#ff8f8f'];
  if (pred && pred.encounter) return ['On course to meet the ' + f.system.body(pred.encounter.body).name, '#9ad7ff'];
  if (v * v / 2 - P.mu / r >= 0) return ['Escaping ' + P.name, '#c9a6ff'];
  if (pred && P.atmosphere && pred.minR - P.radius - half < P.atmosphere.height) return ['Path dips into the air', '#ffd166'];
  if (pred) return ['Stable orbit', '#8df0a8'];
  return ['', ''];
}
