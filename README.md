# Nightspan

A driving game for the browser, solo or with friends, built with Three.js (WebGL2) and Node. Cruise or race a graphite sports car across a 1.8 km suspension bridge into a dense downtown, at any time of day and in any weather.

## Run it

```sh
npm install
npm run dev                   # http://localhost:8080
```

The game loads the small files in `public/assets/opt`. To rebuild them, run `node tools/fetch-assets.mjs` (originals go to `assets-src`), then `node tools/optimize-assets.mjs`.

For production, use `npm run build && npm start`. Set `PORT` to change the port. Node 22 or later is needed.

## Play

| Key | Action |
| --- | --- |
| WASD / arrows | Drive |
| Space | Handbrake (with steering: drift) |
| Shift | Boost (solo) |
| Esc / P | Menu and settings |
| R | Solo: start a race or restart the event. In a room: start a race for everyone |
| G | Garage: paint and upgrades (solo) |
| F / V | Photo mode / replay of the last 28 s (solo) |
| C / B | Change camera / look back |
| H | Horn |
| T / Y | Time of day / weather |
| Q | Quality: low, medium, high, ultra |
| M | Sound on/off |
| Backspace | Reset to the last gate |

A gamepad also works.

**Solo** (a link without `?room=`): free drive, races against 3-5 AI drivers on four courses, time trials against your own ghost, and police pursuits. Drifts, near misses, speed and results earn credits for the garage. Progress is saved in the browser.

**Online:** to play with friends, share a room link such as `http://localhost:8080/?room=friday&name=Sam`. Rooms hold 8 drivers. In rooms every car is standard.

The server simulates traffic and decides race results, so all players in a room see the same cars and the same finishing order.

## Benchmark and tests

```sh
npm test
node tools/shot.mjs shot all --out shots                     # the fixed benchmark cameras
node tools/shot.mjs perf bridge_hero --ab roadRefl,bloom     # frame time, and the cost of each feature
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

Asset licences are in [CREDITS.md](CREDITS.md).
