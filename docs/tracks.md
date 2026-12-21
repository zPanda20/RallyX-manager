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
| `cameras`, `scenery` | Reserved for milestones 4 and 6. |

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

## 3D build

`buildTrackScene(track)` (`src/track/trackScene.ts`) builds the scene, flat-shaded with vertex colours to match the car:

- **Terrain:** fine cells near the track that get coarser out to the horizon. The hillside's tilt levels off away from the track.
- **Roads:** a ribbon per route, coloured by surface.
- **Markings:** chequered start line and grid boxes.
- **Kerbs:** red and white, on the inside of tight asphalt corners.
- **Barriers and tyre stacks:** concrete walls along every route, with gaps where another road comes close. Tyre stacks on the outside of tight corners.
- **Spectators and paddock:** start gantry, a grandstand with crowd on the start straight, and a paddock with one truck per car in team colours.
- **Scenery:** pine trees, scrub, and distant hills.

All of it is seeded, so it comes out the same every time.

`track-preview.html` shows the track with the ten painted liveries on the grid, and a "ride a lap" chase cam that follows the speed profile.
