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

`art.js` bakes the sprites, `world.js` builds the long cave and the course, `index.js` has the
phases: `walk` in, `look`, `charge`, then `run` (with `caught` restarting it) and `won`.
The numbers (speeds, hop height, gaps) are constants at the top of `index.js`.
