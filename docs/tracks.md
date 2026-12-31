# Tracks

Each track is plain data in `tracks/<id>.json` (types in `src/track/trackTypes.ts`).
The race simulation and the renderer both read it through `Track` (`src/track/track.ts`),
which has no three.js in it.

## Coordinates

- Metres, in plan view: **x east, z south** (down the drawing), height y up.
- The origin is the start/finish line.
- A top-down camera with "up" set to −z shows the track the same way round as the drawing.
- Along a route, **right of travel is (−tz, tx)**. Lateral offsets are measured to the right. Positive curvature is a right turn.

## Format

| Field | What it is |
|---|---|
| `paths.main` | The lap. It is closed and its points are about 6 m apart. A centripetal Catmull-Rom spline runs through them. |
| `paths.joker` | The joker route. It is open, leaves the main lap, and rejoins it. The split and merge points are found by projecting its ends onto the lap. |
| `paths.start` | The start spur holding the grid. It is open and ends on the lap a few metres **before** the start line. If it ends right on the line, some cars get a lap too many or too few. |
| `width` | Road width per route (m). |
| `surfaces.main` | `{from, to, type}` runs by distance along the lap (`asphalt`, `dirt` or `ice`). Anything not listed is asphalt. |
| `elevation` | `plane` (tilt), `bumps` (Gaussian hills and hollows), `ridges` (jumps) and `banks` (banked corners). `Track.heightAt(x, z)` is smooth everywhere, so the road, terrain and sim all agree. |
| `elevation.profiles` | Optional: road heights (m) along each route, evenly spaced from start to end. The ground on and beside the roads follows them, level from side to side, and runs smoothly from one road to the next where they are stacked on a slope (`src/track/roadProfile.ts`). Ridges and banks are added on top. |
| `elevation.tilts` | Optional, with `profiles`: how far each route leans to the side, spaced like its heights, in metres of height per metre across (above 0 with the left side higher, so a banked right-hander). The lean follows the road and turns about its centreline. Use it instead of `banks` where the banking should build up and fade out over a long stretch; `banks` only fits a perfect arc. Height only, like `banks`. |
| `elevation.ridges` | A crest across the road: centre `x, z`, travel direction `dirX, dirZ`, height `h`, a take-off ramp `up` metres long before the crest and a landing slope `down` metres long after it, fading out between `halfWidth` and `halfWidth + edge` to each side. Smoothstep profiles, so cars fly off the top instead of hitting a step. |
| `elevation.banks` | A banked corner: around the centre `x, z` the ground rises `slope` m per metre outwards from the circle of radius `r` (the corner's centreline), so the centreline keeps its height and the outside edge is higher. Full slope within `halfWidth` of that circle, fading out over `edge`; only between the angles `a0` and `a1` (radians, `atan2(z − cz, x − cx)`, going from `a0` towards increasing angle), easing in and out over `fade` radians. Height only: the sim's pace doesn't change, but the cars roll with the banking. A negative `slope` makes the bend off camber. |
| `tiltGrip` | Optional: bends where the tilt changes the grip, `{path, from, to, grip}` with `grip` as a share of the usual: below 1 off camber, above 1 on a steep bank. See "Tilted bends" in [race-sim.md](race-sim.md). |
| `elevation.bridge` | Optional, one per track: where the lap crosses over itself. The centre `x, z`, the direction of the road on top `dirX, dirZ`, a ramp `up` metres long, a `flat` deck and a ramp `down`, all from height `base` to height `top`. The land, and so the road underneath, stays as it would be without the bridge. Leave about 5.5 m between the two roads. `src/track/bridge.ts` draws the walls and the opening |
| `jumps` | `{path, s, note}` for each jump: where it is along a route. The sim only checks for take-off near these, and the TV director will use them in milestone 4. |
| `fords` | Optional `{path, from, to}` stretches where a route runs through shallow water. Cars throw up spray there (drawn with the tyre smoke's white puffs); their pace doesn't change. |
| `grid` | Rows of `perRow` behind the start line on `grid.path`, staggered. `Track.gridSlots()` turns this into positions. `slots` is 15 on every track (races of up to 15 cars, five rows of three); the back row has to fit on the start path, so `frontRowGap + 4 × rowSpacing + 2 × stagger` must stay a few metres under its length. |
| `scenery` | Tags for the 3D dressing (render only, the sim ignores them): `{type: 'theme', name}` picks the colours and plants (`highland`, `mediterranean`, `nordic`, `ardennes`, `cape`, `anatolia`, `laurentian`, `pampa`, `harbourfront`, `yas`, `alpine`, `luanda`, `rajasthan`, `outback`, `iceland`, `silverstone`, `jakarta`, `japan` or `smoky`, in `src/track/scenery.ts`); `{type: 'paddock', x0, z0, x1, z1}` is a flat service area with the team trucks; `{type: 'grandstand', path, from, to, side, tiers}` is a covered stand with crowd beside a route (bays that would sit on another road are left out; `path` may be a circuit id; `seats` colours the tiers); `{type: 'circuit', id, points, width, runoff, green, kerbs, walls}` is a decorative race track nobody drives on, with green edge bands, paved run-off, kerbs in the corners and walls with sponsor-coloured panels; `{type: 'apron', ...rect}` is flat paved ground; `{type: 'building', style, ...rect, face}` is a `pits` building (garages and a glazed floor facing `face`), the red race-control `tower`, a paddock of `motorhomes`, a red farm `barn` or `house` (gable roofs), or a grey race-control `cabin`; `{type: 'crowd', path, from, to, side, depth}` is spectators standing on the bank beside a route, thick at the fence and thinning out behind; `{type: 'landmark', style, x, z, dirX, dirZ, length, depth}` is a building at any angle (`old-pits`, `modern-pits`, `stand`, `chalet`, `farmhouse`, `restaurant`, `tents`, `trucks`, `bridge`, `digger`, `water`, `bleachers` (open stands with blue seats), `flags`, `screen`, `round-tower`, `white-hall` (the two buildings at Trois-Rivières), `mast`, in `src/track/landmarks.ts`; `istanbul-pits`, `istanbul-stand`, `turkiye-hill`, `rx-gantry`, `flagpoles`, `helipad`, in `src/track/istanbul.ts`; `argentina-flags` and `marker-posts` (striped posts at the spots in `points`), in `src/track/argentina.ts`; `ferris-wheel`, in `src/track/hongkong.ts`), its front starting at `x, z` and running along `dirX, dirZ` with its depth to the right of that; `{type: 'barrier', path, from, to, side, style, gap}` replaces the default wall along a stretch (`tyres` in painted blocks, `concrete` with optional sponsor cloths, red and white plastic `blocks`, a fenced `pitwall`, the one `shared` wall between two roads side by side, `armco` steel rails with the top one painted, or `none`; `fence: true` adds a wire fence behind concrete or blocks); `{type: 'kerb', path, from, to, side, width}` is a painted kerb, red and yellow unless `colours` says otherwise; `{type: 'ground', points, colour}` colours a patch of ground (`planted: true` makes it a park in a `city` theme, the only places trees grow there); `{type: 'harbour', shore, seaward, level, farShore, boats}` is open water beyond a shore line, with a quay, land opposite and boats (`src/track/harbour.ts`); `{type: 'skyline', towers}` is a city, each tower `{x, z, w, d, h, yaw, style, colour}` with `style` one of `box`, `setback`, `crown`, `pyramid`, `facets`, `gate`, `round`, `waist`, `wings` (`src/track/city.ts`); `{type: 'mountain', bearing, distance, width, height, cloud}` stands Table Mountain on the horizon and `{type: 'clouds', count}` puts clouds in the sky (`src/track/backdrop.ts`). `{type: 'paint', x0, z0, x1, z1, shapes}` paints areas (with stripes that follow their outline) and lines (with dashes for kerbs) flat on the ground from one texture (`src/track/groundPaint.ts`). For night tracks: `{type: 'floodlights', height, masts}`, `{type: 'lamps', height, points}` and `{type: 'palms', points}`, and the landmarks `yas-stand` (a tent-roofed stand along `points`, lit in `colours`), `yas-bridge`, `yas-hotel` and `apex-blocks` (`src/track/yas.ts`). For the Alps: `{type: 'peaks', distance, height}` is a ring of snowy peaks on the horizon (`src/track/backdrop.ts`), and the landmarks `swiss-chalet`, `church`, `swiss-flags`, `cable-car` and `cows` (at the spots in `points`) are in `src/track/alps.ts`. A theme's `snow` entry lays old snow on high ground. For open coasts: `{type: 'coast', shore, seaward, level, surf, boats}` is the sea beyond a shore line that has the land on its right (`src/track/coast.ts`): low ground shelves into the water as a beach, high ground stands as a cliff. A theme's `rock` entry colours steep faces in layers. The landmarks `jango` (the round race control), `baobabs` (at the spots in `points`, `length` is their height), `angola-flags`, `beach-boats` and `parasols` are in `src/track/luanda.ts`. `pit-house` and `cuca-bar` are in `src/track/luandaStreet.ts`, with `{type: 'curb', path, from, to, side, block, clear}`: raised black and white kerbstones beside a road, just inside its wall. `dashes: true` on a `circuit` paints a public road's centre line. For Rajasthan: `{type: 'pit', x0, z0, x1, z1, level}` drops the terrain (edges on whole 5 m) for a landmark that fills the hole, and the landmarks `stepwell` (fills a `pit`), `step-seats`, `fort-gate` (across the road, `length` from tower to tower), `fort-wall` (along `points`, `length` m tall), `fort-palace`, `dunes`, `camels`, `elephants`, `shamianas` (festival canopies) and `festival-flags` are in `src/track/rajasthan.ts`. For the outback: `{type: 'creek', points, width, level, colour}` cuts a dry, sandy creek bed into the plain, `{type: 'monolith', outline, height}` stands a giant bare rock on it (`far: true` for one on the horizon), and the landmarks `painted-stand` (a grandstand in dot painting), `australia-flags`, `roadhouse` (in `src/track/roadhouse.ts`), `roadhouse-sign`, `windmill`, `road-train`, `ghost-gums` and `kangaroos` (both at the spots in `points`) are in `src/track/outback.ts`. For Iceland (`src/track/iceland.ts`): `{type: 'glacier', edge, foot, height, cut?}` is ice over everything north of a front that runs west to east (`cut` carves a stretch of road through it, with ice walls and arches), `{type: 'pool', x, z, rx, rz, level, colour, shore, bergs}` is a small lake, `{type: 'river', points, levels, width}` is running water (a ford where it crosses a road), `{type: 'steam', vents, geysers}` is rising steam and geysers, and the landmarks are `turf-houses`, `black-church`, `iceland-flags`, `ponies`, `basalt-columns` and `geyser` (the mound a geyser stands on). |
| `cameras` | Cameras placed by hand for the broadcast: `{kind, path, s, lateral, height, aim?}` with `kind` one of `corner`, `jump`, `joker`, `start` (see `docs/broadcast.md`, "Placing cameras by hand"). The broadcast generates spots from each track's shape; a kind listed here replaces the generated ones of that kind. Empty on every track so far. |

Every track is listed in `src/track/tracks.ts`. The race view and track preview take `?track=track-02` and have a track picker; `npm run race` takes `--track track-02`; `npm run drama` runs every track (or `--track` for one).

## Track 1: Serra Alta (placeholder name)

Based on the layout of Pista Automóvel de Montalegre. It was traced from Luke's drawing,
`tracks/source/track-01-layout.png` (black = asphalt, yellow = dirt), by
`scripts/trace-track-01.ts`:

- The waypoints were placed by hand along each route, then snapped sideways onto the middle of the drawn band. Junction waypoints are left where they were placed.
- The scale is set so that the main lap is **1000 m**.
- The script writes `tracks/source/track-01-trace-check.png`, which draws the traced lines over the drawing (pink = lap, blue = joker, green = start spur).
- Run `npx tsx scripts/trace-track-01.ts` after changing waypoints or elevation, and `npx tsx scripts/track-info.ts` to print the numbers.

How the drawing was read:

- **Start:** the grid sits on the stub to the right of the white line. Cars run left (west) down the start straight.
- **Joker:** the far-left loop. The lap turns right up the inner link, while the joker carries on round the outer loop and rejoins on the infield. The joker is 202 m long and replaces 83 m of the lap. That is about 4–5 s at the estimated speeds, more than the spec's 2–3 s. It can be shortened later if racing shows it's too costly.
- **Surfaces:** 55% asphalt (the start straight, the joker area and the infield) and 45% dirt (the hill loop at the top right, then down to the finish).
- **Elevation:** the whole circuit sits on a hillside.
  - The start straight drops about 8.5% to the bottom hairpin.
  - The infield climbs back.
  - The dirt loop goes over the hill, then drops to the finish.
  - The total climb is 42 m. The steepest part is about 16%, on the dirt climb.
  - **The bottom hairpin** is two bends with 20 m of straight between them (a flat apex), then a gentle right back onto the straight, so neither the tight inside line nor the wide one is plainly right. It leans 20% into the bend (`elevation.tilts`, which follows the road and builds up and fades out over about 40 m, with no step on the way in or out), and `tiltGrip` gives it 1.2 times the usual grip.
  - **The jump:** a 1.2 m ridge across the dirt back straight at s = 914 m, with an 8 m ramp and a 30 m landing slope that matches the drop beyond. It sits on the straight so cars land before the left-hander. Cars fly about 0.85–0.9 s at racing speed.
- **Lap times:** about 47–48 s in the race sim.

## Track 2: Vall d'Or (placeholder name)

Based on the rallycross layout at Circuit de Barcelona-Catalunya. Traced from Luke's drawing,
`tracks/source/track-02-layout.png`, by `scripts/trace-track-02.ts`, the same way as track 1:

- The scale is set so that the main lap is **1130 m**.
- Waypoints with a third value of `1` keep exactly where they were placed. That's for junctions, and for two corners where the drawing is tighter than a car can sensibly take: the hairpin back onto the diagonal and the exit of the joker link. Both are laid out as arcs of about 10 m radius. Every corner on the lap is now 8.9 m or more, and the joker's tightest is 8.6 m.
- `tracks/source/track-02-trace-check.png` shows the traced lines over the drawing.

How the drawing was read:

- **Start:** the grid is on the long bottom straight. Cars run east, round the loop, and join the lap just before the line.
- **The lap:** from the line, up the diagonal (asphalt), round the upper dirt loop and along the dirt jump straight, onto asphalt to the joker split, through the inner link, the big right sweep onto the top straight, the left sweeper, the lower dirt section, then the hairpin back onto the diagonal.
- **Joker:** the outer box at the top right. The lap takes the inner link and the joker goes round the outside. The joker is 162 m long and replaces 61 m of the lap. A joker lap costs about 5.5 s, the same as on track 1.
- **Surfaces:** 60% asphalt and 40% dirt (the upper loop with the jump, and the lower section before the hairpin).
- **Elevation:** a gentle tilt with a rise under the upper dirt loop. The total climb is 7.5 m, so the track is much flatter than track 1.
  - **The jump (Salto):** a 0.8 m ridge on the dirt straight at s = 324 m, with a 10 m ramp and a 26 m landing slope. Cars fly about 0.8 s.
- **Scenery:** the `mediterranean` theme (dry grass, umbrella pines, hazy blue mountains), a big stand along the start straight, a long stand on the outside of the top straight, a stand in the infield beside the jump, and the paddock east of the start loop.
- **The Grand Prix circuit's final sector** (decoration only): the rallycross grid sits on the F1 straight that runs from turn 10 to the last corner, so the start spur is part of the F1 track. Behind the grid that straight carries on west under the red bridge (with its stair tower) and round the turn 10 hairpin. Where the rallycross turns off north, the F1 track carries on east into the last corner and comes back west along the main straight. The pit building, pit lane and F1 paddock sit between the two straights, with the red-and-white main grandstand opposite the pits and seated stands round the last corner and turn 10. The F1 pieces (`F1_WEST`, `F1_EAST` in `scripts/trace-track-02.ts`) start exactly on the spur. Their walls open where they meet a drivable road, and they sit just below the drivable roads, so the spur always draws on top. The rallycross paddock moved east, clear of the last corner.
- **Lap times:** about 48.5–50 s in the race sim.

## Track 3: Hell-Lanke

Based on Hell-Lånke in Norway. Traced from Luke's drawing, `tracks/source/track-03-layout.png`, by `scripts/trace-track-03.ts` (black is asphalt, grey is gravel):

- The scale is set so that the main lap is **1019 m**. The road is 16 m wide (the real one is wide, and it gave the passing the targets ask for).
- In two places the bands touch at a shallow angle (the grid straight merging with the lap, and the joker leaving it under the lap's band before turn 1), and the waypoints there are laid on the band centres measured from the drawing. Elsewhere the snapping only counts pixels of the band's own colour, so a grey band beside a black one doesn't pull the line across. `tracks/source/track-03-trace-check.png` shows the result.

How the drawing was read:

- **Start:** the grid is on the straight by race control at the bottom right, facing west. Its front row is 70 m before the merge, so all five rows fit on the 110 m straight. It merges with the end of the lap, and the timing line is just past the merge (the drawing's chequered flag is about 65 m earlier, on the lap's return).
- **The lap:** steeply uphill from the line to turn 1, the long right-hander up the west side, east to the turn 3 hairpin (left), back west and up through turns 4 and 5 to the banked gravel hairpin at the top (turn 6), the long gravel descent through turns 7 and 8, east to the turn 9 hairpin at the far right, then very steeply back up to the line.
- **Joker (2a):** all gravel. It leaves on the outside before turn 1, runs out west to a banked hairpin and rejoins after turn 1. It is 255 m long and replaces 155 m of the lap.
- **Surfaces:** 78% asphalt and 22% gravel on the lap, as drawn (Luke's figure for the real track is 63/37; the drawing has the gravel at turn 6 and down the descent only).
- **Elevation:** about 32 m from the bottom of turn 9 to the top of turn 6. Heights are set at points along each route and fitted with smooth bumps over a level base, with level shoulders beside every road so a road is flat across unless banked.
  - The climb from the line to turn 1 is 9–13%; the grid itself climbs about 6%.
  - Turn 6 is banked about 25% (14°) right through the hairpin; the joker's far end about 10%. The banking follows the road (`elevation.tilts`), and builds up and fades out over 45 m at turn 6 and 30 m on the joker, so there are no ruts on the way in or out.
  - Everywhere else the road is level from side to side. Its height along the lap (`elevation.profiles`) is the land's, evened out over about 7 m either way.
  - Out of turn 9 the lap climbs at up to 20%, the steepest piece of road in the game.
- **Scenery:** the `nordic` theme (lush green banks, grey gravel, dense tall spruce with a few birches, forested hills all round), a terraced stand along the grid, crowds on the grass banks (the start climb, turn 1, turn 3, the top of turn 6, the descent and turn 9), race control behind the grid, the paddock east of it, and red farm buildings on the hillsides.
- **Lap times:** about 43.5 s in the race sim.

## Track 4: Spa-Francorchamps

The rallycross circuit at Spa-Francorchamps in Belgium. Traced from Luke's drawing, `tracks/source/track-04-layout.png`, by `scripts/trace-track-04.ts` (black is asphalt, yellow is gravel), with Luke's photos and the event's poster map as references for the rest:

- The scale is set so that the main lap is **913 m**. The road is 14 m wide (12.4 m in the drawing) and the joker 11 m.
- `tracks/source/track-04-trace-check.png` shows the traced lines over the drawing.

How the drawing was read:

- **Start:** the grid is on the old Formula 1 start straight, beside the old pits, facing down the hill. It merges with the end of the lap on the gravel, and the timing line is just past the merge (the poster's chequered flag is about 80 m earlier, on the lap itself).
- **The lap:** left through Eau Rouge, up the Raidillon to the tight left hairpin at the top, back down the other side of one shared wall, right into the wide outer loop in the valley, then the gravel diagonal to the line.
- **The top of the hill departs from the drawing** (Luke asked for it): the climb and the way back down run side by side, 15.5 m between centrelines, with one wall between them, and the hairpin turns round the end of that wall on a radius of about 7 m (it was 9). `CLIMB`, `TWIN_PX` and `TOP` in the script lay it out.
- **Joker:** the tight inner loop, plus a chicane. The lap turns right at the bottom of the hill and the joker goes straight on. As drawn it is shorter than the loop it replaces, and with the racing lines in PR 18 it was quicker too, so Luke chose to add a chicane on the way up (`CHICANE` in the script): a detour into the infield between tyre walls. The joker is now 350 m long and replaces 361 m of the lap. It costs about 2.5 s with PR 18's racing lines (about 6 s without them), within the spec's 2 to 3 s.
- **Surfaces:** 60% asphalt and 40% gravel (Luke's figures). The drawing gives 62/38, so the gravel of the outer loop starts a little earlier than drawn.
- **Elevation:** about 30 m from the bottom of Eau Rouge to the hairpin.
  - The climb reaches about 21% (the real Raidillon is almost 18%), and the way back down reaches about 24%, the steepest road in the game.
  - The outer loop's far bend is banked about 12%.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.4 m ridge on the gravel diagonal at s = 843 m, after the joker rejoins and before the line. Cars fly about 0.5 s.
- **Scenery:** the `ardennes` theme (soft greens, golden-brown gravel, spruce and broadleaf woods).
  - Eau Rouge and the Raidillon have red and yellow kerbs, a concrete median with sponsor cloths that turns into black and yellow tyres, and red and yellow tyre walls round the outside. The pit exit runs up the outside behind a strip of grass, and the stream passes below.
  - The old pits stand beside the grid: garages, balconies on red steel frames with spectators, the taller tower with its brown roof, the pit wall and fence, the pit lane and the dark bridge over the straight. Behind them are tents, trucks, farmhouses and the modern Formula 1 pits; below Eau Rouge are the timbered house and the restaurant.
  - The Formula 1 track carries on (decoration only) up to La Source and from the hairpin towards Kemmel.
  - The big stand looks over the joker and the outer loop; a second one is at the top of the hill by the hairpin.
- **Lap times:** about 38.5 s in the race sim.

## Track 5: Cape Town

The rallycross circuit at Killarney International Raceway, Cape Town, South Africa. Traced from Luke's drawing, `tracks/source/track-05-layout.png`, by `scripts/trace-track-05.ts` (black is asphalt, yellow is dirt), with Luke's photos and two event maps as references:

- The scale is set so that the main lap is **1067 m**, the published length of the real circuit (Luke had no measurement). The road is 14 m wide (11.5 m in the drawing) and the joker 11 m.
- `tracks/source/track-05-trace-check.png` shows the traced lines over the drawing. The far side of the joker is laid 1 to 2 m further out than drawn, to leave room for the blocks between it and the lap.

How the drawing was read:

- **Start:** the grid is on the stub at the bottom, facing left. It merges with the end of the lap, and the timing line is just past the merge.
- **The lap:** the long right-hander at the far left (turns 1 and 2), onto the dirt, left (turn 3), over the jump, the back straight, the tight right-left (turns 4 and 5), the dirt loop (turn 6), back along the middle, and left-right (turns 7 and 8) onto the start straight.
- **Joker (6a):** the long asphalt loop outside the dirt loop, then dirt to the merge. It is 371 m long and replaces 278 m of the lap. A joker lap costs about 4 s.
- **Surfaces:** 61% asphalt and 39% dirt, as drawn (the real one is 60/40).
- **Elevation:** almost flat, 2.3 m in all.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.93 m ridge on the dirt after turn 3 at s = 349 m, where the real track has its jump. Cars fly about 0.75 s (Luke asked for 0.7 to 0.8 s).
- **Scenery:** the `cape` theme (green and straw grass, orange sand, a few flat-topped trees, a deep blue sky).
  - Table Mountain stands up and to the left of the drawing with cloud along its top, and Lion's Head to the right of it. It is drawn larger than life, so it reads in the TV cameras.
  - The grass bank along the back straight is full of spectators, with teal flags along the top and the big screen. Blue open stands are outside the joker and turn 1.
  - Red and white blocks, red and white kerbs, orange tyres inside the dirt loop, and sponsor cloths with a wire fence behind them.
  - Killarney's main circuit carries on from the back of the grid and round to the start straight, and pieces of it cross the infield (decoration only). The paddock and pits are below the start straight.
- **Lap times:** about 44.5 s in the race sim.

## Track 6: Istanbul Park

The rallycross circuit at Istanbul Park, Türkiye. Traced from Luke's drawing, `tracks/source/track-06-layout.png`, by `scripts/trace-track-06.ts` (black is asphalt, yellow is dirt), with Luke's circuit map, aerial photo and trackside photos as references for the rest:

- The scale is set so that the main lap is **1346 m**. The road is 14 m wide (9.3 m in the drawing) and the joker 12 m.
- `tracks/source/track-06-trace-check.png` shows the traced lines over the drawing.

How the drawing was read:

- **Where it sits:** the drawing's bottom straight is the Formula 1 main straight, its long diagonal is the F1 back straight, and the joker is F1 turn 12.
- **Start:** the grid is on the stub at the right, in front of the F1 pit building. It merges with the end of the lap, and the timing line is just past the merge.
- **The lap:** left (turn 1), over the rise and down the back straight, left through the link, right and left (F1 turns 13 and 14) onto the main straight, the hairpin left off it onto the dirt, then the dirt infield with its tight right-hand hairpin, and back to the grid straight.
- **Joker:** the lap takes the link and the joker carries on round F1 turn 12. All asphalt. It costs about 2.9 s as drawn.
- **Surfaces:** 58% asphalt and 42% dirt (Luke's figures). The drawing gives 57/43, so the dirt ends 9 m earlier than drawn.
- **Elevation:** about 9 m in all: down the back straight to the joker, up through turns 13 and 14, and a gently rolling infield. The steepest road is about 7%. There is no jump, because none of the references show one.
- **Scenery:** the `anatolia` theme (sun-bleached grass, golden-brown earth, dark oak woods, blue hills).
  - The pit building (`src/track/istanbul.ts`): the end tower with its arched blue windows, the dark screens with the Formula 1 and FIA boards (drawn in code, `formula1` and `worldChampionship`), terraces full of spectators and the white tent roof on steel booms; the lower wing and the terracotta gatehouse beside it; the garages with their row of white tents; and the second tower at the far end.
  - The main grandstand with its long white roof on blue trusses, and open stands down to turn 14 and outside turn 13.
  - The hillside inside turn 1, facing the grid, with the tiled Türkiye letters and the flag.
  - Blue-topped armco all the way round, the F1 main and back straights carrying on (decoration only), the pit lane, the paddock and a rallycross gantry.
- **Lap times:** about 64.5 s in the race sim (the real lap record is 1:01.479).

## Track 7: Trois-Rivières

The rallycross circuit at Trois-Rivières in Quebec, Canada. Traced from Luke's drawing, `tracks/source/track-07-layout.png`, by `scripts/trace-track-07.ts` (black is asphalt, yellow is dirt), with Luke's photos as references:

- The scale is set so that the main lap is **1370 m**, the published length of the real circuit (Luke had no measurement). It is the longest lap so far. The road is 14 m wide (12.7 m in the drawing) and the joker 12 m.
- `tracks/source/track-07-trace-check.png` shows the traced lines over the drawing. Only the joker departs from it.

How the drawing was read:

- **Start:** the grid is on the stub at the top left, facing right, and the lap runs clockwise. The timing line is just past where the stub merges with the lap.
- **The lap:** the long front straight, right (turn 1), down the hill, through the kink and the right-handers at the bottom, onto the dirt, the left hairpin, the dirt back straight, right and out onto the asphalt, back up round the far left, and onto the front straight.
- **Joker:** round the outside of the dirt hairpin. Luke asked for it to be a bit longer than drawn, but still short. `JOKER_TURN` in the script sets it: it reaches about 8 m further up the hill, is 211 m long and replaces 154 m of the lap. It costs about 3.5 s in the race sim (2.8 s at the size drawn), the least after Spa.
- **Surfaces:** 69% asphalt and 31% dirt, as drawn (the published split is 59/41).
- **Elevation:** the front straight is on a level shelf and the dirt back straight lies about 8 m below it. The lap drops up to 8% after turn 1, and the dirt runs downhill from the hairpin to the back straight.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.85 m ridge on the dirt back straight at s = 785 m, in front of the white building. Cars fly about 0.75 s. It isn't in the drawing (the real circuit has three).
- **Scenery:** the `laurentian` theme (dark brown dirt, deep green grass, thick forest).
  - `forest` in the theme plants several times as many trees round the track as elsewhere, and covers the hills out to 1.4 km with big plain ones. The infield is kept open for the TV cameras, apart from one small wood.
  - The round tower stands by the start line at the end of the long covered stand. The blocky white building with red windows, and the flags of Canada and Quebec, stands along the back straight behind a row of tents.
  - Concrete walls with sponsor cloths and wire fences line most of the lap, as on a street circuit. A steel mast stands to the west.
- **Lap times:** about 53 s in the race sim.

## Track 8: Argentina

A rallycross circuit at an Argentine autódromo, after the World RX of Argentina. Traced from Luke's drawing, `tracks/source/track-08-layout.png`, by `scripts/trace-track-08.ts` (black is asphalt, yellow is dirt), with Luke's photos as references for the look. His event map shows a different layout (Buenos Aires), so it was only used for the surroundings:

- The scale is set so that the main lap is **952 m**. Luke had no measurement and asked for the smaller end of the tracks, but not the smallest. 952 m is a length published for the Rosario circuit (the same page also says 1,033 m), and only Spa is shorter. The road is 14 m wide (10 m in the drawing) and the joker 11 m.
- `tracks/source/track-08-trace-check.png` shows the traced lines over the drawing.

How the drawing was read:

- **Start:** the grid is on the stub at the top left, facing right, and the lap runs clockwise. The timing line is just past where the end of the lap joins the straight.
- **The lap:** the front straight, the long right-hander, left onto the dirt straight and over the jump, the kink, the short asphalt link, right onto the long dirt curve, up the asphalt diagonal, the left hairpin, the long right-hander on dirt, and right onto the front straight.
- **Joker:** the drawing doesn't say which of the two roads at the bottom is the joker. The lap takes the long outside curve, and the joker is the twisty road inside it. They are almost the same length (236 m against 230 m), but the joker's tight corners make it cost about 5 s, much like tracks 1 and 2 and more than the spec's 2 to 3 s.
- **Surfaces:** 45% asphalt and 55% dirt, as drawn. It has the most dirt of all the tracks.
- **Elevation:** almost flat, about 3 m in all.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.85 m ridge on the dirt straight at s = 296 m. Cars fly about 0.75 s. It isn't in the drawing; the event map marks one on its own dirt straight.
- **Scenery:** the `pampa` theme (yellow-green grass, dark brown dirt, dark broadleaf woods, a flat horizon).
  - Blue and white tyre walls round the outside of the bends and yellow and orange marker posts inside the dirt corners, as in Luke's photos.
  - The big stand and the pit building along the front straight, a second covered stand and open seats round the long dirt right-hander, open seats outside the joker, and rows of Argentine flags.
  - The autódromo's own road circuit runs round the outside, with the links the rallycross borrows its asphalt from (decoration only).
- **Lap times:** about 42 s in the race sim.

## Track 9: Hong Kong

The rallycross circuit on the Central Harbourfront, Hong Kong. Traced from Luke's event map, `tracks/source/track-09-map.jpg`, by `scripts/trace-track-09.ts`. The waypoints follow the white centre line on the map. The script also draws the layout in the style of the other tracks, `tracks/source/track-09-layout.png` (black is asphalt, yellow is dirt):

- Luke sent two maps and chose the longer lap, with the out-and-back to the hairpin on Lung Wo Road. The shorter map marks the surfaces, so the dirt and asphalt come from that one.
- The scale is set so that the main lap is **1225 m**, the published length of the full circuit (the 2023 event ran a shortened 802 m lap). The road is 14 m wide and the joker 10 m.
- `tracks/source/track-09-trace-check.png` shows the traced lines over the map. Only the joker departs from it.

How the map was read:

- **Start:** the grid is on the stub at the right, facing left, and runs 120 m to the timing line under the gantry.
- **The lap:** left (turn 1) and right (turn 2) on dirt, left onto Lung Wo Road (turn 3), out to the tight hairpin (turn 4) and back down the other side of one shared concrete wall, right (turn 5), up the street to turn 6, onto the dirt, over the jump and right round turn 7 to the line.
- **Joker (7a, 7b, 7c):** all dirt, inside turn 7. As drawn it cost no time at all (under 0.1 s in the race sim), so 7a to 7b is a sharper left-right than drawn and 7c is a little tighter. It now costs about 2.2 s, within the spec's 2 to 3 s. It is 219 m long and replaces 249 m of the lap.
- **Surfaces:** 64% asphalt and 36% dirt.
- **Elevation:** dead level (reclaimed land), 3 m above the water.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.64 m ridge in the box marked on the map, at s = 1005 m. Cars fly about 0.75 s.
- **Scenery:** the `harbourfront` theme (pale paving, brown sand on the event ground, parks with trees).
  - Victoria Harbour with a promenade, two Star Ferries and two red-sailed junks, and Kowloon opposite.
  - The observation wheel by the piers.
  - The skyline: the two IFC towers, Exchange Square, Jardine House, HSBC, Cheung Kong Center, the Bank of China, Lippo Centre, the government offices at Tamar, the convention centre and Central Plaza by hand, with about 150 plain towers around them. Positions are arranged for the TV cameras, not surveyed.
  - Reused from other tracks: covered stands, bleachers, the rallycross gantry (its board takes a `label` now), the screen, tents, trucks, feather flags, tyre walls, concrete with sponsor cloths and fences, and Spa's shared wall.
- **Cost:** the whole city is one mesh of about 5,000 triangles with one 32 x 32 px window texture, drawn in one call, with no shadows. The harbour, quay and boats add about 9,000. In the track preview the scene is about 335,000 triangles, against 262,000 for Hell-Lanke (the lightest) and 725,000 for Trois-Rivières (the heaviest).
- **Lap times:** about 51.5 s in the race sim.

## Track 10: Abu Dhabi

The rallycross circuit at Yas Marina, and the first track raced at night. Traced from Luke's drawing, `tracks/source/track-10-layout.png` (enlarged three times), by `scripts/trace-track-10.ts` (black is asphalt, yellow is sand), with Luke's event map, satellite picture and photos as references:

- The scale is set so that the main lap is **1200 m** (Luke's figure). The road is 15 m wide and the joker 12 m.
- The satellite picture shows a different rallycross layout, so only the drawing and the event map set the route. Laid over that picture, the drawing's hairpin and both its straights land on the Formula 1 track, so the grandstands, the other Formula 1 roads and the blue run-off are traced from it in the same coordinates.

How the drawing was read:

- **Start:** the grid is on the stub at the bottom, facing right. It merges with the end of the lap just before the timing line.
- **The lap:** left off the start straight, right onto the short straight, the Formula 1 hairpin in front of the big stand, the long back straight, left and right through the link onto the sand, over the jump, round the far left hairpin, and down the long sand diagonal to the line.
- **Joker:** the inner road, all asphalt, rejoining along the start straight. It costs about 3.3 s.
- **Surfaces:** 63% asphalt and 37% sand (Luke's figures). The drawing gives 70/30, so the sand runs on round the top left corner, starts in the far left hairpin, and the diagonal's is a little longer at both ends.
- **Elevation:** almost flat, about 2.5 m in all.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 1 m ridge on the asphalt between the two stretches of sand along the top. The event had a jump section, but none of the references show where, so the place is a guess.
- **Scenery:** the `yas` theme. The hairpin grandstand and the one by the grid under white tents, lit from green through orange to red and in blue and violet; the white bridge over the grid; the hotel under its violet lights on the horizon; palms, street lamps, floodlight masts; orange sponge blocks and teal posts on the apexes.
- **Lap times:** about 52.5 s in the race sim.

## Track 11: Switzerland

A custom alpine circuit, and the first track that isn't a real place. Luke chose from three concepts and marked up a mix of two: "The Pass" (five stacked hairpins up a mountain) with the summit joker and banked dirt chute of "The Bob Run". `tracks/source/track-11-layout.png` is the drawing Luke approved. `scripts/make-track-11.ts` builds the track from lists of corners (position and radius) and of heights, so there is nothing to trace.

- **Size:** the lap is 1283 m, the road 14 m wide and the joker 11 m.
- **Start:** the grid is on the stub at the bottom left, facing right, and the lap runs anticlockwise. The timing line is just past the merge.
- **The lap:** the start straight in the valley, five hairpins up the pass, the top straight on dirt with the jump, left, and the banked chute back down to the valley.
- **Joker:** it leaves the top straight before the jump, climbs over the summit and drops into the top of the chute, so a joker lap misses the jump. It is 243 m long and replaces 190 m of the lap. It costs about 4 s.
- **Surfaces:** 64% asphalt and 36% dirt. The joker is asphalt, apart from its two ends where it lies on the lap, which are dirt like the lap (Luke asked for that).
- **Elevation:** 61 m on the lap, the most of any track (Serra Alta has 42 m), and the joker's summit is about 6 m higher still. The steepest road is about 25%, down the chute.
  - Smooth bumps make the mountainside. The roads follow their own heights (`elevation.profiles`), so they are flat from side to side (Luke asked for that on the hairpins).
  - The chute's four bends are banked 20% (11°).
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.8 m ridge on the top straight at s = 830 m. Cars fly about 1 s.
- **Scenery:** the `alpine` theme (green meadows, dark spruce, snow lying above the summit).
  - Snowy peaks all round, with a tall horn to the north.
  - A village with a church in the valley, farms on the slopes, and a hut at the summit.
  - The cable car runs from the valley to the summit across the infield, and cows graze between the roads.
  - Steel rails line the pass, tyres the hairpins, and white and ice-blue blocks the chute.
  - Two stands on the start straight, and crowds on the banks at the hairpins, the jump, the chute and the joker.
- **Lap times:** about 58 s in the race sim.

## Track 12: Angola

A custom circuit in the red dirt on the coast near Luanda. Luke mixed three concepts: "Beach run" as the base, the baobab joker of "Baobabs" and the infield jump of "Clifftop". `tracks/source/track-12-layout.png` is the drawing Luke approved. `scripts/make-track-12.ts` builds it the same way as track 11, with the shared helpers in `scripts/lib/trackDesign.ts`.

- **Size:** the lap is 1360 m, the road 16 m wide and the joker 12 m.
- **Start:** the grid is on the stub at the top right, facing down the drawing, and the lap runs clockwise.
- **The lap:** the start straight between the stands, right (turn 1), left over the top (turn 2), a fast run down through the cliffs to the beach, flat out along the sand, back up through the cliffs, and the infield with the jump and two U-turns.
- **Joker:** it carries straight on at turn 1, loops round and rejoins before turn 2. It is 173 m long, replaces 96 m of the lap and costs about 5 s.
- **Surfaces:** 86% dirt and 14% asphalt (the start straight). The joker is all dirt.
- **Elevation:** 14 m from the cliff tops to the beach, downhill all the way from turn 1 to the sea. The roads follow `elevation.profiles`, so they are flat from side to side.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 0.9 m ridge on the infield straight at s = 1025 m. Cars fly about 0.9 s.
- **Scenery:** the `luanda` theme (red earth, dry grass, flat-topped acacias).
  - **Race control** is a round building modelled on a Chokwe *jango*, the thatched meeting house, with *sona* line drawings on the wall and forecourt, concrete sun-shades like Luanda's modernist blocks, and a spire after the Agostinho Neto mausoleum.
  - **The street** (from Luke's photos of Luanda): the asphalt is a public road that the track borrows. It carries on behind the grid towards the city, and straight ahead where the lap turns right at turn 1 (two decorative `circuit` tags, with `dashes`). Raised kerbstones painted black and white run along the outside edge, just inside the wall, wherever the road is asphalt (`curb` tags): the grid, the start straight and the street beyond both ends, but not the dirt or the joker. They start 1.35 m outside the road, so no car reaches them.
  - **The pit building** (`pit-house`) is 90 m long and stands along the back of the paddock, with the team trucks parked in front: two floors, painted blue, garages below, floor-to-ceiling glass above, and a hipped roof in terracotta tiles.
  - **The VIP lounge** (`cuca-bar`) is across the street from turn 1: the yellow Cuca bar with its long sign, "SOMOS Cuca" on the street wall, and a walled terrace with parasols. Cuca is a real beer brand; the label is drawn in code.
  - Two stands along the outside of the start straight with baobabs behind them, and a very big baobab inside turn 1.
  - The tide is out (Luke asked for that, since Angola's tides are strong): about 45 m of sand between the road and the sea, dark and wet near the water. `TIDE` in the script moves the waterline.
  - The beach has cliffs at both ends, surf, painted fishing boats, thatched parasols, palms and a crowd. Luanda's towers stand across the bay.
  - Tyre walls are in the flag's red, yellow and black.
- **Lap times:** about 57 s in the race sim.

## Track 13: Australia

A custom outback circuit round a giant red rock. Luke mixed three concepts: "The Rock" as the base, the round elbow, tip hairpin and dry creek of "Boomerang", and the roadhouse joker of "Road Train". `tracks/source/track-13-layout.png` is the drawing Luke approved (the creek has since been made longer). The joker has moved since: `tracks/source/track-13-joker.png`. `scripts/make-track-13.ts` builds it with the shared helpers in `scripts/lib/trackDesign.ts`.

- **Size:** the lap is 1402 m. The road is 20 m wide, which leaves room to pass, and the joker 13 m.
- **Start:** on the highway at the bottom left, facing right on the drawing. The lap runs anticlockwise.
- **The lap:** flat out down the highway, onto the dirt and out to the tip hairpin (turns 1 to 3), up the long right side and over the jump into the dry creek, past the roadhouse, round the elbow at the top (turn 4), and down to the last corner (turn 5) and back onto the highway.
- **Joker:** leaves on the outside after turn 3, goes round the back of the roadhouse, drops into the dry creek beside the jump and rejoins on the way into the elbow. It is 381 m long, replaces 335 m of the lap and costs about 3.8 s.
  - The first joker was on the left side. Cars came out of it at 98 km/h among cars doing 147, right where the racing line runs.
  - Now they rejoin at 113 km/h beside cars doing 107, on the outside while the racing line is on the inside. Over 30 dry races with 15 cars that took contact at the rejoin from about 1.7 to 0.4 a race, and hard hits over the whole lap from 3.3 to 1.8.
- **Surfaces:** 22% asphalt (the highway) and 78% dirt.
- **Elevation:** nearly flat, 5.6 m in all. The one jump is a 0.65 m ridge on the creek's bank, and cars fly about 0.8 s down into the bed.
- **Scenery:** the `outback` theme (red earth, spinifex, scattered trees, red dust).
  - **The rock** is 38 m tall and fills the infield. Domes stand on the horizon.
  - **The creek** starts behind the rock, crosses the lap at the jump and runs about 500 m out into the desert, lined with ghost gums.
  - **The grandstands** are painted all over in dots, in the spirit of Central Desert painting. The patterns (rings, tracks and bands) are drawn in code from a seed. They copy no artwork and tell no story. The Aboriginal and Australian flags fly in turn along the highway.
  - **The roadhouse** (`src/track/roadhouse.ts`) stands between the lap and the joker: The Thirsty Roo, a two-storey pub with a crowded balcony all round, an old ute on the roof, a fuel stop, tables under umbrellas and an 11 m fibreglass kangaroo in sunglasses and boxing gloves. The name and signs are invented.
  - Beside it are its tall sign and a windmill. A road train is parked at the grid. The highway carries on into the desert at both ends.
- **Lap times:** about 46 s at best in the race sim.

## Track 14: India

A custom desert circuit in Rajasthan. Luke mixed three concepts: "The Fort Gates" as the base, its three gates sunk into the pit of "The Stepwell", and the four jumps of "The Dunes" on the way home. `tracks/source/track-14-layout.png` is the drawing Luke approved. `scripts/make-track-14.ts` builds it with the shared helpers in `scripts/lib/trackDesign.ts`.

- **Size:** the lap is 1320 m, the road 16 m wide and the joker 12 m.
- **Start:** the grid is at the bottom left, facing right on the drawing, and the lap runs anticlockwise.
- **The lap:** the start straight, left (turn 1), down through the gates into the stepwell and round the pool (turns 2 to 5), up to the fort and in through its south gate, left along the courtyard (turn 6), out of the west gate, round the top loop (turns 7 to 9) and down the dune straight to turn 10.
- **Joker:** it carries straight on into the fort's courtyard and swings back to the lap before the west gate. It is 230 m long and costs about 3.5 s.
- **Surfaces:** 53% asphalt (from the line to the fort) and 47% dirt. The joker is asphalt until it rejoins on the dirt.
- **Elevation:** 26 m from the bottom of the stepwell to the fort. The start straight is 10 m up, and the climb out of the well is about 15% at its steepest. The roads follow `elevation.profiles`, so they are flat from side to side.
  - **The jumps:** four 0.65 m ridges, 68 m apart, down the dune straight. Cars fly about 0.6 s off each.
- **Scenery:** the `rajasthan` theme (golden sand, a few thorn trees).
  - **The stepwell** follows Chand Baori: zigzag flights of steps down to a square pool. Spectators sit on stone seats cut into the walls round the outside.
  - **The fort** has battlements, round towers, five domed gates over the road (three in the stepwell, two in the fort's walls) and a long palace with hanging balconies.
  - Crescent dunes, camels, stone elephants, striped festival canopies and strings of flags. Tyre walls are in the flag's saffron, white and green.
- **Lap times:** about 52 s in the race sim.

## Track 15: Iceland

A custom circuit in Iceland's black volcanic sand. Luke circled the best parts of three concepts (the banked crater with the joker on its rim, the big geyser, the glacier with its river) and picked the third of three ways to join them, "The ice volcano". The drawing is `tracks/source/track-15-layout.png`; `scripts/make-track-15.ts` builds it from corners and heights.

- **The lap** is **1186 m**, 16 m wide: west along the start straight, right, up over the jump, right round the inside of the crater, down through the river, and round the geyser back to the start.
- **Crater:** a half circle of 90 m radius, banked 24%, with a steaming hot lake 10 m below.
- **Joker:** climbs to the rim, 5.5 m above the lap, and is banked 28% round the top. There the glacier has come over the rim: the road is cut through it for 136 m, with an ice wall up to 10 m high on the outside, a low ice ledge towards the lap and three ice arches overhead. 170 m of the road is ice. It is 468 m long, replaces 397 m of the lap and costs about 4.6 s. Luke asked for the banking, the extra ice and the glacier look after seeing the first version.
- **Ice** is a surface of its own, with 60% of the grip of dirt. The joker's is the only ice in the game so far.
- **Surfaces:** 81% gravel and 19% asphalt.
- **Elevation:** 10 m, from the ford up to the crater. The jump is a 0.7 m ridge on the climb (cars fly about 0.7 s).
- **Differs from the drawing:** the joker runs 20 m outside the lap instead of 17 m, to leave room for the bank between them.
- **Scenery** (`src/track/iceland.ts`): the glacier and its ice blocks, the ice lagoon, the river and ford, steam vents, a geyser that goes up every 13 seconds, basalt columns, turf houses, a black church, ponies and Icelandic flags. The steam moves on the graphics card, on the page's clock rather than the race's, so it keeps rising while a race is paused.
- **Lap times:** about 47 s in the race sim.

## Track 16: Mexico

A custom stadium circuit where the lap crosses over itself. Luke picked the concept "Over and under" and added a tight S-bend after the joker, two small jumps, a plain bridge and the pyramid. `tracks/source/track-16-layout.png` is the drawing Luke approved. `scripts/make-track-16.ts` builds it with the shared helpers in `scripts/lib/trackDesign.ts`. The bridge over the lap and the packed stands take a little inspiration from Wild Horse Pass in Arizona; nothing is copied from it.

- **Size:** the lap is 1227 m, the road 16 m wide.
- **The lap:** the start straight in front of the main stand, a banked left (turn 1), turn 2 onto the dirt, the banked top corner (turn 3), the tight S-bend (turns 4 and 5), two jumps, under the bridge, round the loop to the left, and over the bridge back to the line.
- **Joker:** it goes round the outside of turn 3. It is 248 m long and costs about 3 s.
- **Surfaces:** 64% dirt, 36% asphalt.
- **Elevation:** 7 m from the underpass (2.6 m below the ground) to the top corner. The bridge deck is 3 m above the ground, with gentle ramps, so cars drive over it without taking off.
  - **The jumps:** two 0.6 m ridges on the run down to the underpass. Cars fly up to about 0.75 s.
- **Scenery:** the `mexico` theme (warm clay, straw-coloured grass, purple jacarandas, clear sky).
  - **The stadium:** twelve blocks of painted seats with a packed crowd (`estadio`), and strings of cut-paper banners over the road (`papel-picado`).
  - **The pyramid** (`step-pyramid`) is 65 by 90 m, with eight steps, stairs on every side and a painted temple. It is made up, after the stepped temples of central Mexico. It stands left of the joker, so it shows behind the cars.
  - A giant flag (`mexico-flag`), a painted sugar skull inside the loop (`calavera`), marigolds, agaves, cardón cactuses and a smoking volcano on the horizon (`volcano`).
- **Lap times:** about 50 s in the race sim.
- **Race numbers** (60 races, 10 cars): 5.7 overtakes, a lead change in 53% of races, half won by under 1.5 s. With 15 cars: 13.6 overtakes (24 races).

## Track 17: USA

A custom hillside circuit with two huge jumps. Luke combined the concepts "The Canyon" and "The State Fair", moved the grid to a straight of its own below corner 1, and made corner 5 a raised bank like a dirt oval's. `tracks/source/track-17-layout.png` is the drawing Luke approved. `scripts/make-track-17.ts` builds it with the shared helpers. The big jumps are inspired by Nitro Rallycross; nothing is copied from it.

- **Size:** the lap is 1396 m, the road 16 m wide. The grid road joins 138 m past the line, so lap 1 starts there.
- **The lap:** out of the grid uphill through corners 2 to 4, over the canyon, round the 24 degree bank of corner 5, back past the canyon to corner 6 (a gentler bank), down the hill over three jumps, and round corners 7 and 8 to the jump over 14 school buses and the line.
- **Joker:** it leaves before the canyon, drops into it, and passes under the jumping cars. It is 367 m long and costs about 4 s.
- **Surfaces:** 79% dirt, 21% asphalt.
- **Elevation:** 26 m. The jumps are part of the road heights (`elevation.profiles`), with a sharp lip.
  - **The canyon:** about 58 m through the air at 130 km/h, 1.8 s.
  - **Three jumps down the hill:** 0.75 to 1.1 s each.
  - **The buses:** about 43 m, 1.5 s. A car that falls short lands on the deck over them.
- **Banks:** corner 5 has 1.4 times the usual grip (`tiltGrip`). Corner 6 only looks banked.
- **Scenery:** the `usa` theme (red sandstone, straw-coloured grass, junipers, deep blue sky). The pieces are in `src/track/usa.ts`.
  - **The canyon walls** and the drop beside the buses are `shelf` tags: land beside a stretch of road at a height of its own. Render only.
  - Sandstone `buttes`, the `school-buses`, and the fair inside the lap: a `coaster`, a `circus-tent`, a `carousel`, `fair-stalls` and the Ferris wheel from track 9. `usa-flags` fly over it all.
- **Lap times:** about 53 s in the race sim.
- **Race numbers** (40 races, 10 cars): 7.4 overtakes, a lead change in 73% of races, 55% won by under 1.5 s. With 15 cars: 20 overtakes (24 races).

## Track 18: Brazil

A custom night circuit. Luke asked for the key features of all three concepts (The Hill, The Falls and The Avenue) in one lap, then put the grid on its own road behind turn 11 and made turns 9 and 10 off camber. `tracks/source/track-18-layout.png` is the drawing Luke approved. `scripts/make-track-18.ts` builds it with the helpers in `scripts/lib/trackDesign.ts`.

- **Size:** the lap is 1383 m, the road 15 m wide.
- **The lap:** down the carnival avenue, left at the arch, through the float workshop, up through the painted town and under the white arches, over the top (turn 5), straight down over two jumps to turn 6, across the bridge below the falls, and back through the jungle bends to the avenue.
- **Grid:** the avenue carries on behind turn 11, and only the grid uses that part. The front row is 160 m from the line.
- **Joker:** it swings out behind the water, on dirt. It is 151 m long and costs about 4 s.
- **Surfaces:** 45% dirt, 55% asphalt.
- **Elevation:** 29 m from the bridge to the top of the town.
  - **The jumps:** the road drops away after each, so a 0.6 m lip is enough. Cars fly for about 1.2 s.
  - **Off camber:** turns 9 and 10 fall 13% to the outside and have 85% of the usual grip (`tiltGrip`). That costs about 0.6 s a lap, and cars make about a sixth more mistakes over the race.
- **Scenery:** the `brazil` theme (night, red-orange earth, deep green jungle, violet sky), all in `src/track/brazil.ts`.
  - **The falls** (`falls` tag): a plateau that ends in a cliff, a ledge of rock over the joker with a river running over it, and a moving curtain of water you can see the cars through. The pool reaches under the bridge (`stone-bridge`; the pools' `bank` lets the water come up to its walls).
  - **The avenue:** carnival stands (`samba-stand`), the tall double arch (`avenue-arch`), strings of lights (`light-string`) and floats in a yard (`carnival-floats`).
  - **The workshop** (`float-workshop`): an open shed the lap drives through, with floats being finished on both sides.
  - **The town:** 215 painted houses with lit windows (`painted-houses`), tiled steps beside the descent (`painted-steps`) and an aqueduct with a wide arch over the road (`white-arches`).
  - Jungle trees and plants (`jungle`), palms and flags (`brazil-flags`).
- **Lap times:** about 61 s in the race sim.
- **Race numbers** (200 races, 10 cars): 9.6 overtakes, a lead change in 78% of races, 51% won by under 1.5 s. With 15 cars: 28 overtakes (100 races).

## Track 19: Silverstone

The World RX circuit at Silverstone (2018 and 2019), laid out inside the Stowe circuit between the Wing and the Hangar Straight. `scripts/make-track-19.ts` builds it from waypoints traced along the centrelines of the event's plan, which Luke sent. `tracks/source/track-19-layout.png` is the drawing Luke approved.

- **Size:** scaled to the official 972 m lap. The road is 14 m wide and the joker 11 m.
- **The lap:** clockwise, ten corners. A tight right at turn 1 on concrete, down to turn 2, left onto the gravel, over the big jump, right at turn 5, through the bend to the turn 7 hairpin, and back over the small jump to the line.
- **Grid:** on its own straight behind the merge, on the old Stowe circuit. The front row is 100 m from the end of it.
- **Joker (8a and 9a):** leaves on the right after turn 7, goes round a tight pair of asphalt corners and rejoins at the small jump. It is 185 m long, replaces 140 m of the lap and costs about 4.4 s.
- **Surfaces:** 61% gravel, 39% asphalt, as drawn on the plan (the official figures are 60 and 40).
- **Elevation:** level, like the airfield it was. The plan shows where the two jumps are but not their heights, so 1.1 m and 0.5 m are our own.
- **Scenery:** the `silverstone` theme (green mown grass, pale gravel, full-crowned oaks), with its own pieces in `src/track/silverstone.ts`.
  - **The Wing** (`the-wing`): the Formula 1 pits, with its slanting roof blades.
  - **Circuits:** the Stowe circuit loops round the site. The Grand Prix circuit runs along the Hangar Straight, round Stowe, Vale and Club and past the Wing. Its far side is a short cut, not the real one.
  - The grandstand from the plan, the Stowe garages (`stowe-garages`), the grass banks in the infield (`earth-bank`, `points` is the course and `length` the height), Union Flags (`union-flags`), concrete on level ground (`paved-area`, `points` is its outline), and `clearing`, which only keeps trees `length` m away from its points.
- **Lap times:** about 42.5 s in the race sim (the real lap record is 37.9 s).
- **Race numbers** (100 races, 10 cars): 5.5 overtakes, a lead change in 67% of races, 52% won by under 1.5 s. With 15 cars: 15.7 overtakes (60 races).

## Track 20: Lohéac

The real rallycross circuit at Lohéac in Brittany, France, a classic home of the sport. `scripts/make-track-20.ts` builds it.

- **How it was traced:** nobody publishes a plan of the circuit, but OpenStreetMap has its walls, guard rails and grass islands, and the road is the gap between them. The surfaces were read off satellite pictures, the heights and the two spectator banks come from the French ground survey (IGN). `tracks/source/track-20-trace-check.png` lays the routes over the map, and `tracks/source/track-20-layout.png` is the drawing Luke approved.
- **Size:** the lap is **1088 m**, the published length (the trace came out within 1 m of it). The road is 14 m wide and the joker 10 m.
- **The lap** (clockwise, five rights and two lefts): a short run to turn 1, the gravel climb through turn 2 to the hairpin at the top (turn 3), right again (turn 4), the long gravel right-hander (turn 5), left (turn 6) and the hairpin back onto the straight (turn 7).
- **Start:** the grid is on the way in from the paddock, behind turn 7. The exact place of the grid slots is an estimate.
- **Joker:** on asphalt down through the infield, over a small jump and through a chicane, then beside the lap with one wall between them, 13.4 m from centre to centre. It rejoins before turn 6. It is 367 m long and replaces 385 m of the lap, so the chicane is a little tighter than the real one: traced loosely, the joker cost nothing. Now it costs about 2.9 s (the real one about 1.3 s). The cost is very sensitive to the chicane's shape.
- **Surfaces:** 66% gravel, 34% asphalt (the real one is 67/33).
- **Elevation:** almost flat, 5 m in all. The jump on the joker is a 0.5 m ridge, and cars fly for about 0.5 s.
- **Scenery:** the `breton` theme (soft green meadows, pale golden gravel, oaks), and its own pieces in `src/track/loheac.ts`.
  - **The two spectator banks** (`grass-bank`) stand where the real ones do, east and west of the circuit, covered in people.
  - The big stand beside the start, the paddock, race control in the infield and the asphalt circuit next door.
  - Breton and French flags (`breton-flags`), crêpe stalls (`crepe-stalls`), oak hedgerows (`oaks`), and to the east the manor with the motor museum (`manoir`) and the stone village with its church (`stone-house`, `breton-church`). The village stands closer than the real one.
- **Lap times:** about 43 s in the race sim.
- **Race numbers** (60 races, 10 cars): 6.8 overtakes, a lead change in 73% of races, 60% won by under 1.5 s. With 15 cars: 19 overtakes (40 races).

## Track 21: Jakarta

The real Ancol rallycross circuit in Jakarta, Indonesia. Traced from the event map Luke sent, `tracks/source/track-21-layout.png` (enlarged four times, event logo painted out), by `scripts/trace-track-21.ts`: white is tarmac, cyan is clay, yellow is the joker. The surroundings follow Copernicus Sentinel-2 satellite pictures from December 2026.

- **Size:** the lap is 1371 m (the map's figure), the road 14 m wide, 11 corners, counter-clockwise.
- **Surfaces:** 44% clay on the lap as the map draws it. The map says 40%, which is about what it comes to with the grid road counted in.
- **Joker:** 287 m through the infield, in place of 274 m of the lap. All tarmac but the first few metres, which are on the lap's clay. It costs about 3 s in its tight corners. The map says a joker lap is 204 m longer, but that isn't what it draws.
- **Elevation:** flat. The jump on the back straight has a 1.3 m lip (cars fly for about 1.2 s) and corner 2 is banked 11 degrees. Those two heights are our own.
- **Scenery:** the `jakarta` theme, with the pieces in `src/track/jakarta.ts`.
  - **By the track:** two stands, red and white flags, food stalls (`warung`), parked three-wheelers (`bajaj`) and two pairs of giant Betawi puppets (`ondel-ondel`), by the finish line and at the jump. The old Formula E circuit's tarmac shows round the outside.
  - **The city:** the red-roofed `kampung`, `white-sheds`, a `round-hall`, an elevated `toll-road`, the big white football stadium (`jakarta-stadium`), and towers with `monas` among them.
  - **The bay:** a `coast` tag, with `pinisi` schooners at anchor.
- **Lap times:** about 60 s in the race sim.
- **Race numbers** (200 races, 10 cars): 8.4 overtakes, a lead change in 67% of races, 42% won by under 1.5 s. With 15 cars: 26 overtakes (60 races).

## Track 22: Japan

The west course of the real Ebisu Circuit, in the hills above Nihonmatsu in Fukushima, where Japan's first rallycross was held in 2017. Luke picked it from three real circuits and asked for the two jumps. `tracks/source/track-22-layout.png` is the approved drawing (the joker has changed since) and `scripts/make-track-22.ts` builds it.

- **How it was traced:** from the aerial photo and the elevation survey of the Geospatial Information Authority of Japan. The heights are kept in `tracks/source/track-22-ground.json`: every 8 m by the circuit, every 40 m for the mountains round it (`relief` tag).
- **Size:** the lap is 1371 m, the road 14 m wide and the joker 11 m. The real western hairpin is further out; ours is pulled in to shorten the lap.
- **The lap** (anticlockwise): out along the pit straight, right at turn 1, onto gravel at turn 2, the turn 3 hairpin, back along the hillside over both jumps and under the great gate, onto asphalt for the banked turn 5, then the turn 7 hairpin.
- **Joker:** off the straight at an easy angle onto the drift circuit's skid pad, a tight right and a tighter left, then along its south side: 218 m in place of 196 m. It costs about 4.5 s. The drawing had the tight right at the split itself, 50 m after the start line. Cars reached it at 155 km/h and had to stop in the pack on lap 1; braking earlier for it only moved the pile-up onto the straight. In 40 races with 15 cars, lap 1 contacts round the entry went from 3.8 to 1.5 a race.
- **Surfaces:** 58% asphalt, 42% gravel. The real course is all asphalt.
- **Elevation:** 22 m, as surveyed. The two jumps (0.8 m lips, 0.85 s and 0.95 s in the air) are our own, and so is the 18% slope of the banking in turn 5.
- **Scenery:** the `japan` theme, with the pieces in `src/track/japan.ts`.
  - **On the horizon:** `fuji`, straight ahead down the start straight. The real one is 260 km away and can't be seen like this.
  - **Round the lap:** a torii over the back straight (`great-torii`), a street of old shops behind the grid (`machiya`), a pond with a gate, a red bridge and a tea house inside turn 1 (`water-torii`, `red-bridge`, `tea-house`, `stone-lanterns`), carp streamers (`koinobori`), banners (`nobori`) and food stalls (`yatai`). In the last hairpin stands Fukushima's nodding red cow (`akabeko`).
  - **On the hill:** a `castle`, a `pagoda`, and a path of torii gates (`torii-path`) up to a `shrine`.
  - **In the valley:** a `festival` round a drum tower, thatched farmhouses (`minka`), `rice-terraces`, and a bullet train on its viaduct (`shinkansen`, `length` is the height of the deck).
  - Cherry trees that drop petals (`sakura`), red maples (`momiji`) and `bamboo`.
- **Lap times:** about 45 to 46 s in the race sim.
- **Race numbers** (60 races, 10 cars): 4.9 overtakes, a lead change in 60% of races, 52% won by under 1.5 s. In the wet: 5.8 overtakes, 75% and 50% (40 races). With 15 cars: 13.8 overtakes (40 races).

## Track 23: Puerto Rico

A rallycross lap inside the real circuit at El Tuque, west of Ponce, which stands on a point between the open sea and a bay. Luke picked it from three concepts. `tracks/source/track-23-layout.png` is the approved drawing and `scripts/make-track-23.ts` builds it.

- **Real ground:** the shore, the old circuit and the heights come from the USGS 1 m ground survey (3DEP, public domain). The heights are kept in `tracks/source/track-23-ground.json`.
- **Size:** the lap is 1365 m, the road 15 m wide and the joker 12 m.
- **The lap:** down the drag strip, off it onto the beach and over the jump, round the point (turn 1), up the back straight beside the bay, past the kart track (turns 2 and 3) and through the infield esses (turns 4 and 5) back onto the strip. It runs anticlockwise.
- **Grid:** on the drag strip, behind the place where the lap comes back onto it. The front row is 45 m from the line.
- **Joker:** it carries on where the lap turns into the infield, and loops round the outside. All dirt, 425 m long, and it costs about 2.8 s.
- **Surfaces:** 38% dirt (the beach and the infield), 62% asphalt.
- **Elevation:** the point is flat: 1 m from lowest to highest. The jump is a 0.9 m ridge on the beach at s = 264 m, and cars fly for about 1 s.
- **Scenery:** the `puertorico` theme. Its own pieces are in `src/track/puertorico.ts`.
  - The hull has no `fords` entry: spray goes by place, not by level, so cars on the deck above would throw it too.
  - **The sea** (`coast` tag) goes round the point and the bay in one shore line. `shallows` colours the water near the shore, `surfTo` turns the surf to face its beach, and boats with `sail` are yachts. At the beach the road comes within about 7 m of the water.
  - **The hills** behind the track are the real ones (`relief` tag: a grid of heights that takes over away from the roads).
  - **The old circuit:** the parts the lap leaves out are still there (`circuit` tags), and so are a kart track and the highway. The kart track's shape is made up.
  - **Race control** (`parque-de-bombas`) is modelled on Ponce's old red and black striped fire station.
  - Big `ponce-letters` inside turn 1, painted `beach-kiosks` behind the stands, `mangroves` round the bay, a rock `breakwater`, palms and `puertorico-flags`. Blocks and tyre walls have the flag's colours.
- **Lap times:** about 50 s in the race sim.
- **Race numbers** (200 races, 10 cars): 6.1 overtakes, a lead change in 72% of races, 52% won by under 1.5 s. With 15 cars: 21 overtakes (60 races).

## Track 24: Colombia

The real Autódromo de Tocancipá, on the high plain north of Bogotá, with the coffee, wax palms and painted houses of the coffee country moved in around it. `scripts/make-track-24.ts` builds it.

- **How it was traced:** the asphalt comes from satellite pictures (Copernicus Sentinel-2, 10 m per pixel, so expect a few metres of error). The dirt is ours, cut through the circuit's fields. `tracks/source/track-24-layout.png` is the drawing: Luke picked Tocancipá from three concepts and asked for the best of the other two.
- **The lap** (anticlockwise, 1369 m, 14 m wide): down the real main straight, the dirt turns 1 and 2 below the coffee hill with the jump after them, back onto the circuit's asphalt, dirt again through the wax palms, then through the painted town onto the straight.
- **Joker:** carries on around the circuit's own corners after the main straight, all asphalt. It is 280 m long and replaces 232 m of the lap.
- **Surfaces:** 62% asphalt, 38% dirt.
- **Elevation:** the lap itself is almost flat (2.9 m), like the real one. The hills are around it.
- **Scenery:** the `colombia` theme (green pasture, red-brown earth, Andean ridges), and its own pieces in `src/track/colombia.ts`.
  - **The highway to Bogotá** (`traffic`, `road-sign`) runs behind the stands with moving traffic: chivas, Willys jeeps, yellow taxis, lorries and red city buses. The `roads` of a `traffic` tag name the decorative circuits it drives on. It is closer than the real highway.
  - **The painted town** (`street-house`) with zócalo panels and balconies on both sides of the road, a white church (`white-church`) and a chapel on the hill.
  - **The coffee farm** (`coffee`, `finca`) and the wax palm valley (`wax-palms`).
  - Race control under a giant sombrero vueltiao (`sombrero`), flower displays from Medellín's festival (`silletas`), flower greenhouses (`greenhouses`), Willys jeeps (`jeeps`) and flags (`colombia-flags`).
- **Race numbers** (200 races, 10 cars): 5.7 overtakes, a lead change in 67% of races, 58% won by under 1.5 s. With 15 cars: 16 overtakes (60 races).

## Track 25: Skeleton Coast

A fantasy circuit on Namibia's Skeleton Coast, round a beached cargo ship. Luke's brief: a mostly flat beach with dunes and a shallow braiding river mouth, a massive beached ship, the track through a hole in its side, a figure of eight, back across the deck and a jump off the end. `tracks/source/track-25-layout.png` is the drawing Luke approved. `scripts/make-track-25.ts` builds it.

- **Size:** the lap is 1415 m, the road 16 m wide. The grid stands on its own start spur (150 m) out of the paddock.
- **The lap:** along the beach, through the hole in the hull, left into the dunes, over a saddle between two dunes, a long banked left along a dune's face (turn 5), up a sand ramp onto the stern, 200 m along the steel deck, off a kicker at the bow onto the sandbar, round the lagoon, and through the river's braids back to the line.
- **Joker:** a loop through the dunes after the hull. It is 336 m long, in place of 182 m.
- **Surfaces:** 86% dirt, 14% asphalt (the deck).
- **Elevation:** 8.5 m. The deck is 8 m above the beach, the saddle 5.6 m.
  - **The crossing** uses `elevation.bridge` with `plain: true`, so no bridge is drawn: only the span over the hole is the bridge, flat at deck height. The rest of the deck, the ramp, the kicker and the landing are road heights. Nothing in the simulation changed.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 1 m kicker at the bow. Cars leave at about 150 km/h, fly 1.3 s and land about 46 m on, on the sandbar. About 5% of landings are bad.
- **Scenery** (`src/track/namibia.ts`): the `namib` theme, bare apricot dunes and a pale beach under a hazy sky.
  - **The ship** (`shipwreck`): 200 m long and 36 m wide, rusted red and black, with the torn hole, containers along the deck and spilled on the sand, a gantry crane, and the bridge house at the stern that the road climbs through. Its bow stands in the water.
  - The hull has no `fords` entry: spray goes by place, not by level, so cars on the deck above would throw it too.
  - **The sea** (`coast`, with `shelf` for how fast the bottom falls away), the lagoon behind the sandbar, and the river (`river-channel`), which braids across the last straight.
  - **The VIP lounge** is a mega yacht (`mega-yacht`) in deep water off the bow.
  - **Fans:** the stand on the beach, both dune crests (`dune-fans`) with safari trucks, and the sandbar where the cars land.
  - **The paddock** is a big car park behind the start (`car-park`), with the gate of the Skeleton Coast Park, skulls and crossed whale ribs, over the way to the grid (`skeleton-gate`).
  - Namibia's flag, whale bones, a second old wreck, seals, flamingos in the lagoon, oryx, quiver trees and welwitschias.
- **Lap times:** about 52 s in the race sim, 57 s in the wet.
- **Race numbers** (1,000 races, 10 cars): 7.7 overtakes, a lead change in 74% of races, 74% won by under 1.5 s. With 15 cars: 31 overtakes (20 races).
- `npx tsx scripts/crossing-check.ts` races the track and checks that cars on the deck and in the hull never meet.

## Track 26: Mont Saint-Michel

A fantasy circuit at Mont Saint-Michel in Normandy, with the mount drawn bigger than life. Luke picked layout C, "The Pilgrim's Climb", and asked for strong passing places. `tracks/source/track-26-layout.png` is the drawing Luke picked; the build moved the sand loop out to a hairpin and lowered the top to 26 m. `scripts/make-track-26.ts` builds it.

- **Size:** the lap is 1244 m, the road 18 m wide. The grid stands on its own start spur (150 m) on the causeway, beside the paddock.
- **The lap:** along the causeway, through the King's Gate, right onto the cobbles, round the east and north of the mount inside the ramparts up to the terrace below the abbey, a tight left at the top, down the west ramp, off a kicker onto the sand, a long run to a hairpin in the Couesnon, back through a second ford and up onto the causeway.
- **Passing places:** three hard braking zones with a wide road into each: the top of the climb (20 m radius), the sand hairpin after the jump (24 m) and the last corner onto the causeway (30 m). They were 10, 14 and 12 m at first: on a road this wide the line finder could not follow corners that tight, so cars ran 2 to 5 m off the inside and missed the apex (Luke). Keep a corner's centreline radius above the road's width.
- **Joker:** a wider loop on the sand round the hairpin, with two fords of its own. It is 412 m long, in place of 280 m.
- **Surfaces:** 66% asphalt (the causeway and the cobbles, drawn in a stone grey by `road` on the theme), 34% dirt (the wet sand).
- **Elevation:** 26 m. The sand is at 0.3 m, the causeway at 4 m, the terrace at 26 m. The steepest climb is 8.1%.
  - **The jump:** a 1 m kicker at the foot of the west ramp. Nothing in the simulation changed.
- **Scenery** (`src/track/montSaintMichel.ts`): the `normandy` theme, pale sand flats to the horizon with no trees.
  - **The abbey** (`mont-abbey`): three storeys of granite and buttresses on the rock, the church with its choir and pinnacles, and the spire with the gilded archangel, about 140 m above the sand.
  - **The ramparts** (`mont-ramparts`) follow the outside of the lap from the gate round to the west ramp, with a round bastion every 60 m. With one point, `[from, to]`, they follow the lap `length` m from its middle; with more points, those are the wall's course.
  - **The village** (`mont-village`): tall slate-roofed houses, granite or half-timbered, each turned to face downhill. **The wood** on the north side is `mont-woods`.
  - **The King's Gate** (`kings-gate`) spans the road between two gatehouses and two round towers, under the tricolour.
  - The chapel on its rock in the bay (`mont-chapel`), French flags along the causeway (`france-flags`), and the sheep of the salt meadows (`salt-sheep`).
  - The sea is far out at low tide (`coast`), and the Couesnon and the tide channels are `river-channel`.
  - **Fans:** stands on the forecourt, by the last corner and at the hairpin, and crowds on the ramparts, the terrace and the sand by the landing.
  - **The paddock** is the old car park beside the causeway (`car-park`).
- **Lap times:** about 46 s in the race sim.
- **Race numbers** (200 races, 15 cars): 19.5 overtakes, a lead change in 75% of races, 64% won by under 1.5 s. With 10 cars (150 races): 7.3 overtakes, 63% won by under 1.5 s. With the tighter first corners it was 24 overtakes with 15 cars.
## Track 28: Tail of the Dragon

A fantasy circuit at Deals Gap, on the state line between Tennessee and North Carolina, where US 129 (the Tail of the Dragon) starts. Luke's brief: the setting of Deals Gap, short twisty tarmac through the forest with dirt cut-throughs, and a few switchbacks without it feeling like the Swiss track. `tracks/source/track-28-layout.png` is the drawing Luke approved. `scripts/make-track-28.ts` builds it.

- **Size:** the lap is 1342 m, the road 14 m wide. The grid stands on its own start spur (172 m) out of the paddock.
- **The lap:** along US 129 past the bikers' resort and over the state line at the top of the gap, down through two switchbacks (right, then left), round The Wall (a long banked right), through the creek at the foot of the hill, and back up a dirt logging trail through esses and over a crest, to the Tree of Shame corner and the line.
- **Joker:** round the outside of the big metal dragon, between the state line and the first switchback. It is 280 m long, in place of 199 m, and costs about 3.5 s.
- **Surfaces:** 67% asphalt, 33% dirt (the logging trail, from the creek to the Tree of Shame).
- **Elevation:** 30 m. The tarmac goes down and the dirt comes back up, the other way round from the Swiss track.
  - **The Wall** leans 0.16 to the inside (`elevation.tilts`).
  - **The jump:** a 0.9 m crest on the climb (`elevation.ridges`). Cars fly about 0.8 s.
  - **The ford:** 18 m of shallow creek (`fords`, and a `river` tag for the water).
- **Scenery** (`src/track/smoky.ts`): the `smoky` theme, summer hardwood forest with some pines, grey rock and blue ridges in the haze.
  - **The dragon** (`metal-dragon`): steel scales, about 21 m long and 11 m high, on a stone plinth, its tail curled up in a spiral, wings half open. The lap passes on one side and the joker on the other.
  - **The Tree of Shame** (`tree-of-shame`): an old oak hung with fairings, wheels and tanks of crashed motorbikes.
  - **The resort** (`biker-resort`): a motel with a red roof, the store with its sign, a fuel canopy, picnic tables and rows of parked motorbikes (`motorbikes`, at the spots in `points`).
  - **The road:** `road-lines` paints a public road's yellow centre line along `points`; `state-line` paints the white line across the road and stands a sign on either verge; `dragon-arch` is the banner over the way out of the paddock. American flags (`usa-flags`) stand along the start straight.
- **Checks:** 200 races of 5 laps with 15 cars: 15 overtakes a race, a lead change in 74%, won by under 1.5 s in 60%. Dry lap about 52 s. Nothing in the simulation changed.

![The gap from above](screenshots/track-28-switchbacks.jpg)
![The dragon between lap and joker](screenshots/track-28-dragon.jpg)

## Track 27: Pikes Peak

A fantasy circuit on the summit of Pikes Peak in Colorado, 4,302 m up, where the hill climb finishes. Luke picked "The Summit" out of three layouts and asked for clearer passing places and a joker along the edge. `tracks/source/track-27-layout.png` is the drawing the track was built from; after it Luke asked for true switchbacks in place of its two squared-off ones. `scripts/make-track-27.ts` builds it.

- **Size:** the lap is 1562 m, the road 16 m wide. The grid stands on its own start spur (226 m) out of the paddock, with the front row 75 m before the line (Luke asked for it further back).
- **The lap:** a tarmac straight into the first switchback, back across the slope into the second, a ramp at up to 11% into the left at the finish arch, over the top beside the Summit House with a jump, then gravel: one straight 400 m diagonal down from the top into the banked hairpin at the bottom, and back to the line. Luke redrew this part on the top view.
- **The switchbacks** are each one sharp corner of the generator's outline with a 17 m radius, so the two legs fold back on each other (at about 17 and 48 degrees) instead of meeting a short cross-piece at two right angles.
- **Passing places:** braking zones at both switchbacks, at the top of the ramp and at the bottom hairpin, each after a straight with the road its full width.
- **Joker:** it leaves at the finish arch and runs round the lip of the drop, behind a guard rail, with the sea of cloud below. It is 361 m long, in place of 230 m, and misses the jump.
- **Surfaces:** 48% asphalt, 52% dirt. The tarmac ends at the finish arch, as the old road did.
- **Elevation:** 32.5 m. Past the lip the ground falls up to 80 m into the cloud.
  - **The bottom hairpin** folds back about 146 degrees round a 22 m radius and is banked 30% (`elevation.banks`), so its outside edge stands about 2.4 m above the inside. `tiltGrip` gives the bend 1.3 times the usual grip, which makes the high line worth taking. Luke asked for it, for overtaking.
  - **The jump:** a 1.1 m ridge on the crest at the top (`elevation.ridges`), because the simulation only launches a car while the road climbs.
- **Scenery** (`src/track/pikes.ts`): the `pikes` theme, bare pink granite gravel above the tree line with patches of snow, under a deep blue sky.
  - **The sea of cloud** (`cloud-sea`) lies 70 m below the start line and hides the valley floor. It is one unlit mesh.
  - **The Summit House** (`summit-house`), the summit sign with its altitude (`summit-sign`), and the hill climb's finish arch (`finish-arch`).
  - **The cog railway** (`cog-railway`) climbs the west flank beside the gravel descent, with two red cars at the summit platform.
  - **The paddock** is a car park behind the start (`car-park`), in sight from the first straight.
  - Granite boulders (`boulders`), marmots (`marmots`), bighorn sheep (`bighorns`), the Stars and Stripes, four stands and `armco` wherever the road runs along the drop.
- **Lap times:** about 55 s in the race sim.
- **Race numbers** (1,000 races, 10 cars): 6.6 overtakes, a lead change in 84% of races, 56% won by under 1.5 s. All four targets are met.

## Night racing

A theme with a `night` entry is raced under floodlights (`src/track/night.ts`). It is made to cost about the same as daylight:

- There are no real lights at the lamps. How much light reaches each spot is worked out once when the track is built, into a 320 × 320 plan-view texture (the flood map), and the standard materials multiply their lighting by it. Cars run through pools of light and the desert falls away into the dark. The scene has two directional lights, one of them with shadows.
- Lamp glows, the city on the horizon and the hotel's lights are one set of points in one draw call. Lamps and the lit tents are unlit surfaces.
- Dust and smoke are not lit by the scene, so `Stage.particleLight` dims them.
- The car's headlights and tail lights glow.
- `addLighting(scene, theme)` sets up sky, fog and lights for the race view and the track preview alike, by day and by night. Day tracks come out exactly as before.

## 3D build

`buildTrackScene(track)` (`src/track/trackScene.ts`) builds the scene, flat-shaded with vertex colours to match the car:

- **Terrain:** fine cells near the track that get coarser out to the horizon. The hillside's tilt levels off away from the track.
- **Roads:** a ribbon per route, coloured by surface.
- **Markings:** chequered start line and grid boxes.
- **Kerbs:** red and white, on the inside of tight asphalt corners.
- **Barriers and tyre stacks:** concrete walls along every route, with gaps where another road comes close. Tyre stacks on the outside of tight corners.
- **Spectators and paddock:** start gantry, grandstands with crowd and a paddock with one truck per car in team colours, all placed by the track's `scenery` tags.
- **Scenery:** trees (cones for conifers, round crowns for pines and oaks), scrub and distant hills, coloured by the track's theme. Trees keep clear of the backs of the stands.

All of it is seeded, so it comes out the same every time.

`track-preview.html` shows the track with the ten painted liveries on the grid, and a "ride a lap" chase cam that follows the speed profile.
