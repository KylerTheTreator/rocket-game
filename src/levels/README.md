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
| `update(f, dt)` | Every frame while the ship is intact, after the physics. `dt` is real time |
| `onPlayerZoom(f)` | When the player zooms (so a cutscene stops zooming for them) |
| `status(f, near)` | `[text, colour]` to replace the usual flight status, or nothing to keep it |
| `hudStats(f)` | Extra `[name, value]` rows for the panel |
| `debrisArt` | Drawings for dropped parts, by `kind` (`addDebris(f, kind, ...)`) |
| `drawOnBody(f, body)` | Draw on a body after its own art: a launch pad, a base |
| `drawShip(f)` | Draw the ship yourself; return true if you did |
| `drawOverShip(f)` | Draw over the ship: astronauts, effects |
| `minigame(f)` | Every frame after `update`: return `{ id }` to hand over to a minigame (see `src/minigames/README.md`). The flight waits until it ends |
| `onMinigameDone(f, result)` | When that minigame ends with a result |

## Flight state the hooks can use

`f.ship` (`x, y, vx, vy, ang, cfg, chute, heatH, landed, dead`), `f.fuel[tank]`, `f.craft`
(other craft: `{ id, name, home, x, y, vx, vy, ang, cfg, half, drag, color, pathColor, ring }`),
`f.debris`, `f.system` (`f.system.at(f.t).body('moon')` for where a body is now), `f.pred`
(the predicted path, see `src/engine/predict.js`), `f.cam`, `f.t`, `f.done`, `f.m`.

Helpers in `src/engine/flight.js`: `flash`, `die`, `setWarp`, `addDebris`, `fixDebris`,
`findCraft`, `removeCraft`, `shipConfig`, `shipHalf`. In `src/engine/camera.js`: `setFocus`,
`closeUp` (move in close for a cutscene).

## Adding a level

1. If it needs a new place, add a world in `src/worlds/` (bodies, their art and surface).
2. If it needs a new craft, add a vehicle in `src/vehicles/`.
3. Write the level in `src/levels/<name>/`, list it in `index.js`.
4. `npm test` checks that every level has the required fields and can be played and drawn.
