# Visual QA

## Status, 26 December 2026

Fixed since the first release: tyres outside the bodywork, dark car flank at dusk, flat daylight, damp-looking wet roads on low quality, simple shop interiors, street furniture without collision, prop pop-in, black lawns and bridge anchorages at night, the pause on the first switch to daytime.

Still open:
- East-west streets stay fully shaded by day; land past the west railing and behind the headland is a flat, pale plane.
- AI drivers and traffic pass through light street furniture; rivals can lose time in dense traffic and ignore red lights.
- Pedestrians have no collision. A square hit on a lamp post stops the car dead.
- Replays do not rewind smoke, skid marks or knocked-over objects. Saving a photo can take several seconds.
- Sound has only been checked numerically. Difficulty, medals and the economy were tuned with scripted drivers.
- Not tested: a real gamepad, Safari, Firefox, Windows, more than two players in a room.

Frame time (production build, high, 1600x900, M1): bridge_hero 13.4 ms, street_night 14.8, downtown_day_high 13.6. Live median / p95: free drive 10.3 / 16.5, race 15.6 / 17.8, pursuit 12.4 / 14.1.

## Status at the first release

Reviewed on the finished build from all 14 cameras and a live two-player session. No browser errors. Most findings below are fixed. Still open:

- The side of the car facing away from the light is very dark at dusk (bridge_side, paint_close).
- The benchmark street is fully in shade at midday, so street_day looks a little flat, as does the daytime panorama.
- Pedestrians and shop interiors look simplified up close.
- Street furniture has no collision, and small items appear at 50-110 m.
- Rain ripples and tyre spray are stylised at high speed.
- The first switch to daytime can pause for about a third of a second.
- Low quality has no road mirror, so wet roads look damp rather than reflective.

The rounds below are the history.

Method: all 13 fixed shots at 1600x900, tier high, compared with `docs/shots/before` and with what a photograph would show; numbers from `node tools/qa.mjs <dir>`.
S1 = ruins the shot, S2 = clearly artificial, S3 = polish. Coordinates are pixels at 1600x900.

## Round 2 (19:15, everything in except new traffic cars, which had not been pushed)

The image is no longer the washed-out lavender baseline: contrast, sky, water, skyline, facades, road and street life are all large steps up. What is left, ranked:

| # | Sev | Owner | Shot | What is wrong | Suggested fix |
|---|---|---|---|---|---|
| 1 | S1 | cars | bridge_hero (270-430, 480-510), headland_sunset (985, 460), downtown_day_high (845, 786) | Traffic is still the baseline box with a second box on top; two identical red ones drive side by side. Now the least finished thing on screen | Push new bodies; vary type and colour between neighbours |
| 2 | S1 | paint | street_day (740-1060, 550-700), street_night same area | The body mirrors a coarse, stair-stepped cube map: a pixelated black grid and dotted noise crawl over tail and rear window. It reads as chrome with a broken texture, and as blue instead of graphite | Sample the local environment one or two mips blurrier (roughness floor near 0.12-0.18 on the base, clear coat never at mip 0), add mips and filtering to the probe, reduce env strength by day. With reflect, who owns the probe |
| 3 | S1 | paint | bridge_side (17.7 % crushed black), paint_close (23 %) | The flank facing the camera, sills, wheels and tyres merge into one black shape. In the side shot only a dotted highlight line describes the car | More fill on the lower body: reflect the lit deck and the barrier, lift the flake base, lighter rims and tyre walls. Aim for a median of 25-45/255 on the body |
| 4 | S2 | lighting, paint | street_day (740-1060, 690-740), bridge_side | Contact shadow is drawn twice: `makeBlob` in vehicles/hero.js and `carShadow` in render/headlights.js. The result is a pitch-black smudge, wider than the car even in daylight | Keep one of the two. Darkest value about 0.15 of the lit road, tight at the tyres |
| 5 | S2 | lighting | street_day (p50 38, p95 129), chase_overcast (p50 37, p95 122) | Midday street and overcast noon are as dark as evening; shop interiors look switched off by day | Raise sky fill and bounce in canyons, or +0.7 stop exposure for these two presets |
| 6 | S2 | paint | bridge_side (550-1300, 440-480) | The highlight along the shoulder line breaks into dashes | Specular aliasing on a tight crease: widen roughness by normal variance (fwidth) |
| 7 | S2 | road, weather | bridge_hero (420-820, 560-720) | Middle-distance road is covered in one-pixel horizontal dashes, bright and dark: ripple normals under-sampled at grazing angle | Fade ripples by fwidth from about 8 m, gone by 25 m; put the energy into roughness instead |
| 8 | S2 | road, weather | road_close (foreground), bridge_front (600-720, 510-560) | Drop rings are up to 40-50 cm across with hard embossed rims, more like stamped circles than drizzle | Maximum radius 12-15 cm, a third of the height, more and shorter-lived |
| 9 | S2 | gpu | bridge_aerial and bridge_hero cable lights, road studs in headland_sunset, glints on the car | One-pixel lights still become a small "x": the diagonal taps of `edge()` in post/final.js | Skip the filter on isolated local maxima |
| 10 | S2 | reflect | skyline (1339,73), (1391,89), bridge_aerial (721,225), (780,225) | Red beacons float in empty sky above the towers | Remove the `BRIDGE.towersZ` beacon line in skyline.js; the bridge has its own |
| 11 | S2 | buildings | street_night, facade_close (870-1600, 300-600) | Lobbies are flat colour bands with black cardboard people and grey slabs standing in them; the same lobby repeats bay after bay. Straight dark wall above, 20 % crushed black | Shade the interior (light falloff from ceiling, darker floor and back wall), vary depth and furniture per tenant, lower lobby brightness by a third, some light on the wall above |
| 12 | S2 | buildings | facade_close (1050-1240, 60-200) | Torn triangular shards of reflection on dark windows | Per-pane reflection offset is cut by the frame or parallax test; clamp it or fade to one flat sample |
| 13 | S2 | props | street_night (860-1050, 220-300), facade_close (560-680, 310-400) | The lamp-lit half of a tree is neon green, the other half solid black, with a hard border | Halve leaf transmission, desaturate towards olive under warm light, wider falloff, small ambient term |
| 14 | S2 | weather, lighting | chase_overcast (behind the hero), bridge_side (right) | Tail-light glow is a saturated red carpet reaching 4-5 m. The spray is much better than in round 1 but still two symmetrical fans | Cut intensity by half, shorten to about 2 m; break the symmetry of the fans |
| 15 | S2 | weather | bridge_side, chase_overcast | Streaks are parallel, evenly spaced and equally bright, a texture rather than rain. bridge_hero is now fine | Vary length, brightness and angle by a few degrees; thin out against plain sky |
| 16 | S2 | reflect | downtown_day_high (1040-1600, 760-900) | Daytime water shows blocky two-tone patches like a compressed image | Filter the wave normals with distance or pixel size, lower contrast of the sky term from above |
| 17 | S2 | road, props | downtown_day_high (0-900, 760-900) | Waterfront paving has a heavy black grid of about 4 m tiles visible from 200 m; the tree row is the same lollipop at equal spacing | Lighter joints that fade with distance, irregular tree scale and spacing, planting |
| 18 | S3 | lighting, buildings | headland_sunset (985,533), (1042,675) | Two small glowing orange dashes on the shaded road. They stay with the bridge and with the studs switched off, so probably sunlight leaking through gaps in shadow casters (not proven) | Check for gaps between facade casters, or raise the shadow bias or blur at sunset |
| 19 | S3 | lighting | downtown_day_high | Day panorama is flat: sun and shade sides of buildings nearly equal, pale haze | Lower ambient, stronger sun, slightly less day fog |
| 20 | S3 | props | street_day (1400-1560, 515-690) | Large plain cabinet right in front of the camera, no doors, labels or grime | Add detail or move it further from this shot's view |
| 21 | S3 | qa | skyline, bridge_front | Tower wash onset and truss lights | Done 22:47: softer onset, service lights every 45 m. The lights are faint in skyline and hard to tell from the city behind |
| 22 | S3 | qa | headland_sunset | Anchorage collar and wedge-shaped gap | Done 22:47: round collar, lintel flush with the side walls |
| 23 | S3 | qa | downtown_day_high | Pale concrete, patchy cable paint | Done 22:47: patches gone, concrete darker but still light in full sun |

