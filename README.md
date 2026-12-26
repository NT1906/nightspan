# Nightspan

A driving game that runs in your browser. Cross a 1.8 km suspension bridge into a dense downtown, alone or with friends, at any time of day and in any weather.

![The Coupe on the wet bridge at blue hour, with the lit skyline ahead](docs/images/hero.jpg)

### [▶ Play now](https://nightspan.onrender.com/)

Free, no sign-up. You need a keyboard, and Chrome is the tested browser. If nobody has played for a while, the first load takes about a minute.

**[Run it](#run-it)** · **[Controls](#controls)** · **[Play with friends](#play-with-friends)** · **[Put it online](#put-it-online)**

*All pictures are rendered by the game itself.*

## Day, night, rain or shine

| | |
| --- | --- |
| ![Driving off the bridge at sunset](docs/images/sunset.jpg) | ![Shop lights reflected on a wet street at night](docs/images/city-night.jpg) |
| ![A downtown avenue in sunlight](docs/images/city-day.jpg) | ![Heavy rain and mist downtown](docs/images/storm.jpg) |
| ![The city from the water by day](docs/images/skyline-day.jpg) | ![The Coupe on the bridge at night](docs/images/bridge-night.jpg) |

## What you can do

- **Drive freely** through the city and across the bridge.
- **Race** 3-5 AI drivers on four courses.
- **Beat your own ghost** in time trials.
- **Escape the police** in pursuits.
- **Earn credits** for drifts, near misses, speed and results, and spend them in the garage.
- **Take a photo** or replay the last 28 seconds.

These are the solo modes. Progress is saved in your browser.

## Three cars

| Coupe | Pip | Bulwark |
| --- | --- | --- |
| ![The Coupe, a low graphite sports car](docs/images/coupe.jpg) | ![Pip, a small electric city car](docs/images/pip.jpg) | ![Bulwark, an armoured van with a bull bar](docs/images/bulwark.jpg) |
| The all-rounder: fast, low and planted. | A silent electric city car, quick off the line and sharp in turns. | An armoured van: slow, tough, and it pushes traffic aside. |

All three are free in solo. Paint and upgrades are in the garage:

![The garage, showing the Coupe and its figures](docs/images/garage.jpg)

## A city that reacts

- **Streets:** people jump clear, drivers honk and swerve, pigeons scatter, and leaves swirl behind you.
- **Your driving (solo):** drive smoothly and the signals ahead turn green, windows light up and the music builds. Crash, and it all goes quiet for a while.
- **Damage:** hits dent, scrape and crack the car where they land, and loose parts hang or tear off. Heavy damage costs speed and makes the steering pull. Settings can limit damage to looks or turn it off.

## Run it

You need [Node.js](https://nodejs.org) 22 or later.

```sh
git clone https://github.com/NT1906/nightspan.git
cd nightspan
npm install
npm run dev
```

Then open http://localhost:8080.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Drive |
| Space | Handbrake (with steering: drift) |
| Shift | Boost (solo) |
| Esc / P | Menu and settings |
| R | Solo: start a race or restart the event. In a room: start a race for everyone |
| G | Garage (solo) |
| F / V | Photo mode / replay (solo) |
| C / B | Change camera / look back |
| H | Horn |
| T / Y | Time of day / weather |
| Q | Picture quality |
| M | Sound on/off |
| Backspace | Reset to the last gate and repair the car |

A gamepad should also work, but has not been tested with real hardware.

## Play with friends

Add a room name to the address and share the link, for example https://nightspan.onrender.com/?room=friday. Everyone with the same room name drives together, up to 8 per room. Add `&name=Sam` to set your name.

The server runs the traffic and decides race results, so everyone sees the same cars and the same finishing order. In rooms every car is standard and damage never affects handling.

## Put it online

The game is live at https://nightspan.onrender.com. To run your own copy, you need a host that keeps a Node server running. The repo includes a [Render](https://render.com) blueprint:

1. Sign in to Render with GitHub and open [Blueprints](https://dashboard.render.com/blueprints).
2. Choose **New Blueprint Instance** and pick this repo (or your fork).

On the free plan the server sleeps after 15 minutes without players, and the next visit takes about a minute to load.

On any other host, run `npm ci --include=dev && npm run build`, then `npm start`. Set `PORT` to change the port.

## Picture quality

Press Q to switch. Measured on an Apple M1 (8 GB) in Chrome, in a 1440x790 window on a high-density screen:

| Preset | Frames per second, day / night |
| --- | --- |
| Low | 219 / 209 |
| Medium | 86 / 88 |
| High | 71 / 81 |
| Ultra | 56-60 / 60-62 |
| Cinematic, for photos and strong graphics cards | 23 / 34 |

Details are in [docs/PERFORMANCE.md](docs/PERFORMANCE.md). Known flaws are listed in [docs/QA.md](docs/QA.md). Safari, Firefox and Windows have not been tested yet.

## Benchmark and tests

```sh
npm test
node tools/shot.mjs shot all --out shots                     # the fixed benchmark cameras
node tools/shot.mjs perf bridge_hero --ab roadRefl,bloom     # frame time, and the cost of each feature
node tools/shot.mjs mem                                      # estimated GPU memory
node tools/shot.mjs play                                     # drives the live game
node tools/shot.mjs duo                                      # two live players in one room
```

`bridge_hero` is the cinematic benchmark: blue hour, rain, wet asphalt and the skyline. The cameras are in `src/bench/shots.js`, before-and-after renders in `docs/shots`, timings in `docs/PERFORMANCE.md` and known flaws in `docs/QA.md`. The harness needs Google Chrome on macOS.

## Layout

- `shared/`: world layout, traffic, physics and race rules, used by both server and client
- `server/`: HTTP and WebSocket server
- `src/render/`: lighting, sky, reflections, weather, post-processing
- `src/world/`, `src/vehicles/`: city, bridge, water, props, cars
- `src/game/`, `src/ui/`: input, networking, audio, HUD; each file in `src/game/features/` is a self-contained feature (see `src/game/game.js`)
- `assets-src/`: original textures, skies and car model; `public/assets/opt/`: the small copies the game loads

## Rebuild the assets

The game loads the small files in `public/assets/opt`, which are already in the repo. To rebuild them, run `node tools/fetch-assets.mjs` (originals go to `assets-src`), then `node tools/optimize-assets.mjs`. The wall sheets and foliage are packed by `tools/pack-walls.py` and `tools/make-foliage.py`. The newer textures are not in `fetch-assets.mjs` yet; their originals are in `assets-src`.

## Credits

Built with [Three.js](https://threejs.org), Node and Vite. The Coupe is based on "Car Concept" by Eric Chadwick (CC BY 4.0). Textures and skies are CC0, from Poly Haven and ambientCG. Full list: [CREDITS.md](CREDITS.md).
