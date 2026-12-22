# Contracts between lanes

These are the hand-off points between lanes. Code against them, not against another lane's internals. To change one, write a request (see `docs/requests/README.md`).

## 1. Race hand-off: Series → Broadcast → Series

Code: `src/contracts/raceSpec.ts`.

- **`RaceSpec`** is everything needed to run and show one race:
  - `id`, `trackId`, `seed`, `laps`
  - `entries`: grid order with calls already set
  - `weather`, `round`, `raceName`, optional `eventName`
  - `focusDriverIds`: the player's drivers, for the director to favour a little
  - `returnUrl`: where to go afterwards
- **`RaceOutcome`** is `{ specId, results: CarResult[], skipped }`. `results` is in entry order (`results[i].car === i`), and each result's `position` is the finishing place. The sim returns finishing order (see section 2), so whoever builds the outcome sorts by `car` first.
- **Flow:**
  1. Series calls `sendRaceToBroadcast(spec)`, which saves it to sessionStorage and opens `race.html?spec=pending`.
  2. Broadcast calls `readPendingRace()`, then `simulateRace(ctx, setupFromSpec(spec), KNOBS)`, then plays the race.
  3. When the viewer clicks Continue, Broadcast calls `finishRace(spec, outcome)`, which saves the outcome and returns to `returnUrl`.
  4. Series calls `takeRaceOutcome()`.
- **Determinism:** the same spec always gives the same race, in Node and in every browser. So Series may simulate races itself (for "skip the whole round to results", or to fill in races the player skips) and get exactly what the broadcast would have shown.
- **`race.html` opened with no pending spec** keeps working as today: a quick random race for development. Broadcast must keep that working.

## 2. Simulation API (World owns it, everyone uses it)

- `createSimContext(track)`, `simulateRace(ctx, setup, knobs)` → `RaceTimeline` (`src/sim/raceSim.ts`). Call `await initPhysics()` (`src/sim/physics.ts`) once before the first race.
- `RaceTimeline` holds the frames (`F` / `FRAME_STRIDE` / `FLAG`), `events: RaceEvent[]` and `results: CarResult[]`. `results` is in finishing order (winner first), so match a result to its entry by `result.car`, never by array index. See `src/sim/types.ts`.
- Reading playback: `sampleCar`, `standingsAt`, `leaderLap`, `firstReachAt` (`src/sim/timelineReader.ts`).
- The field: `TEAMS`, `DRIVERS`, `teamOf`, `aiCalls(driver, rng)`, `defaultCalls()` (`src/sim/field.ts`). `RaceCalls` is the player's pre-race calls.
- Tracks: `TRACKS`, `trackDef(id)`, `trackName(def)` (`src/track/tracks.ts`). `new Track(def)`.
- Knobs: `KNOBS` (`src/sim/knobs.ts`, from `config/drama.json`).
- **World may add** event types, frame fields and flags. Broadcast should ignore unknown event types rather than crash.

## 3. Rendering building blocks (Broadcast owns `src/render/`)

- `createStage(canvas, track, teamColours)` and `Effects` are also used by the track preview (World). Broadcast may extend them but must keep the existing signatures working, or update the track preview in the same PR after a request.

## 4. Data files

| File | Owner | Read by |
|---|---|---|
| `data/teams.json` (`teams`, `drivers` with ratings) | Liveries | Everyone, via `src/sim/field.ts` |
| `liveries/liveries.json` + PNGs | Liveries | Everyone, via `src/livery/liveries.ts` (`resolveLivery`) |
| `tracks/*.json` | World | Everyone, via `src/track/tracks.ts` |
| `config/drama.json` | World | The sim |
| `config/format.json`, `config/points.json` | Series | Series |

## 5. Weather

- `Weather` is `'dry' | 'damp' | 'wet'` (`src/sim/types.ts`), the same for the whole race. Damp means the rain has stopped and the track is drying. Wet means it is raining.
- Series sets `RaceSpec.weather`. `setupFromSpec()` passes it on as `RaceSetup.weather`, and the sim uses it (`docs/race-sim.md`, "Weather"). Left out means dry.
- **To read it while a race plays:** `RaceTimeline.weather`. In the race view, `stage.rain` is null unless it is raining.
- `aiCalls()` and `drawGrid()` take the conditions (`{ weather, dirt }`) as their last argument, so AI teams fit tyres to suit. Without it they assume dry.
