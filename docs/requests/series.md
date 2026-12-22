# Requests from the Series lane

## The sim returns results in finishing order, not entry order   (status: open)
- **To:** Luke (contracts)
- **File(s):** `src/contracts/raceSpec.ts` (the comment on `RaceOutcome.results`), `docs/CONTRACTS.md` section 1
- **Need:** the comment calls `results` "in entry order" and "the same type the sim returns", but `simulateRace()` returns finishing order. Broadcast puts the outcome into entry order before handing it back, so only the wording about the sim needs fixing. Broadcast has filed the same request in `docs/requests/broadcast.md`; one change settles both.
- **Workaround meanwhile:** Series only ever goes by `result.car`, so either order works.

## AI tyre choice for the weather   (status: open)
- **To:** World
- **File(s):** `src/sim/field.ts`
- **Need:** `aiCalls()` always picks dry tyres. When weather reaches the sim, it needs the weather as an input, e.g. `aiCalls(driver, rng, weather = 'dry')`, or every AI driver will be on dry tyres in the wet.
- **Workaround meanwhile:** none needed while every race runs dry. Series starts the player on dry tyres too (`callsFor()` in `src/series/season.ts`) and will switch that to suit the weather once the sim uses it.
