// Earth and the Moon, shrunk to a size you can fly round in a few minutes.
//
// Earth's radius is 1 km and its surface gravity is real. The Moon keeps its real proportions
// (27% of Earth's radius, 1/6 of its surface gravity) and circles Earth at 7 Earth radii. The air
// reaches far higher than real, so getting out of it is part of the climb.
import { createSystem } from '../engine/system.js';
import { atmosphere, G0 } from '../engine/physics.js';
import { drawGlobe } from './earth-map.js';
import { makeBoulders, drawMoon, drawBoulders } from './moon-surface.js';

export const EARTH_R = 1000;
export const EARTH_MU = G0 * EARTH_R * EARTH_R;
export const EARTH_AIR = 455;                 // height of the atmosphere
export const EARTH_AIR_CUSHION = 80;          // up to here the air is at full density
export const EARTH_AIR_SCALE = 30 / Math.LN2; // above that it halves every 30 m. Small enough that an
                                              // orbit can skim the top of the air and only warm up
export const MOON_R = 0.273 * EARTH_R;
export const MOON_MU = 1.62 * MOON_R * MOON_R;
export const MOON_DISTANCE = 7 * EARTH_R;
export const BOULDERS = makeBoulders(MOON_R);

export function createEarthMoon() {
  const earth = {
    id: 'earth', name: 'Earth', groundName: 'ground',
    radius: EARTH_R, mu: EARTH_MU, safeLanding: 8,
    atmosphere: atmosphere({ height: EARTH_AIR, scaleHeight: EARTH_AIR_SCALE, cushion: EARTH_AIR_CUSHION, tint: '110,180,255', rim: 'rgba(170,220,255,.85)' }),
    art: { draw: (b, sx, sy, s) => drawGlobe(sx, sy, b.radius * s) },
  };
  const moon = {
    id: 'moon', name: 'Moon', groundName: 'Moon',
    radius: MOON_R, mu: MOON_MU, safeLanding: 6.8,
    atmosphere: null,
    orbit: { distance: MOON_DISTANCE, phase: 0.6 },
    boulders: BOULDERS,
    art: { draw: drawMoon, drawSurface: drawBoulders },
  };
  return createSystem({ primary: earth, satellites: [moon], escapeRadius: 15 * EARTH_R });
}
