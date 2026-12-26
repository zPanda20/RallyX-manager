# Race simulation (milestones 2–3: scripted layer and physics)

The race is simulated first, then played back. `simulateRace()` (`src/sim/raceSim.ts`) runs the whole race at a fixed 60 Hz and returns a `RaceTimeline`. The race view (`race.html`) only plays that timeline. Nothing under `src/sim` touches three.js, so the same code can later run in a worker or on a server.

**Deterministic:** a race depends only on the seed, the weather, the entries (drivers plus pre-race calls) and `config/drama.json`. All randomness comes from one seeded generator, drawn in a fixed order, and `Math.random` is never used. `npm run race` runs each race twice and checks the two runs are identical.

**The same in every browser:** a race is chaotic, so a difference in the last bit of one number becomes a different race a minute later. JavaScript engines don't agree on `Math.sin`, `cos`, `exp`, `atan2` and the like (Chrome and Node already differ). So the sim and the track geometry use `src/sim/dmath.ts`, which builds those functions from `+ − × ÷` and `sqrt` only, and IEEE 754 makes those exact everywhere. Rapier runs as WebAssembly, which is exact too. A race gives bit-identical frames in Node and in the browser, which is what multiplayer (one machine simulates, everyone plays the timeline) and the drama numbers both depend on. Don't use `Math.sin` and friends anywhere under `src/sim` or `src/track`.

## The field

