# Race simulation (milestone 2: scripted layer)

The race is simulated first, then played back. `simulateRace()` (`src/sim/raceSim.ts`) runs the whole race at a fixed 60 Hz and returns a `RaceTimeline`. The race view (`race.html`) only plays that timeline. Nothing under `src/sim` touches three.js, so the same code can later run in a worker or on a server.

**Deterministic:** a race depends only on the seed, the entries (drivers plus pre-race calls) and `config/drama.json`. All randomness comes from one seeded generator, drawn in a fixed order, and `Math.random` is never used. `npm run race` runs each race twice and checks the two runs are identical.

## The field

`data/teams.json` holds the 17 teams that have liveries. Team names come from the liveries; the drivers are placeholders until Luke picks real ones:
- two fictional drivers per team, each with a number, a three-letter code and ratings (0–100): `pace`, `racecraft`, `aggression`, `consistency`, `starts`, `gravel`, `tarmac` and `jumps`
- `pickField(drivers, 10, seed)` picks a seeded 10-car field for each race; the event format in milestone 5 will replace this

Liveries come from `resolveLivery`: the driver's own livery first, then the team's.

`drawGrid(drivers, seed)` (`src/sim/field.ts`):
- shuffles the grid with the seed
- gives every driver an AI joker plan, picked from their personality: aggressive drivers lean early, consistent ones lean late, and good racecraft leans reactive

## How a car drives

Each car is on a route (the start spur, the main lap or the joker) at a centreline distance `s` and a lateral offset `d`, measured in metres to the right of the centreline.

- **Racing line** (`src/sim/racingLine.ts`): for each route, the centreline is relaxed toward the straightest path that stays on the road. This gives an outside–inside–outside line. A speed cap comes from the line's curvature and the surface grip (asphalt 1.2, dirt 0.95), with a backward braking pass so cars brake before corners. The line also finds the corners (entry, apex, exit, direction).
- **Pace:** the target speed is the line's cap, multiplied by:
  - the driver's pace for the current surface (a mix of `pace` with `tarmac` or `gravel`, spread by `paceSpread`)
  - a per-lap variation that is bigger for less consistent drivers (`lapVariation`)

  Acceleration falls off toward top speed and is lower on dirt. The launch depends on reaction time and launch quality, both from `starts`.
- **Off the line:** a car away from the ideal line in a corner is slower. The inside costs more than the outside (`offLinePenaltyInside` / `offLinePenaltyOutside`), and the outside on dirt costs less again (`outsideDirtBonus`). An inside line is also physically shorter, because distance along the route is scaled by `1 − k·d`.
- **Racecraft:**
  - *Following:* a car keeps a speed-dependent gap to the car ahead in its lane.
  - *Slipstream:* a small boost on straights.
  - *Passing:* a faster car may commit to a pass, more often with high racecraft and aggression. It picks the inside of the next corner most of the time (less often on dirt) or the side with room, and moves across.
  - *Defending:* the car ahead may cover that side.
  - *Spacing:* cars never steer into a car alongside.
- **Mistakes:** at each corner entry there's a small chance of running wide. That costs speed and puts the car off line for about 2 s. The chance is higher on dirt, while passing, and for inconsistent or aggressive drivers (`mistakeRate`, `mistakeSpeedLoss`).
- **Contact:** for now this is a simple no-overlap rule. Side-by-side cars lean on each other, and a car hitting another from behind loses speed. Both raise a `contact` event. Milestone 3 replaces this with Rapier physics, spins and damage.
- **Joker:** each lap, about 160 m before the split, a car decides whether this is its joker lap. That decision comes from its plan:
  - *early* = lap 1
  - *mid* = from the middle lap
  - *late* = the last lap
  - *reactive* = when stuck behind someone or with clear air behind

  Every car takes it on the last lap at the latest. A car that never takes it gets `jokerMissPenalty` seconds. Cars going for the joker move left before the split.
- **Start and laps:** the grid is on the start spur, with pole on the inside of the first corner (`grid.poleSide`). Lights go out at `startHold`. Crossing the line the first time starts lap 1, and lap 1 is timed from lights out. After the last lap a car slows down and stays out of the way.

## The timeline

`RaceTimeline` (`src/sim/types.ts`) contains:

- **Frames:** 30 Hz. Per car: x, y, z, yaw, speed, front-wheel steer, slide angle, race distance, lap and flags (on the joker, joker done, finished, mistake). It's one `Float32Array`, about 300 KB for a 5-lap race.
- **Events:**
  - `lights-out`, `lap` (leader), `fastest-lap`, `finish` and `penalty`
  - `overtake`: counted only once the pass has held for 2.5 s with daylight between the cars. Joker shuffles don't count.
  - `contact`, `mistake`, `joker-in` and `joker-out`
- **Results:** position, finish time, penalty, lap times, best lap, joker lap and grid position.
- **Splits:** the first time any car reached each 10 m of race distance. Live gaps are "how long ago the leader was here", the same way TV timing does it.

`src/sim/timelineReader.ts` interpolates car states and works out standings and gaps at any playback time.

## Race view

`race.html` simulates a race (about 0.4 s), then plays it:
- **Controls:** 1×/2×/4×, pause (space), restart, skip to result and new race.
- **Cameras:** a chase camera that follows the leader, or the car you click in the tower (or keys 1–0). Also a simple helicopter camera.
- **Overlays:** a timing tower (position, team colour, number, code, joker used or on the joker, live gap), the lap counter and clock, start lights, event banners, an event ticker and a result card.

URL parameters for repeatable views are `?seed=&laps=&t=&speed=&cam=chase|heli&car=&paused=1`.

The full TV director, replays and polished overlays come in milestone 4.

## Entertainment numbers

`npm run drama -- 100` simulates seeded races and compares them with the targets in `config/drama.json`. This is an early version; the full harness comes with milestone 3. At the end of milestone 2, 100 races × 5 laps on track 1 gave:

| Measure | Result | Target |
|---|---|---|
| Overtakes per race | 7.5 | 3–8 |
| Races with a lead change | 70% (1.7 per race, 0.8 via the joker) | ≥ 40% |
| Races with an incident | 100% (8 contacts, 10 mistakes per race) | ≥ 70% |
| Wins by under 1.5 s | 65% (median 1.1 s) | about 50% |
| Winner from pole | 75% | (not set) |

Pole is too strong and finishes are slightly too close to call. Lap 1 settles the order too often. The contact, spin and start physics in milestone 3 should shake that up; tune again then. A race takes about 0.35 s to simulate. That's fine for the race view, but 1,000-race drama runs will want the sim to be faster, or to run in workers.
