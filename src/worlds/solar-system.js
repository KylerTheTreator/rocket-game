// The Sun, Earth with its Moon, and Mars, shrunk to a size you can fly across in minutes.
//
// Earth and the Moon are exactly as in earth-moon.js (Earth is 1 km across, the Moon circles it
// at 7 Earth radii). The rest keeps real proportions where it can:
//   Earth circles the Sun at 100 Earth radii (really 23,500), in a year of about 8,500 s.
//   Mars is at 1.524 times that, 0.532 of Earth's radius and 0.378 of its gravity, in a year
//   1.88 times as long.
//   The Sun's pull is weak, set so that Earth's sphere of influence is 20 Earth radii: wide
//   enough to hold the Moon's orbit (7) and a good parking orbit. Mars's is about 23 Mars radii.
// The Sun is 4.5 km across (4.5 Earth radii), far bigger than real, so that it looks like a Sun
// and is hard to miss. With the planets this close, Earth is still a 1 to 2 pixel disc when the
// whole system is on screen.
//
// Everything pulls on the ship at once; the spheres only decide which view a path is drawn in.
import { createSystem } from '../engine/system.js';
import { atmosphere } from '../engine/physics.js';
import { drawGlobe } from './earth-map.js';
import { drawMoon, drawBoulders } from './moon-surface.js';
import { drawSun } from './sun.js';
import { drawMars } from './mars-surface.js';
import { EARTH_R, EARTH_MU, EARTH_AIR, EARTH_AIR_SCALE, EARTH_AIR_CUSHION, EARTH_AIR_CUSHION_TOP, MOON_R, MOON_MU, MOON_DISTANCE, BOULDERS } from './earth-moon.js';

export const EARTH_ORBIT = 100 * EARTH_R;
export const SUN_R = EARTH_ORBIT / 22;                       // m
const EARTH_SOI = 20 * EARTH_R;                              // m, the Sun's pull is set to give this
export const SUN_MU = EARTH_MU / Math.pow(EARTH_SOI / EARTH_ORBIT, 2.5);   // soi = d (mu / mu_sun)^0.4
export const MARS_ORBIT = 1.524 * EARTH_ORBIT;
export const MARS_R = 0.532 * EARTH_R;
export const MARS_MU = 3.71 * MARS_R * MARS_R;      // real surface gravity, 3.71 m/s^2
// Mars's thin atmosphere is built like Earth's: a cushion of thick air at the bottom, then halving every 30 m
// (Mars's weaker pull lets its air reach higher). Its top is below the 370 m orbit the ships wait in.
export const MARS_AIR = 340;                        // its height
const MARS_AIR_CUSHION = 80, MARS_AIR_CUSHION_TOP = 0.7, MARS_AIR_SCALE = 30 / Math.LN2;
export const MARS_AIR_DENSITY = 0.05;               // at the ground, compared with Earth's
const MARS_SOUND = 17.5;                            // m/s: sound is 0.7 times as fast in Mars's air as in Earth's

// Mars is this far ahead of Earth (round the Sun) at the start, unless the level says otherwise.
const DEFAULT_LEAD = 52 * Math.PI / 180;

export function createSolarSystem({ marsLead = DEFAULT_LEAD } = {}) {
  const sun = {
    id: 'sun', name: 'Sun', groundName: 'Sun',
    radius: SUN_R, mu: SUN_MU, safeLanding: 0,
    atmosphere: null,
    minPx: 7, dot: '#ffd35a',
    art: { draw: drawSun },
  };
  const earth = {
    id: 'earth', name: 'Earth', groundName: 'ground',
    radius: EARTH_R, mu: EARTH_MU, safeLanding: 8,
    atmosphere: atmosphere({ height: EARTH_AIR, scaleHeight: EARTH_AIR_SCALE, cushion: EARTH_AIR_CUSHION, cushionTop: EARTH_AIR_CUSHION_TOP, tint: '110,180,255', rim: 'rgba(170,220,255,.85)' }),
    orbit: { distance: EARTH_ORBIT, phase: 0 },
    minPx: 3.5, dot: '#4aa3ff',
    art: { draw: (b, sx, sy, s) => drawGlobe(sx, sy, b.radius * s) },
  };
  const moon = {
    id: 'moon', name: 'Moon', groundName: 'Moon',
    radius: MOON_R, mu: MOON_MU, safeLanding: 6.8,
    atmosphere: null,
    orbit: { distance: MOON_DISTANCE, phase: 2.4, around: 'earth' },
    boulders: BOULDERS,
    art: { draw: drawMoon, drawSurface: drawBoulders },
  };
  const mars = {
    id: 'mars', name: 'Mars', groundName: 'Mars',
    radius: MARS_R, mu: MARS_MU, safeLanding: 6,
    atmosphere: atmosphere({ height: MARS_AIR, scaleHeight: MARS_AIR_SCALE, cushion: MARS_AIR_CUSHION, cushionTop: MARS_AIR_CUSHION_TOP, surface: MARS_AIR_DENSITY, sound: MARS_SOUND, tint: '230,150,110', rim: 'rgba(255,190,150,.8)' }),
    orbit: { distance: MARS_ORBIT, phase: marsLead },
    minPx: 3.5, dot: '#e0663a',
    art: { draw: drawMars },
  };
  // predK: the same fraction of the local dynamical time per prediction step as Earth and the
  // Moon have, so a low Earth orbit is drawn as smoothly as in Apollo. indirect: Earth's pull
  // would otherwise drag a Mars orbit into the ground while you wait for the way home (physics.js).
  return createSystem({ primary: sun, satellites: [earth, moon, mars], escapeRadius: 3 * MARS_ORBIT, predK: 0.00495, maxRingPx: 3000, indirect: true });
}