`data/teams.json` (owned by the Liveries lane) holds 72 teams of four cars, 288 drivers, each car with its own livery. The drivers are Luke's own list (all fictional), and `seat` 1 to 4 is car 1 to 4 of the team. A driver's id never has a team in it:
- each has a nationality, an age, a number, a three-letter code and ratings (0–100): `pace`, `racecraft`, `aggression`, `consistency`, `starts`, `gravel`, `tarmac` and `jumps`
- `freeAgents` in the same file holds 44 more drivers without a team (`FREE_AGENTS` in `field.ts`). They have a home `region` instead of a team and a seat, and don't race: they are there for the driver market
- cars 3 and 4 of a team use the number of car 1 or 2 plus 100
- `pickField(drivers, n, seed)` picks a seeded field of `n` cars, for the test scripts and the quick race; in the game the Series lane's event format picks who races
- a race can have up to `grid.slots` cars, which is 15 on every track (the event format's biggest races)

Liveries come from `resolveLivery`: the one for the team's seat first, then the team's. They never depend on who drives.

`drawGrid(drivers, seed)` (`src/sim/field.ts`):
- shuffles the grid with the seed
- gives every driver AI pre-race calls, picked from their personality (`aiCalls`):
  - *joker plan:* aggressive drivers lean early, consistent ones lean late, and good racecraft leans reactive
  - *aggression:* elbows-out for the most aggressive drivers, clean for the calmest, balanced otherwise
  - *start:* big launch for the best starters, safe for the weakest, normal otherwise
  - *setup:* surface bias toward the driver's better surface, and suspension softer for good jumpers
  - *tyres:* the ones for the weather. On a damp track it depends on how much of the lap is dirt, and teams misjudge that a little, so a close call splits the grid

The calls the player will make in management mode are the same `RaceCalls`: joker, aggression, start, setup (surface bias gravel ↔ tarmac, suspension soft ↔ stiff) and tyres. Each has a trade-off:
- **Aggression:** elbows-out passes and defends harder, but hits harder (more spins and damage) and fails more often. Clean is the opposite.
- **Setup:** surface bias gains up to about 0.6% on one surface and loses it on the other. Soft suspension lands jumps better and is a touch slower on asphalt.
- **Start:** a big launch is quicker off the line but risks wheelspin, a stall or a jump start. Safe is the opposite.

## How a car drives

Each car is on a route (the start spur, the main lap or the joker) at a centreline distance `s` and a lateral offset `d`, measured in metres to the right of the centreline.

- **Racing line** (`src/sim/racingLine.ts`): for each route, the line that bends as little as the road allows: wide on the way in, clipping the apex, running out wide again. It minimises the summed squared bend of the line, each point sliding across the road between the edges (`EDGE_MARGIN` keeps the car off them). Small sideways nudges then keep whatever makes the lap quicker, which finds the apexes the smoothest line leaves room at. This takes about 0.4 to 0.6 s per track, once per page. A speed cap comes from the curvature of that line and the surface grip (asphalt 0.95, dirt 0.75, ice 0.45), with a backward braking pass so cars brake before corners. Grip spent on turning isn't there for braking, so the braking eases off towards the apex. The line also finds the corners (entry, apex, exit, direction). Cars move across the road with the line (its `slope`), so they are on it at the apex instead of trailing behind it.
- **Pace:** the target speed is the line's cap, multiplied by:
  - the driver's pace for the current surface (a mix of `pace` with `tarmac` or `gravel`, spread by `paceSpread`)
  - a per-lap variation that is bigger for less consistent drivers (`lapVariation`)

  Acceleration falls off toward top speed, is lower on dirt and lowest on ice. Braking is weaker on ice too. In everything else (driver skill, setup, mistakes) ice counts as dirt. The launch depends on reaction time and launch quality, both from `starts`.
- **Off the line:** a car away from the ideal line in a corner is slower. The inside costs more than the outside (`offLinePenaltyInside` / `offLinePenaltyOutside`), and the outside on dirt costs less again (`outsideDirtBonus`). An inside line is also physically shorter, because distance along the route is scaled by `1 − k·d`.
- **Racecraft:**
  - *Following:* a car keeps a speed-dependent gap to the car ahead in its lane.
  - *Slipstream:* a small boost on straights.
  - *Passing:* a faster car may commit to a pass, more often with high racecraft and aggression. It picks the inside of the next corner most of the time (less often on dirt) or the side with room, and moves across.
  - *Defending:* the car ahead may cover that side.
  - *Spacing:* cars never steer into a car alongside.
- **Mistakes:** at each corner entry there's a small chance of running wide. That costs speed and puts the car off line for about 2 s. The chance is higher on dirt, while passing, and for inconsistent or aggressive drivers (`mistakeRate`, `mistakeSpeedLoss`).
- **Contact, spins and damage:** see *The physics layer* below.
- **Joker:** each lap, about 160 m before the split, a car decides whether this is its joker lap. That decision comes from its plan:
  - *early* = lap 1
  - *mid* = from the middle lap
  - *late* = the last lap
  - *reactive* = when stuck behind someone or with clear air behind

  Every car takes it on the last lap at the latest. A car that never takes it gets `jokerMissPenalty` seconds. Cars going for the joker line up with the joker's own racing line before the split.
- **Coming back from the joker:** the joker's line is worked out together with the first 150 m of lap after the merge, as one line (`buildJokerLines`). A car rejoins at the speed and in the place that suit the next corner, and is on the lap's own line by the end of that stretch. A joker lap costs about 4.6 s on Serra Alta, 4.3 s on Vall d'Or and 4.9 s on Hell-Lanke (it was 5.8, 5.3 and 7.9 s when the joker's line stopped at the merge).
- **Pushed into the joker:** where the joker's road overlaps the lap's, at the split and the merge, there is no barrier between them. A car shoved past the edge of the lap at the split drives back if it can. Once it is over 2.5 m past the edge, or the roads part before it could get back, it is on the joker: that counts as its joker (`joker-in` with the note `forced`). A car that had already done its joker has to go round again (note `again`), which only costs time. In 15-car races this happens to one or two cars a race, nearly all on lap 1.
- **Start and laps:** the grid is on the start spur, with pole on the inside of the first corner (`grid.poleSide`). Lights go out at `startHold`. Crossing the line the first time starts lap 1, and lap 1 is timed from lights out. After the last lap a car slows down and stays out of the way.

## The physics layer (milestone 3)

The scripted layer still decides where each car wants to be and how fast. The physics layer makes the cars solid and adds the drama.

