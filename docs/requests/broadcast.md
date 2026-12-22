# Requests from the Broadcast lane

## Order of `RaceTimeline.results`   (status: done in #4)
- **To:** Luke (contracts), World (sim)
- **File(s):** `docs/CONTRACTS.md`, `src/sim/raceSim.ts`
- **Need:** `docs/CONTRACTS.md` says results come "in entry order, as the sim returns it", but `simulateRace()` returns them in finishing order. Either is fine, but the text should match. Suggested: keep the sim as it is and reword the contract to "`RaceOutcome.results` is in entry order; `RaceTimeline.results` is in finishing order".
- **Workaround meanwhile:** Broadcast sorts the results into entry order before `finishRace()`, as `RaceOutcome` promises. Code that calls `simulateRace()` itself should look results up by `car`, not by index.

## Trackside cameras in track files   (status: done in lane/world-track-3: `CameraDef` in `src/track/trackTypes.ts`, every track's list empty)
- **To:** World
- **File(s):** `src/track/trackTypes.ts`, optionally `tracks/*.json`
- **Need:** `TrackDef.cameras` is `unknown[]`. Please type it as `{ kind: 'corner' | 'jump' | 'joker' | 'start'; path: PathId; s: number; lateral: number; height: number; aim?: number }[]`, which is what Broadcast reads (see `docs/broadcast.md`, "Placing cameras by hand"). An empty list is fine: spots are generated from the track's shape. Only add entries where a generated spot looks wrong.
- **Workaround meanwhile:** the same type is `CameraDef` in `src/broadcast/cameraSpots.ts`, and entries that don't fit it are skipped with a console warning.

## Grid slots for 15 cars   (status: done in lane/world-grid-15)
- **To:** World
- **File(s):** `tracks/track-01.json`, `tracks/track-02.json`, new tracks, and the `slots` value in `scripts/trace-track-*.ts`
- **Need:** heats will have 10 to 15 cars (Luke's new event format), but `grid.slots` is 12, so `simulateRace()` throws "no grid slot for car 12" with 13 or more. Please make it 15 on every track.
- **Workaround meanwhile:** none for the sim. The broadcast itself has been tested with 15 cars by raising `slots` in a test.
