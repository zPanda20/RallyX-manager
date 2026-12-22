# Requests from the Liveries lane

## Team and driver counts in the race sim docs   (status: open)
- **To:** World
- **File(s):** docs/race-sim.md
- **Need:** it says `data/teams.json` holds 17 teams. There are now 33 teams and 132 drivers: four cars per team, each with its own livery. All the drivers are still placeholders. Cars 3 and 4 use the number of car 1 or 2 plus 100.
- **Workaround meanwhile:** none needed.

## One-off liveries for an event   (status: open)
- **To:** World (`src/livery`, `src/sim/types.ts`), Series, Broadcast
- **File(s):** src/livery/liveries.ts, src/sim/types.ts, the event setup in src/series/, src/broadcast/carField.ts
- **Need:** `liveries.json` now has extra liveries marked `"oneOff": true` with a `team` and no `driver`: eight Monster flavours for the four Monster cars. Nobody uses them until something picks one.
  - **World:** add `oneOff?: boolean` to `LiveryEntry`, an optional `livery?: string` (a livery id) to `Entry`, and an optional `liveryId` to `resolveLivery` that wins over the driver and team entries.
  - **Series:** when an event is set up, sometimes give a team one of its one-offs. Pick from the event seed so replays match, keep it for the whole event, save it with the season, and set `livery` on the entry. The default is none.
  - **Broadcast:** pass `e.livery` to `resolveLivery` in `carField.ts`.
- **Workaround meanwhile:** the one-offs come after the team's normal entries, so `resolveLivery` never picks them by accident. They can be seen on the livery preview page.