- **Bodies:** every car is a Rapier box (4.25 × 1.95 m, 1300 kg) that can only slide and turn in plan view (`src/sim/physics.ts`). Each step the scripted layer sets the body's velocity: speed `v` along the route's direction half a step ahead, plus the lateral move. Rapier pushes touching cars apart, then the sim reads the body back and projects it onto the route. The body's velocity is the truth, so a shove stays a shove. A Rapier step costs about as much as the rest of the sim, so it only runs when two cars could touch (a box gap test). Free cars move directly.
- **Barriers:** the road edge stops a car going wider. Hitting it costs speed once; staying on it only scrubs.
- **Contact:** when Rapier reports two cars touching with a closing speed over `contactMinClosing`, the sim works out who hit whom and where (rear, front, side, or a punt on the rear quarter). Both cars lose a little speed and pick up damage, and the victim is unsettled for a moment. The results list the hits a car caused at 5 m/s or more (`hits` in `CarResult`), for the series' injuries and fallings-out.
  - **Spin:** mostly from a punt. The chance rises with closing speed, the hitter's aggression (and call), dirt, and an inconsistent victim (`spinChance`). The hitter can spin too, rarely. A spinning car slides and rotates to a stop, turns back toward the road and rejoins its line.
  - **Puncture:** a hard hit can puncture a tyre (`contactPunctureChance`).
- **Mistakes** can end in a solo spin on the dirt (`mistakeSpinShare` of mistakes).
- **Jumps:** cars take off over crests when the road falls away faster than gravity allows. They fly ballistically, land with a suspension bounce, and pitch with the trajectory. A **bad landing** costs 10–25% of speed, a wobble and some damage. Its chance rises with the impact, a low `jumps` rating and a stiff suspension setup (`badLandingChance`).
- **Failures:** checked once a second. The hazard comes from `failureRate`, plus `damageFailureFactor` × damage, raised by aggression. Failures are a puncture (wobble, 16% slower), an engine problem (smoke, 6% slower) or a retirement (the car pulls over: DNF). An entry's `engineRisk` (from the team's oil partner) scales engine problems and retirements, not punctures. Without it nothing changes.
- **Damage** is effects only, as decided: smoke once it builds up, and up to 3% of pace.
- **Starts:** each car's reaction and launch come from `starts` and the start call. A launch can **wheelspin** (slow getaway, tyre smoke) or **stall** (1–3 s lost), and a car can **jump the start** (`jumpStartPenalty` seconds added to its race time). The chances are in `config/drama.json`.
- **Drifting:** cars slide with the nose pointing into the corner and the front wheels on opposite lock. Fast corners give a little (`dirtSlide` on dirt, next to nothing on asphalt). From about a 30 m radius down it grows to a full slide of about 35 to 40 degrees in the hairpins (`hairpinDrift`), a bit more on dirt and for aggressive drivers, and less with a car alongside. It starts just before the turn-in. The body really turns, so contact uses the drifting car's shape. Wobbles when unsettled or punctured are visual only. Height, suspension, pitch, roll and steer are worked out only when a frame is recorded; they don't feed back into the race.

### Where the lap crosses over itself

On a track with a bridge (`elevation.bridge`, track 16), a car's height comes from its place on the lap as well as its position: `Track.heightOn(path, s, x, z)`. Cars on the bridge and cars under it don't touch, don't see each other as traffic, and have their own collision groups in Rapier. On tracks without a bridge nothing changes: tracks 1 to 15 race exactly as before (same events, results and frames).

### Jumping over a gap

A track can have a `gap` (track 17): the lap flies over a canyon, and the joker drives along the bottom of it. The road's own heights go down into the canyon, so there is one height per spot and no bridge.

- **In the air:** a car flying over the gap doesn't touch a joker car underneath, and neither sees the other as traffic.
- **Falling short:** a car that comes down inside the gap loses 30 to 40% of its speed, wobbles and climbs out on its wheels. It can touch the joker cars down there. About 1 flight in 12 ends this way, mostly with little speed at the lip.
- Tracks without a `gap` race exactly as before.

