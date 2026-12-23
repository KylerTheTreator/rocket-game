// Docking with a waiting craft, shared by the levels: close enough and slow enough, the player gets
// a Dock button (the level's `docking` hook, see README.md), at any point of the mission.
import { setWarp } from '../engine/flight.js';

export const DOCK_SPEED = 2.5;   // m/s relative: faster than this the two would break

// The chance to dock with `craft`: null when the ship is not within `range` metres of it (centre to
// centre, the circle drawn round it), or else the speed between them and what docking does.
export function dockChance(f, craft, range, label, go) {
  const ship = f.ship;
  if (!craft || ship.dead || ship.landed || f.done || Math.hypot(ship.x - craft.x, ship.y - craft.y) > range) return null;
  return { label, limit: DOCK_SPEED, speed: Math.hypot(ship.vx - craft.vx, ship.vy - craft.vy), go: () => { setWarp(f, 0); go(f, craft); } };
}
