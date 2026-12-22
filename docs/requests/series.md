# Requests from the Series lane

## Race results come in finishing order, not entry order   (status: open)
- **To:** Luke (contracts)
- **File(s):** `src/contracts/raceSpec.ts` (the comment on `RaceOutcome.results`), `docs/CONTRACTS.md` section 1
- **Need:** both say `results` is in entry order (`results[i].car === i`). `simulateRace()` sorts them by finishing position (`timeline()` in `src/sim/raceSim.ts`), and `race.html`, `npm run race` and `npm run drama` rely on that. Please change the text to "in finishing order; use `result.car` to find the entry". The sim should stay as it is.
- **Workaround meanwhile:** Series only ever goes by `result.car`, so either order works.

## AI tyre choice for the weather   (status: open)
- **To:** World
- **File(s):** `src/sim/field.ts`
- **Need:** `aiCalls()` always picks dry tyres. When weather reaches the sim, it needs the weather as an input, e.g. `aiCalls(driver, rng, weather = 'dry')`, or every AI driver will be on dry tyres in the wet.
- **Workaround meanwhile:** none needed while every race runs dry.