### Tilted bends

A bank (`elevation.banks`) only changes heights. A track can also list bends in `tiltGrip`, where the tilt changes the grip: `{path, from, to, grip}`, with `grip` as a share of the usual.

- **Off camber** (below 1): slower through the bend, a wider slide (`OFF_CAMBER_SLIDE`) and more mistakes (`OFF_CAMBER_MISTAKES`). Track 18 uses it.
- **On a steep bank** (above 1): faster through the bend, with no fewer mistakes. Track 17's corner 5 uses it.
- The racing line takes it into account. Tracks without the list race exactly as before.

### A grid on its own road

The start road may join the lap before the start line (as on most tracks) or well after it (20 m to half a lap). In that case the first lap starts where it joins.

## Weather

A race is dry, damp or wet from start to finish (`src/sim/weather.ts`, numbers under `weather` in `config/drama.json`). It all follows from one table: the share of the dry grip each tyre finds on each surface.

| Weather | Tyres | Asphalt | Dirt | Ice |
|---|---|---|---|---|
| Dry | dry | 1 | 1 | 1 |
| Dry | wet | 0.94 | 0.96 | 1 |
| Damp | dry | 0.89 | 0.88 | 0.9 |
| Damp | wet | 0.85 | 0.94 | 0.94 |
| Wet | dry | 0.68 | 0.74 | 0.78 |
| Wet | wet | 0.76 | 0.83 | 0.86 |

- **Speed:** the racing lines stay where they are, but their speeds are worked out again for the grip: slower corners and earlier braking. Pulling away is weaker too. The speeds are kept with the track, so only the first race in new conditions pays for it.
- **Things going wrong:** mistakes, spins, wheelspin off the line and slide angles all grow with the grip that is missing (`slip`, set per weather). On slippery asphalt a mistake can end in a spin, as it can on dirt.
- **In the wet** `slip` is much stronger than on a damp track, so cars slide through fast corners too and spin about twice as often as they would with the damp numbers. The tail can also snap out at a corner (`snaps`): the car turns well past its direction of travel for about a second and the driver catches it. That costs very little time.
- **Drivers:** part of a driver's asphalt pace comes from their `gravel` rating (`gravelFeel`), so good gravel drivers move up when it rains.
- **Setup:** stiff suspension gains on dry asphalt, does nothing on damp, and costs on wet (`stiffness`).
- **Tyres:** one car alone, average ratings, on all 16 tracks:
  - in the wet, wet tyres are 2.2 to 3.8 s a lap quicker than dry ones
  - in the dry they are 0.8 to 1.5 s a lap slower
  - on a damp track it is close: dry tyres win where under about 40% of the lap is dirt (0.4 s a lap at Hell-Lanke), wet tyres above that (1.6 s in Angola). `dampWetTyresFrom` is that crossing point, so check it again after changing the grip numbers.
- **Lap times:** about 3 to 6% slower when damp and 8 to 12% slower when wet, on the right tyres.
- **Dry races** on dry tyres are bit-identical to races from before the weather was added.

`npm run race` and `npm run drama` take `--weather damp` or `--weather wet`. With 10 cars and 5 laps:

| Measure | Serra Alta dry / damp / wet | Cape Town dry / damp / wet | Angola dry / damp / wet |
|---|---|---|---|
| Overtakes per race | 2.8 / 3.6 / 6.3 | 4.3 / 4.6 / 5.7 | 4.4 / 4.1 / 5.5 |
| Races with a lead change | 63 / 59 / 69% | 61 / 59 / 69% | 70 / 68 / 69% |
| Spins per race | 0.9 / 1.6 / 4.6 | 0.3 / 0.6 / 2.1 | 1.0 / 1.1 / 2.5 |
| Wins by under 1.5 s | 54 / 45 / 41% | 49 / 39 / 41% | 45 / 41 / 57% |

