# Nightspan

A multiplayer driving game for the browser, built with Three.js (WebGL2) and Node. Cruise or race a graphite sports car across a 1.8 km suspension bridge into a dense downtown, at any time of day and in any weather.

## Run it

```sh
npm install
node tools/fetch-assets.mjs   # only if public/assets is missing
npm run dev                   # http://localhost:8080
```

For production, use `npm run build && npm start`. Set `PORT` to change the port. Node 22 or later is needed.

## Play

| Key | Action |
| --- | --- |
| WASD / arrows | Drive |
| Space | Handbrake |
| R | Start a race for everyone in the room |
| C | Change camera |
| T / Y | Time of day / weather |
| Q | Quality: low, medium, high, ultra |
| M | Sound on/off |
| Backspace | Reset to the last gate |

A gamepad also works. To play with friends, share a room link such as `http://localhost:8080/?room=friday&name=Sam`. Rooms hold 8 drivers. `?room=offline` plays without a server connection.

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
- `src/game/`, `src/ui/`: input, networking, audio, HUD

Asset licences are in [CREDITS.md](CREDITS.md).
