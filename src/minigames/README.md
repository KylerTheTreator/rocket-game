# Minigames

A minigame is a short, silly game that takes over the whole screen, usually as a nod to a
sci-fi trope. A level can start one at a moment of its choosing (Apollo starts [Cave](alien-cave/)
after the Moon walk), and the menu lists every minigame so it can be played directly.

While a minigame runs, the flight is not stepped at all: nothing drifts, burns or crashes, and
the flight picks up exactly where it was when the minigame ends. The minigame draws the whole
canvas itself and gets its own input; the flight's on-screen buttons are hidden.

## The contract

A minigame is a plain object listed in [`index.js`](index.js):

| Field | What it is |
|---|---|
| `id`, `title`, `blurb` | Unique short id, and the menu card's heading and one-line description |
| `create(env)` | Returns a fresh state `g`. `env.makeCanvas(w, h)` gives a blank canvas for pre-drawn art |
| `update(g, dt, input)` | Move on by `dt` real seconds. `input` is `{ pressed, held }`: a tap or Space starts `pressed` for one frame, and `held` stays true while the finger or key is down |
| `draw(g, ctx, W, H)` | Draw one frame on the whole canvas, `W` × `H` in CSS pixels (`ctx` is already scaled for the screen's density) |
| `result(g)` | `null` while it is going; an object (any shape, e.g. `{ won: true }`) when it is finished |

Rules of thumb:

- Keep everything about the game in its folder, `src/minigames/<id>/`. Nothing here belongs in `src/engine/`.
- Put time in `dt`, not in frame counts, and scenery and obstacles on a fixed seed (`lcg` in `src/lib/math.js`), so a game can be tested headless and plays the same every time.
- Losing is the minigame's own business (Cave simply starts the run again). `result` is for ending.
- Draw art once in `create` into small canvases and copy them each frame; see `kit/pixel.js`,
  which snaps smooth shapes to whole pixels so they look hand-placed.

## Starting one from a level

A level gets two optional hooks (see `src/levels/README.md`):

- `minigame(f)` is called every frame after the level's `update`. Return `{ id }` to start the
  minigame with that id (and make sure you do not return it again next frame).
- `onMinigameDone(f, result)` is called when it ends, so the level can say something or change state.

## Adding one

1. Make `src/minigames/<id>/index.js` exporting the object above, and list it in `index.js`.
2. `npm test` checks the contract for every listed minigame and draws a few frames in the fake page.
3. Add tests for its own rules, as `tests/minigames.test.js` does for Cave: a bot that plays it perfectly should win; one that does nothing should not.

## Cave (`alien-cave/`)

A run through a lava tube, with no text anywhere: it all has to read from the pictures.

`art.js` bakes the sprites (astronaut, creature, rocks, roof spikes, the rover and the loader it
becomes), `world.js` builds the one long line of ground (lander, rover's parking place, cave
mouth, tunnel, chamber) and the obstacle course, and `index.js` has the phases:

1. `park`: the rover pulls up outside the cave, he climbs out and walks in (cut 2, after the
   Moon walk's drive-off, which Apollo draws in `src/levels/apollo/scenes.js`).
2. `walk` and `look`: he reaches the body and the flag in the chamber (cut 3), then `charge`: it comes out of the dark.
3. `run`: the whole chase is in the cave. Tap to hop the rocks on the floor; do not hop into the spikes hanging from the roof (stay low under them). Hitting either slows you down. `caught` plays the slash and the fall, then restarts the run.
4. `exit`: out of the cave he boards the rover, which turns into a loader and knocks the creature
   away. Then `limp`: a cut to him limping to the lander and climbing in.

The numbers (speeds, hop height, gaps, finale timings) are constants at the top of `index.js`.
