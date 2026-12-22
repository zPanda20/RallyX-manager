# Requests from the Broadcast lane

## Order of `RaceTimeline.results`   (status: open)
- **To:** Luke (contracts), World (sim)
- **File(s):** `docs/CONTRACTS.md`, `src/sim/raceSim.ts`
- **Need:** `docs/CONTRACTS.md` says results come "in entry order, as the sim returns it", but `simulateRace()` returns them in finishing order. Either is fine, but the text should match. Suggested: keep the sim as it is and reword the contract to "`RaceOutcome.results` is in entry order; `RaceTimeline.results` is in finishing order".
- **Workaround meanwhile:** Broadcast sorts the results into entry order before `finishRace()`, as `RaceOutcome` promises. Code that calls `simulateRace()` itself should look results up by `car`, not by index.

## Trackside cameras in track files   (status: open)
- **To:** World
- **File(s):** `src/track/trackTypes.ts`, optionally `tracks/*.json`
- **Need:** `TrackDef.cameras` is `unknown[]`. Please type it as `{ kind: 'corner' | 'jump' | 'joker' | 'start'; path: PathId; s: number; lateral: number; height: number; aim?: number }[]`, which is what Broadcast reads (see `docs/broadcast.md`, "Placing cameras by hand"). An empty list is fine: spots are generated from the track's shape. Only add entries where a generated spot looks wrong.
- **Workaround meanwhile:** the same type is `CameraDef` in `src/broadcast/cameraSpots.ts`, and entries that don't fit it are skipped with a console warning.