// ---------- the cheapest trip, as numbers the levels and tests can use ----------

const EARTH_SPEED = Math.sqrt(SUN_MU / EARTH_ORBIT), MARS_SPEED = Math.sqrt(SUN_MU / MARS_ORBIT);
const TRANSFER_A = (EARTH_ORBIT + MARS_ORBIT) / 2;           // the cheapest path: an ellipse touching both orbits
export const TRANSFER_TIME = Math.PI * Math.sqrt(TRANSFER_A ** 3 / SUN_MU);   // s, half of it round the Sun
// The textbook trip assumes Earth's pull stops at its sphere of influence and the Sun's takes over.
// With a weak Sun and a close Earth that is not true: at 20 Earth radii the Sun's tug on the ship is
// as strong as Earth's pull, so the best burn does not even reach escape speed (the Sun finishes
// the job) and the trip is much quicker, about 2,500 s. These two trims were found by flying burns
// in the real engine; tests/mars.test.js fails if they stop hitting Mars.
const BURN_TRIM = 0.8975;                    // times the textbook burn
const LEAD_TRIM = -5 * Math.PI / 180;        // added to the textbook lead
// How far Mars is ahead of Earth (round the Sun, radians) when the cheapest trip leaves: Mars moves on
// meanwhile, and must be at the far end of the path when the ship gets there.
export const HOHMANN_LEAD = Math.PI - Math.sqrt(SUN_MU / MARS_ORBIT ** 3) * TRANSFER_TIME + LEAD_TRIM;

// Leaving a circular parking orbit of radius r round Earth for Mars: the burn that does it (m/s),
// how fast you are then moving relative to Earth far away, and where on the orbit to burn, as an
// angle from the direction pointing away from the Sun (the burn point sits before it, because the
// path bends on the way out).
export function departureBurn(r) {
  const vInf = Math.sqrt(SUN_MU * (2 / EARTH_ORBIT - 1 / TRANSFER_A)) - EARTH_SPEED;
  const vPark = Math.sqrt(EARTH_MU / r), vBurn = Math.sqrt(vInf * vInf + 2 * vPark * vPark);
  const e = r * vBurn * vBurn / EARTH_MU - 1;
  return { dv: (vBurn - vPark) * BURN_TRIM, vInf, angle: -(Math.acos(-1 / e) - Math.PI / 2) };
}
// The way home, from a circular orbit of radius r round Mars to Earth: the same idea turned round.
// The burn goes against Mars's motion round the Sun, and Earth must be this far from Mars (negative:
// behind it) when the ship leaves, to be there when it arrives. Found by flying the burn in the
// real engine and looking for where the path meets Earth, as for the way out (the textbook lead
// is -75 degrees; the Sun's pull on the ship moves it).
const RETURN_LEAD_TRIM = -0.380;             // rad
export const RETURN_LEAD = Math.PI - Math.sqrt(SUN_MU / EARTH_ORBIT ** 3) * TRANSFER_TIME + RETURN_LEAD_TRIM;
// Where on the orbit to burn, measured round from the point where the ship's own motion is exactly
// against Mars's motion round the Sun. Anywhere within about 20 degrees of this works.
export const RETURN_BURN_POINT = -30 * Math.PI / 180;
export function returnBurn(r) {
  const vInf = MARS_SPEED - Math.sqrt(SUN_MU * (2 / MARS_ORBIT - 1 / TRANSFER_A));   // leaving Mars, against its motion
  const vPark = Math.sqrt(MARS_MU / r), vBurn = Math.sqrt(vInf * vInf + 2 * vPark * vPark);
  return { dv: vBurn - vPark, vInf };
}
// Arriving at Mars on that path: the burn (m/s) that makes a circular orbit of radius r round it.
export function captureBurn(r) {
  const vInf = MARS_SPEED - Math.sqrt(SUN_MU * (2 / MARS_ORBIT - 1 / TRANSFER_A));
  const vPark = Math.sqrt(MARS_MU / r);
  return Math.sqrt(vInf * vInf + 2 * vPark * vPark) - vPark;
}
