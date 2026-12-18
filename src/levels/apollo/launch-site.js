// The launch pad at the top of the Earth, and the tower beside it.
import { ctx, SX, SY, at, box } from '../../render/view.js';
import { CFG } from '../../vehicles/saturn-v.js';

export function drawLaunchSite(f, earth) {
  const s = f.cam.s, R = earth.radius;
  if (s > 0.15) drawTower(f, R);
  box(SX(-40), SY(R + 1), 80 * s, Math.max(2, 5 * s), '#8d939e');   // the pad
}

// A red lattice a little taller than the rocket, with a crane on top. Its arms reach the
// rocket while it stands on the pad and fold back once it has gone.
function drawTower(f, R) {
  const ship = f.ship, onPad = ship.landed === 'earth' && ship.cfg === CFG.STACK && Math.abs(ship.x) < 5;
  at(0, R + 1, Math.PI / 2, f.cam.s, () => {
    const x0 = -17, x1 = -10, h = 58, red = '#b8442e';
    ctx.strokeStyle = red; ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x0, 0); ctx.lineTo(x0, -h); ctx.moveTo(x1, 0); ctx.lineTo(x1, -h);
    for (let y = 0; y > -h; y -= 5) { ctx.moveTo(x0, y); ctx.lineTo(x1, y - 5); ctx.moveTo(x1, y); ctx.lineTo(x0, y - 5); }
    for (let y = 0; y >= -h; y -= 5) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();
    box(x0 - 0.5, -h - 1, x1 - x0 + 1, 1, red);                     // top deck
    box(x0 + 1, -h - 6, 0.8, 5, red);                               // crane mast
    box(x0 + 1, -h - 6, 11, 0.8, red);                              // crane jib
    ctx.strokeStyle = '#d7dbe3'; ctx.lineWidth = 0.2;
    ctx.beginPath(); ctx.moveTo(x0 + 11, -h - 5.2); ctx.lineTo(x0 + 11, -h - 2); ctx.stroke();
    for (const y of [20, 33, 42, 48]) box(x1, -y, onPad ? -5.4 - x1 : 2, 0.9, '#8d939e');   // swing arms
    box(x0 - 2, -3, x1 - x0 + 4, 3, '#6b7280');                     // the base
  });
}
