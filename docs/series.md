# The series

Everything around the races: the event format, the season, management mode and spectator mode. Code is in `src/series/`.

## Event format

An event runs heats, then a Last Chance Race, then two semi-finals, then the final. With today's 34 drivers:

| Stage | Races | Who races | Who goes through |
|---|---|---|---|
| Heat 1 and Heat 2 | 4 races each (9, 9, 8, 8 cars), 4 laps | Everyone, once per round | Ranks 1–16 on heat points go to the semis |
| Last Chance Race | 12 cars, 4 laps | Ranks 17–28 | Top 4. Ranks 29–34 are out after the heats |
| Semi-finals | 2 × 10 cars, 5 laps | The 16 plus the 4 | Top 5 of each |
| Final | 10 cars, 6 laps | | |

That's 12 races.

### Other field sizes

`eventShape()` works the race sizes out from the number of drivers. `npm run series-check` tests every size from 16 to 40.

- **Heats** aim for `raceSize` cars (8). They grow to `maxRaceSize` (9) before another race is added, so 34 drivers get 4 races rather than 5 small ones.
- **Up to 20 drivers** all fit in the semis, so there's no Last Chance Race and the heats only decide the grids.
- **From 21 to 27 drivers** the Last Chance Race is smaller than 12 and nobody goes out after the heats.

### Grids

- **Heat 1** goes by seeding: the championship order, or a seeded draw for the first event.
- **Heat 2** goes by the ranking after Heat 1.
- **Heats and semis** are dealt in a snake (1-2-3-4, then 4-3-2-1), so the races are equally strong. The best-ranked driver in each race starts on pole.
- **Last Chance Race** goes by heat ranking.
- **The Last Chance qualifiers** are seeded 17 to 20 for the semis, in the order they finished.
- **The final** has the semi winners at the front, then the second places, and so on. The better seed goes ahead.

### Ties, retirements and penalties

- **Ties on heat points** are split by the best finishes, then the latest round, then the fastest lap, then the seeding.
- **Retired cars** are classified last, in order of distance covered. They score 0 in heats and semis. In the final they keep the points for their position.
- **Time penalties** (jump start, missed joker) are already in the sim's race time, so they count in the finishing order.

## Config

- **`config/format.json`**: race sizes, laps, heat rounds and how many go through at each stage. Tracks have 12 grid boxes, so no race can be bigger than 12. `series-check` fails if one would be.
- **`config/points.json`**: heat points, and championship points for the semis and the final. A finalist scores both. `dnfScores` says whether a retired car keeps the points for its position.

## Code

- **`format.ts`** is the engine. An `EventRecord` holds the seeding and the results so far. `eventState()` works out everything else from it: grids, rankings, the next race and the final classification. Only the record needs saving.
- **`races.ts`** turns a planned race into a `RaceSpec` (`buildSpec`) and simulates one without showing it (`runSpec`). A skipped race gives exactly the result the broadcast would have shown.
- **`seeds.ts`** makes each race's seed from the season seed and the race id. Each AI driver's calls have their own seed, so changing your calls never changes theirs.

`rowsFromResults()` matches results to drivers by `result.car`. The sim returns results in finishing order, not entry order as the contract says (see [the request](requests/series.md)).

## Checks

`npm run series-check` takes about 25 seconds. It runs 1,000 made-up events over every field size, then a full event and a full season through the real sim. It checks that every driver is placed exactly once, the right drivers go through at each stage and the points add up. Add a number for another season seed, or `-- --quick` to leave out the season.
