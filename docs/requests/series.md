# Requests from the Series lane

## The sim returns results in finishing order, not entry order   (status: done in #4)
- **To:** Luke (contracts)
- **File(s):** `src/contracts/raceSpec.ts` (the comment on `RaceOutcome.results`), `docs/CONTRACTS.md` section 1
- **Need:** the comment calls `results` "in entry order" and "the same type the sim returns", but `simulateRace()` returns finishing order. Broadcast puts the outcome into entry order before handing it back, so only the wording about the sim needs fixing. Broadcast has filed the same request in `docs/requests/broadcast.md`; one change settles both.
- **Workaround meanwhile:** Series only ever goes by `result.car`, so either order works.

## AI tyre choice for the weather   (status: done in the weather PR)
- **To:** World
- **File(s):** `src/sim/field.ts`
- **Need:** `aiCalls()` always picks dry tyres. When weather reaches the sim, it needs the weather as an input, e.g. `aiCalls(driver, rng, weather = 'dry')`, or every AI driver will be on dry tyres in the wet.
- **Workaround meanwhile:** none needed while every race runs dry. Series starts the player on dry tyres too (`callsFor()` in `src/series/season.ts`) and will switch that to suit the weather once the sim uses it.

## 15 grid boxes on every track   (status: done in lane/world-grid-15)
- **To:** World
- **File(s):** `grid.slots` in `tracks/*.json` (12 now)
- **Need:** Luke's new event format has heats of up to 15 cars, a 14-car Last Chance Qualifier and a 13-car final. `simulateRace()` throws for a car without a grid box. Setting `slots` to 15 on both tracks works in the sim: the back row still fits on the start spur (at 86 m of 125 m on track 1, and at 7 m of 203 m on track 2, so about 5 m from its start). 30 races per track ran without errors. With 15 cars there are about twice as many contacts as with 12 (12 per race against 7 on track 1, 15 against 8 on track 2), so `config/drama.json` may want another look. New tracks need 15 boxes too.
- **Workaround meanwhile:** the format engine caps races at the track's `grid.slots`, so heats, the Last Chance Qualifier and the final run with up to 12 cars. It uses the full format as soon as the number goes up.

## At least 75 drivers   (status: done in #5)
- **To:** Liveries
- **File(s):** `data/teams.json` (34 drivers when this was written)
- **Need:** events now take 60 to 75 cars from a bigger pool, so the game needs more than 75 drivers. The 108 liveries (27 teams of 4) would do it.
- **Workaround meanwhile:** an event takes every driver there is when there are fewer than 60.

## A race round for quarter-finals   (status: open)
- **To:** Luke (contracts)
- **File(s):** `RaceRound` in `src/contracts/raceSpec.ts`
- **Need:** add `'quarter'`. `'lcr'` can stay as the round for the Last Chance Qualifier.
- **Workaround meanwhile:** quarter-finals are sent with round `'semi'`. `raceName` says "Quarter-final 1", so the screen is right.

## The event format in the spec   (status: done in #9)
- **To:** Luke
- **File(s):** `CLAUDE.md` (the "Field" and "Event format" rows, and the "Event format" section)
- **Need:** they still describe 32 drivers, 2 heat rounds and the old Last Chance Race. `docs/series.md` has the new format.
- **Workaround meanwhile:** Series follows `docs/series.md`.

## The new points in the spec   (status: open)
- **To:** Luke
- **File(s):** `CLAUDE.md` ("Event format" section)
- **Need:** it still says event points come from the heats only, and championship points from the semis and the final. Every race now gives event points, and the top 25 of an event score championship points. `docs/series.md` has the details.
- **Workaround meanwhile:** Series follows `docs/series.md`.

## Choosing one-off liveries in the spec   (status: open)
- **To:** Luke
- **File(s):** `CLAUDE.md` ("Liveries" section, "One-off liveries")
- **Need:** it says one-offs turn up at random. That is now only for the teams you don't manage. For your own team you choose them.
- **Workaround meanwhile:** Series follows `docs/series.md`.