(120 dry races and 80 damp and wet ones per track.)

## The timeline

`RaceTimeline` (`src/sim/types.ts`) contains:

- **Frames:** 30 Hz. Per car: x, y, z, yaw, speed, front-wheel steer, slide angle, race distance, lap, flags, pitch, roll and smoke. The flags are: on the joker, joker done, finished, mistake, airborne, puncture, spinning, retired, tyre smoke, on dirt, scraping a barrier and just landed. It's one `Float32Array`, about 400 KB for a 5-lap race.
- **Events:**
  - `lights-out`, `lap` (leader), `fastest-lap`, `finish` and `penalty`
  - `overtake`: counted only once the pass has held for 2.5 s with daylight between the cars. Joker shuffles don't count.
  - `contact` (closing speed, and punt/rear/front/side), `mistake`, `joker-in` and `joker-out`
  - `lead` (a new leader for at least 1.5 s; noted when it came through the joker)
  - `spin` (who spun, and who caused it), `failure` (puncture, engine or retired), `jump` (airtime), `landing` (a bad landing), `jump-start` and `stall`
- **Results:** position, status (finished or DNF), finish time, penalty, lap times, best lap, joker lap and grid position. Retired cars rank last.
- **Splits:** the first time any car reached each 10 m of race distance. Live gaps are "how long ago the leader was here", the same way TV timing does it.

`src/sim/timelineReader.ts` interpolates car states and works out standings and gaps at any playback time.

## Race view

`race.html` simulates a race (about 0.7 s in desktop Chrome, so it starts playing within a second without a worker), then plays it:
- **Controls:** 1×/2×/4×, pause (space), restart, skip to result and new race.
- **Cameras:** a chase camera that follows the leader, or the car you click in the tower (or keys 1–0). Also a simple helicopter camera.
- **Overlays:** a timing tower (position, team colour, number, code, joker used or on the joker, live gap, DNF), the lap counter and clock, start lights, event banners, an event ticker and a result card.
- **Effects** (`src/render/effects.ts`, one pooled particle system): dust behind cars on the dirt and a cloud on landing, tyre smoke on asphalt slides and wheelspin, engine smoke from damage or an engine failure, sparks at contacts and barrier scrapes. Cars pitch, roll and fly from the frames, and a puncture adds a wobble. The chase camera follows the direction of travel through a spin instead of spinning with the car.
- `race.play(seconds)` in the console steps playback synchronously, for tests and screenshots.

URL parameters for repeatable views are `?track=&seed=&laps=&t=&speed=&cam=chase|heli&car=&paused=1`. The track picker in the controls reloads the page with another track.

The full TV director, replays and polished overlays come in milestone 4.

## Entertainment numbers

`npm run drama` simulates 1,000 seeded 5-lap races on each track, spread over worker threads (about 7 minutes for all three tracks on 8 cores with 10 cars, 12 with 15), and checks each track against the targets in `config/drama.json`. The knobs are shared by every track. Options: `npm run drama -- 200 6` for 200 races of 6 laps, `--track track-02` for one track, `--cars 15` for a bigger field (default 10), `--set spinChance=0.4` to try a knob without editing the file, and `--json` for the raw numbers per race. It also counts **trapped cars**: cars that finish over 30 s behind the winner with no failure, spin, stall or penalty to explain it, which usually means cars locked together somewhere. It should be 0. `npm run race` takes `--cars` too.

### Current numbers

**The overtake target depends on the number of cars.** Luke likes how much passing there is today (2026-12-26), so the target was raised from 3–8 to fit the game, and the races were left alone. The ranges are in `targets.overtakesPerRace`; the harness works out the sizes in between (13 cars: 6–20). 100 races of 5 laps on each of the 24 tracks gave:

| Cars | Average over all tracks | Quietest track | Busiest track | Target |
|---|---|---|---|---|
| 10 | 5.8 | 2.2 (Serra Alta) | 9.8 (Brazil) | 3–10 |
| 12 | 10.2 | 5.1 (Serra Alta) | 15.7 (Brazil) | 5–16 |
| 15 | 18.0 | 9.0 (Serra Alta) | 26.8 (Brazil) | 8–28 |

