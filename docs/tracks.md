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
| `paths.start` | The start spur holding the grid. It is open and ends on the start line. |
| `width` | Road width per route (m). |
| `surfaces.main` | `{from, to, type}` runs by distance along the lap (`asphalt` or `dirt`). Anything not listed is asphalt. |
| `elevation` | `plane` (tilt), `bumps` (Gaussian hills and hollows) and `ridges` (jumps). `Track.heightAt(x, z)` is smooth everywhere, so the road, terrain and sim all agree. |
| `elevation.ridges` | A crest across the road: centre `x, z`, travel direction `dirX, dirZ`, height `h`, a take-off ramp `up` metres long before the crest and a landing slope `down` metres long after it, fading out between `halfWidth` and `halfWidth + edge` to each side. Smoothstep profiles, so cars fly off the top instead of hitting a step. |
| `jumps` | `{path, s, note}` for each jump: where it is along a route. The sim only checks for take-off near these, and the TV director will use them in milestone 4. |
| `grid` | Rows of `perRow` behind the start line on `grid.path`, staggered. `Track.gridSlots()` turns this into positions. |
| `scenery` | Tags for the 3D dressing (render only, the sim ignores them): `{type: 'theme', name}` picks the colours and plants (`highland` or `mediterranean`, in `src/track/scenery.ts`); `{type: 'paddock', x0, z0, x1, z1}` is a flat service area with the team trucks; `{type: 'grandstand', path, from, to, side, tiers}` is a covered stand with crowd beside a route (bays that would sit on another road are left out; `path` may be a circuit id; `seats` colours the tiers); `{type: 'circuit', id, points, width, runoff, green, kerbs, walls}` is a decorative race track nobody drives on, with green edge bands, paved run-off, kerbs in the corners and walls with sponsor-coloured panels; `{type: 'apron', ...rect}` is flat paved ground; `{type: 'building', style, ...rect, face}` is a `pits` building (garages and a glazed floor facing `face`), the red race-control `tower`, or a paddock of `motorhomes`. |
| `cameras` | Reserved for milestone 4. |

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
