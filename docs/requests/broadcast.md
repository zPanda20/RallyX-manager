# Requests from the Broadcast lane

## Order of `RaceTimeline.results`   (status: open)
- **To:** Luke (contracts), World (sim)
- **File(s):** `docs/CONTRACTS.md`, `src/sim/raceSim.ts`
- **Need:** `docs/CONTRACTS.md` says results come "in entry order, as the sim returns it", but `simulateRace()` returns them in finishing order. Either is fine, but the text should match. Suggested: keep the sim as it is and reword the contract to "`RaceOutcome.results` is in entry order; `RaceTimeline.results` is in finishing order".
- **Workaround meanwhile:** Broadcast sorts the results into entry order before `finishRace()`, as `RaceOutcome` promises. Code that calls `simulateRace()` itself should look results up by `car`, not by index.
