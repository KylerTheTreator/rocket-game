# Levels

A level is a plain object listed in [`index.js`](index.js). The menu shows a card for each one,
in that order. The engine (`src/engine/`) runs the physics, the camera and the shared rules
(fuel, heat, crashes, parachutes); the level supplies everything particular to it.

Variants are cheap: spread an existing level and override what differs. That is how
[Return from the Moon](apollo/apollo.js) (a different `start`) and the Sandbox (different
`rules`) are made from Apollo.

## Required

| Field | What it is |
|---|---|
| `id` | Unique, short: `'apollo'` |
| `title`, `blurb` | The menu card's heading and one-line description |
| `world()` | Returns a new planetary system (see `src/engine/system.js`), e.g. `createEarthMoon` |
| `vehicle` | The craft the player flies (see `src/vehicles/saturn-v.js` for the shape) |
| `rules` | `{ unlimitedFuel, indestructible, goals }`. `goals: false` hides the goal line and never ends the mission |
| `intro` | Lines shown in the middle of the screen until the player first fires the engine |
| `start(f)` | Sets up a new flight `f`: where the ship is, its configuration, fuel, other craft, the camera's focus. Keep the level's own state in `f.m` |
| `stage(f)` | What the Stage button does |
| `goal(f, near)` | The goal line's text. `near` is the body whose pull dominates where the ship is |
| `endText(f)` | `[title, line]` shown once `f.done` is set |

## Optional hooks

| Hook | Called |
|---|---|
| `locked(f)` | Every frame: return true to ignore the player's controls (cutscenes) |
| `onTouchdown(f, body)` | When the ship touches the ground slowly enough not to crash |
| `onCraftLanded(f, craft)` | When another craft in `f.craft` touches the ground |
| `onCraftBurned(f, craft)` | When another craft has burned up in the air (it is already gone from `f.craft`) |
| `update(f, dt)` | Every frame while the ship is intact, after the physics. `dt` is real time |
| `docking(f)` | What the ship could dock with right now: null, or `{ label, speed, limit, go() }`. The Dock button shows while there is something, and calls `go` if `speed` is under `limit`. `src/levels/docking.js` has the usual one |
| `onPlayerZoom(f)` | When the player zooms (so a cutscene stops zooming for them) |
| `status(f, near)` | `[text, colour]` to replace the usual flight status, or nothing to keep it |
| `hudStats(f)` | Extra `[name, value]` rows for the panel |
| `debrisArt` | Drawings for dropped parts, by `kind` (`addDebris(f, kind, ...)`) |
| `drawOnBody(f, body)` | Draw on a body after its own art: a launch pad, a base |
| `drawShip(f)` | Draw the ship yourself; return true if you did |
| `drawOverShip(f)` | Draw over the ship: astronauts, effects |
| `minigame(f)` | Every frame after `update`: return `{ id }` to hand over to a minigame (see `src/minigames/README.md`). The flight waits until it ends |
| `onMinigameDone(f, result)` | When that minigame ends with a result |

## Optional level fields for big worlds

Left out, a level behaves exactly as Apollo does. The Mars levels set these:

| Field | Effect |
|---|---|
| `waiting` | For the test lab (`src/lab/`): the craft that waits in orbit for a lander, `{ home, orbit, configs, make }`: the body it circles, how high (m), the configurations it waits for, and a function that makes it from its position and velocity |
| `warps` | Its own warp ladder, e.g. `[1, 2, 5, ... 5000]`. The engine then also caps warp (and the step size) by the nearest body's dynamical time and by how soon the ship would reach a body, so a trip can run fast without skipping through a planet. Past that cap, when the ship, the other craft and loose debris are all on safe orbits (clear of air, well inside a planet's Hill radius), everything coasts on exact ellipses (`src/engine/rails.js`), up to 8 × the ship's orbital period in warp |
| `zoomMin` | How far the player may zoom out (default `0.012`; a solar system needs about `1e-5`) |
| `fitFocus` | Switching focus to a body zooms to fit that body's orbit, and Recenter returns to the follow zoom |
| `kilometres` | The altitude reads in km once it passes 10,000 m |
| `stageLabel(f)` | Text for the Stage button when it is not the configuration's own `action` (return `null` to use that). The Mars level uses it for Refuel / Undock while docked at the station |

Bodies in a world take a few more optional fields: `orbit.around: 'earth'` (a moon of another
satellite; list the parent first), `minPx` (draw as a dot with a label when the body would be
tinier than this on screen), and `atmosphere({ surface })` (ground density as a fraction of
Earth's, for thin air). A system takes `maxRingPx` (stop drawing an orbit ring that is
too large to look like a circle) and `indirect` (near a body, cancel the pulls its fixed track ignores, so
only their tide is left; without it, a planet's pull on a craft orbiting another planet slowly wrecks the orbit, see `src/engine/physics.js`). Heating follows the real rule (`heatFlux`, `skinTemperature` in
`src/engine/physics.js`); an atmosphere may set `sound`, the speed in m/s below which nothing heats. A
vehicle's `heating` (`nose`: how blunt, `limit`: the temperature in K that destroys it) is set per configuration, and
`debrisHeating` for dropped parts. Everything heats: the ship, `f.craft` and `f.debris`. See `src/worlds/solar-system.js` and
`src/levels/mars/mars.js` for all of it in use.

## Flight state the hooks can use

`f.ship` (`x, y, vx, vy, ang, cfg, chute, heatH, landed, dead, stand`), `f.fuel[tank]`, `f.craft`
(other craft: `{ id, name, home, x, y, vx, vy, ang, cfg, half, color, pathColor, ring }`),
`f.debris`, `f.system` (`f.system.at(f.t).body('moon')` for where a body is now), `f.pred`
(the predicted path, see `src/engine/predict.js`), `f.cam`, `f.t`, `f.done`, `f.m`.

Helpers in `src/engine/flight.js`: `flash`, `die`, `setWarp`,
`dropBottom` (drop the bottom part of the ship at any time; on the ground the rest stands on it), `addDebris`, `fixDebris`,
`findCraft`, `removeCraft`, `shipConfig`, `shipHalf`. In `src/engine/camera.js`: `setFocus`,
`closeUp` (move in close for a cutscene).

## Adding a level

1. If it needs a new place, add a world in `src/worlds/` (bodies, their art and surface).
2. If it needs a new craft, add a vehicle in `src/vehicles/`.
3. Write the level in `src/levels/<name>/`, list it in `index.js`.
4. `npm test` checks that every level has the required fields and can be played and drawn.