Every track is inside its range except Serra Alta with 10 cars, which was just under the old target too. The number of laps matters much less: 15 cars over 4 laps average 17.4. Further down, the milestone 3 tables show the old 3–8 target.

With real racing lines and drifting (`mistakeRate` 0.015, `offLinePenaltyInside` 0.045, `offLinePenaltyOutside` 0.03). The tables further down are from before that change.

| Measure | Serra Alta | Vall d'Or | Hell-Lanke | Target |
|---|---|---|---|---|
| **10 cars, 300 races** | | | | |
| Overtakes per race (after the start) | 2.9 | 5.7 | 3.2 | 3–10 |
| Races with a lead change | 67% | 68% | 70% | ≥ 40% |
| Races with a notable incident | 95% | 98% | 90% | ≥ 70% |
| Wins by under 1.5 s | 49% | 47% | 55% | about 50% |
| Contacts per race | 4.4 | 5.8 | 4.3 | (not set) |
| Spins per race | 1.0 | 0.6 | 0.7 | (not set) |
| **15 cars, 130 races** | | | | |
| Overtakes per race (after the start) | 7.1 | 18.7 | 10.2 | 8–28 |
| Races with a lead change | 62% | 65% | 62% | ≥ 40% |
| Wins by under 1.5 s | 48% | 51% | 58% | about 50% |
| Trapped cars | 0 | 0 | 0 | 0 |

A lap alone on track takes about 45.5 s, 47 s and 41.5 s.

**Overtakes leave out the start.** The first 20 s after lights out (the launch and the first two corners, where about 7–8 places change hands) are reported separately as "places changed at the start". This matches how motorsport overtaking stats usually work, and it keeps the target about racing rather than the grid scramble. The window is `targets.startWindow`.

At the end of milestone 3, 1,000 races on track 1 gave:

| Measure | Result | Target |
|---|---|---|
| Overtakes per race (after the start) | 4.8 | 3–8 |
| Races with a lead change | 76% (1.8 per race, 1.0 through the joker) | ≥ 40% |
| Races with a notable incident | 95% | ≥ 70% |
| Wins by under 1.5 s | 50% (mean 1.84 s, median 1.48 s) | about 50% |
| Places changed at the start | 7.7 | (not set) |
| Decided on the last lap | 34% | (not set) |
| Joker decided the winner | 50% | (not set) |
| Winner from pole | 38% (front row 74%) | (not set) |
| Contacts per race | 5.2 (0.9 hard) | (not set) |
| Spins per race | 0.8 | (not set) |
| Failures per race | 0.36 (0.26 punctures, 0.07 engine, 0.03 retirements) | (not set) |
| Jump starts / stalls per race | 0.17 / 0.09 | (not set) |
| Bad landings per race | 1.0 | (not set) |

A notable incident is a spin, a failure, a jump start, a stall, a bad landing or a hard contact (closing at 3 m/s or more). "Joker decided the winner" means the winner took the lead for good within a few seconds of a joker move. "Decided on the last lap" means the final lead change came on the last lap.