Not covered: popping and temporal flicker cannot be judged from stills.

## Round 1 (18:57, interim) and what happened to it

| Finding | Owner | Status in round 2 |
|---|---|---|
| Headlight beam with a hard edge painting half the car grey | weather | fixed |
| Hero crushed to black | paint | better, still open (2-3) |
| Spray as pink discs cut by the bumper | weather | mostly fixed (14) |
| Real trademark on number plate and tyres | paint | fixed: invented plate, no lettering seen |
| Lights turning into an "x" | gpu | open (9) |
| Floating tower beacons | reflect | open (10) |
| Rain storm of long scratches | weather | fixed in bridge_hero, open elsewhere (15) |
| Dark midday street | lighting | open (5) |
| Box buildings, bare streets, coarse asphalt, lamps without arms | buildings, props, road | fixed |
| Box traffic | cars | open (1) |
| Orange, timber-like tower wash; cable collar hanging in front of the concrete | qa | fixed / replaced by a crude plate (22) |

## Living city, damage and new cars (2026-12-26)

Checked live: six people jumped clear on a busy pavement and none was ever inside the car; drivers honk and swerve; crossings held green never show green both ways and always pass through amber; all modes start and stop; two players in one room.

Cost against commit 8067d6c, measured in turns at 1600x900, high, on battery: 0 to 0.4 ms on the bridge, 0.1 to 1.1 ms in the city. City frames sit at 16-17.6 ms there, so adaptive resolution steps in more often.

Known flaws: pigeons and people are simple up close; the new cars have plainer paint and cabins than the coupe; a person squeezed between the car and a wall can be pushed into the wall.

## Textures and lighting (2026-12-26)

Compared from identical cameras by day, at night, at dusk and in rain; six pairs are in `docs/shots/textures.jpg`. Checked on the production build: no browser errors, race, time trial and pursuit start and stop, and two players in one room see each other. 60 automated tests pass. The map has no tunnel, so none was tested.

Fixed during the checks: camouflage-like damp patches, near-black wet roads, blurred waterfront paving, glowing paint on the two built cars, smeared shadows, broken reflections on towers, a pale fringe around the moving car, white leaves in wet daylight, and a 2.5 s freeze when switching to low (now 0.24 s).

Known limits:
- Faces are still stylised. Water, spray and splashes did not change, and the distant skyline barely did.
- Shop fronts still look patchy right up close.
- Ultra by day has occasional long frames. Shimmer in motion was only spot-checked.
- 54 of the new pedestrian signal posts have no collision.
- Textures are WebP, not KTX2: no encoder was installed. KTX2 would mainly save GPU memory.
- WebGPU was considered and left out: the materials are GLSL patches and would need rewriting.
