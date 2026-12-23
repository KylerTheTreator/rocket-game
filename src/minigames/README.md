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

- `art.js` bakes the sprites (astronaut, creature, rocks, roof spikes, the lander and so on).
- `mech.js` is the rover and the loader suit it turns into: one rig that morphs (the chassis tips up on its rear wheels into the torso, two-bone legs unfold, the arms swing out), and the loader's moves (guard, jab, overhand hook, reach, clamp, lift, slam, hurt, victory), each baked into a row of frames. `clawAt` says where the claw is for a frame, so the fight can hold the creature in it.
- `world.js` builds the one long line of ground (lander, rover's parking place, cave mouth, tunnel, chamber) and the obstacle course.
- `mouth.js` draws the cave's mouth: the crag and its brow, the far wall of the opening, daylight falling inside, and the near rocks that are drawn in front of everyone.
- `finale.js` is the fight outside the cave. Everything in it is a function of the time since the cut (`finaleAt(g, t)`), with nothing stored, so it plays the same every time and a test can check any moment.
- `index.js` has the phases and the numbers (speeds, hop height, gaps) as constants at the top.

The phases:

1. `park`: the rover pulls up out on the surface, he climbs out and walks in (the cut before it, the rover dropping from behind the lander and driving off, is drawn by Apollo in `src/levels/apollo/scenes.js`).
2. `walk` and `look`: he reaches the body and the flag in the chamber, then `charge`: it comes out of the dark.
3. `run`: the whole chase is in the cave. Tap to hop; **how long you hold is how high you hop** (a tap is a low hop, holding all the way the highest). Floor rocks come in three heights; spikes hang from the roof, so hopping too high under one hangs you up. The course (`makeCourse`) is a designed sequence of puzzles: a rock with a spike right behind it, a spike then a rock, two rocks close together, a rock with a spike on either side, a run of spikes (never a rock and a spike at the same spot). Hitting anything slows you down. `caught` plays the slash and the topple, then restarts the run.
4. `exit`: a cut to a wide shot outside. He sprints to the rover and dives in, the creature pounces on it, the rover unfolds into the loader and throws it off, and they fight (a jab, a hit that hurts the suit, a grab, a lift and a slam, and a last swing that sends it flying).
After `exit` the minigame is over: the screen fades to black and the Moon walk's own scene (in `src/levels/apollo/scenes.js`) shows him running back to the lander and climbing in.

`tests/helpers/cave-bot.js` is a player that tries hops on a copy of the astronaut before making one,
so a test can check that the course can be won. Any change to a pattern in `world.js` must keep it passable.