Track 2 (Vall d'Or), with the same knobs and no extra tuning, gave:

| Measure | Result | Target |
|---|---|---|
| Overtakes per race (after the start) | 7.0 | 3–8 |
| Races with a lead change | 73% (1.7 per race, 1.0 through the joker) | ≥ 40% |
| Races with a notable incident | 97% | ≥ 70% |
| Wins by under 1.5 s | 40% (mean 2.15 s, median 1.78 s) | about 50% |
| Places changed at the start | 8.5 | (not set) |
| Decided on the last lap | 33% | (not set) |
| Joker decided the winner | 53% | (not set) |
| Winner from pole | 45% (front row 77%) | (not set) |
| Contacts per race | 6.2 (1.1 hard) | (not set) |
| Spins per race | 0.67 | (not set) |
| Bad landings per race | 1.3 | (not set) |

Track 2 has more passing (longer lap, more corners, a long start run that funnels the field) and slightly wider winning margins.

Track 3 (Hell-Lanke), same knobs, with the 108-driver field and the jam fix below:

| Measure | Result | Target |
|---|---|---|
| Overtakes per race (after the start) | 3.5 | 3–8 |
| Races with a lead change | 75% (1.9 per race, 1.2 through the joker) | ≥ 40% |
| Races with a notable incident | 88% | ≥ 70% |
| Wins by under 1.5 s | 57% (mean 1.56 s, median 1.32 s) | about 50% |
| Places changed at the start | 5.7 | (not set) |
| Decided on the last lap | 48% | (not set) |
| Joker decided the winner | 56% | (not set) |
| Winner from pole | 44% (front row 78%) | (not set) |
| Contacts per race | 4.4 (1.6 hard) | (not set) |
| Spins per race | 0.59 | (not set) |

With the same field, track 1 still meets every target (4.6 overtakes, 73% lead changes, 96% incidents, 48% under 1.5 s). Track 2 gives 6.9, 70%, 96% and 40% under 1.5 s; that last one sits right on the edge of the target's ±10% band (39.9% in the latest run, so the harness marks it OFF), as it already did before 15 grid boxes and the jam fix.

Hell-Lanke has fewer corners the sim counts (turns 5 and 6 run together as one long right-hander) and no jump, so fewer mistakes and passes; the joker does more of the work. At the drawing's width of 14 m it gave 2.7 overtakes per race; at 16 m it meets every target.

**Jams.** Where the joker and the lap run side by side at a shallow angle (track 3, before turn 1), cars could lock together for good: wedged against each other, each held inside its own road's edges, or each seeing the other as the car ahead and waiting for it (seed 7 lost three cars 90 s; with 15 cars, 13 races in 1,000 lost up to 10 cars). Nothing in a race stops a driving car for long otherwise, so a car that sits nearly stopped for 1.5 s after the start now ignores and passes through other cars for 3 s and drives free. The drama harness counts trapped cars to catch this; it is 0 on every track with 10 and with 15 cars (once, 2 cars in 1,000 races on Hell-Lanke with 10).

### 15-car races

Every track has 15 grid boxes now (the event format's biggest races). With the same knobs and 15 cars (1,000 races with the 108-driver field; 300 races with the 136-driver field gave the same picture, with no trapped cars):

| Measure | Serra Alta | Vall d'Or | Hell-Lanke | Target |
|---|---|---|---|---|
| Overtakes per race (after the start) | 14.4 | 21.7 | 12.5 | 8–28 |
| Races with a lead change | 71% | 70% | 70% | ≥ 40% |
| Races with a notable incident | 100% | 100% | 99% | ≥ 70% |
| Wins by under 1.5 s | 48% | 39% | 46% | about 50% |
| Places changed at the start | 17.3 | 16.6 | 13.1 | (not set) |
| Contacts per race | 12.2 (2.5 hard) | 14.2 (3.2 hard) | 10.3 (3.5 hard) | (not set) |
| Spins per race | 1.6 | 1.5 | 1.2 | (not set) |
| Winner from pole | 39% (front row 70%) | 46% (front row 80%) | 45% (front row 77%) | (not set) |
| Trapped cars | 0 | 0 | 0 | 0 |

The front of the race behaves as with 10 cars (lead changes, margins, pole), but there are two to three times as many overtakes and contacts, mostly further back. That is why the overtake target goes up with the field size.


What changed in tuning: spins came down (`spinChance` 0.5 → 0.3, `mistakeSpinShare` 0.12 → 0.06), along with mistakes (`mistakeRate` 0.012 → 0.009) and bad landings (`badLandingChance` 0.08 → 0.04). Each spin costs about 1.4 places, so spins were the biggest source of passes. Pole now wins 38% of the time, down from 75% in milestone 2.
