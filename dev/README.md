# Workbench

Pages and scripts for working on the game. Nothing here is part of the game: it never loads
any of it. It lives in git (not in `.claude/`, which is ignored and can be emptied).

## Pictures (`shots/`)

`shoot.mjs` opens the preview pages in headless Edge, several at once, and joins the pictures
into one sheet. It starts and stops its own web server. `dev/out/` is ignored by git.

```
node dev/shots/shoot.mjs dev/out/mouth.png --crop=130,420 "minigame.html?one=1&t=4.6" "minigame.html?fin=9"
```

| Page | Shows |
| --- | --- |
| `minigame.html` | The cave minigame, played by the tests' bot: `?t=1,6,12` a sheet of moments, `&one=1` one full screen, `?fin=9` the fight, `&idle=1` never hops |
| `walkoff.html?t=` | The Moon walk: flag, rover drop, drive-off |
| `walkback.html?t=` | The run back into the lander after the minigame |
| `sprites.html?only=` | Baked sprites: `rover`, `morph`, `moves`, `beast`, `astro`, `rocks`, or one move such as `jab` |

`page.js` takes the buttons and canvas from the real `index.html`, so the pages can't go stale.

## Checks (`checks/`)

- `botrun.mjs`: plays the whole cave run and says what it hit (about 10 seconds).
- `feas.mjs`: how many different hops clear each obstacle, so how hard it is.
- `finrun.mjs`: where the loader's claw and the creature are when each blow lands.

## Samples (`samples/`)

The design samples for the cave minigame (`samples.html` to `samples4.html`, first to last) and
the screenshots taken while it was built, December 2026. Kept as a record.
