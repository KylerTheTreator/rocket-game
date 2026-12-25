# Rocket Game

A browser game about flying rockets, made to be played on a phone: launch a Saturn V, reach
orbit, fly to the Moon, land, walk, get back to the command module and splash down at home.
The physics is real (gravity, orbits, air drag, reentry heating), with everything scaled down
so a whole mission takes minutes.

Play it at **https://kylerthetreator.github.io/rocket-game/**.

## Running it locally

There is no build step: the browser loads the files as they are. ES modules need a web server
rather than opening `index.html` directly:

```
npm run serve
```

then open http://localhost:8000.

## Tests

```
npm test
```

Needs Node 22 or newer. The tests run the engine and every level headless.

## How the code is laid out

```
index.html            the page: buttons, menu, canvas
css/game.css          its styles
src/main.js           entry point: starts the app and runs the frame loop
src/app.js            the app: which level is playing, the menu, input, step and render
src/engine/           everything that isn't about a particular mission
  system.js             a planet and its moons, moving on their orbits
  physics.js            gravity, air, the integrator, ground contact
  predict.js            the coasting path, with its high and low points and impacts
  rails.js              coasting on an exact ellipse at high warp, when an orbit is safe
  flight.js             one attempt at a level: ship, fuel, heat, crashes, each frame's update
  camera.js             follow and free views, focus, zoom, turning to the ground
src/worlds/           places to fly: Earth and the Moon, the Sun and Mars, their look and surfaces
src/vehicles/         craft to fly: the Saturn V and Apollo spacecraft, the Ares Mars mission craft (tug, lander, ascent vehicle)
src/levels/           missions; see src/levels/README.md to add one
src/minigames/        short silly games that take over the screen; see src/minigames/README.md
src/render/           drawing: the world, craft, paths, air effects, the HUD
src/lab/              the test lab: tuning the numbers, jumping anywhere, trying re-entries (its panel is src/ui/lab.js)
src/ui/               on-screen buttons, keys, touch, and the menu
tests/                node:test suites
dev/                  preview pages, check scripts and design samples; not part of the game
```

The engine knows nothing about Apollo. A level brings a world, a vehicle and hooks for its own
rules, goals and cutscenes, so new missions and minigames are new files rather than edits
to the engine.

Units are metres and seconds, y is up, and the primary body sits at the origin.
