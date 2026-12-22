# Requests from the Liveries lane

## Team and driver counts in the race sim docs   (status: done in lane/world-grid-15)
- **To:** World
- **File(s):** docs/race-sim.md
- **Need:** it says `data/teams.json` holds 17 teams. There are now 34 teams and 136 drivers: four cars per team, each with its own livery. All the drivers are still placeholders. Cars 3 and 4 use the number of car 1 or 2 plus 100.
- **Workaround meanwhile:** none needed.

## One-off liveries for an event   (status: open)
- **To:** World (`src/livery`, `src/sim/types.ts`), Series, Broadcast
- **File(s):** src/livery/liveries.ts, src/sim/types.ts, the event setup in src/series/, src/broadcast/carField.ts
- **Need:** `liveries.json` now has extra liveries marked `"oneOff": true` with a `team` and no `driver`: 8 Monster flavours and 8 Red Bull flavours. Nobody uses them until something picks one.
  - **World:** add `oneOff?: boolean` to `LiveryEntry`, an optional `livery?: string` (a livery id) to `Entry`, and an optional `liveryId` to `resolveLivery` that wins over the driver and team entries.
  - **Series:** when an event is set up, sometimes put one of a team's one-offs on one of its cars, at random (Luke, 2026-12-22). There is no player choice for now, and a one-off only ever goes on its own team's cars. Pick from the event seed so replays and reloads match, keep it for the whole event, save it with the season, and set `livery` on the entry. The default is none. About 1 event in 4 per team is a starting suggestion.
  - **Broadcast:** pass `e.livery` to `resolveLivery` in `carField.ts`.
- **Workaround meanwhile:** the one-offs come after the team's normal entries, so `resolveLivery` never picks them by accident. They can be seen on the livery preview page.
