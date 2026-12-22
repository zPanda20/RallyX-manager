# The series

Everything around the races: the event format, the season, management mode and spectator mode. Code is in `src/series/`.

## Event format

Luke's format. An event has 60 to 75 cars:

| Stage | Races | Who races | Who goes through |
|---|---|---|---|
| Heats 1 to 4 | 10 to 15 cars, 4 laps | Everyone, once per round | The top 48 on event points |
| Quarter-finals | 4 × 12 cars, 4 laps | The top 48, seeded on event points | Top 6 of each |
| Semi-finals | 2 × 12 cars, 5 laps | 24 cars | Top 5 of each go straight to the final |
| Last Chance Qualifier | 9 cars, 4 laps | The next 5 best from the semis, plus the 4 with the most event points who aren't in the final or already in this race | Top 3 |
| Final | 13 cars, 6 laps | 10 + 3 | |

**Event points** come from the heats: the top 10 in each heat race score. They are separate from championship points.

With 60 to 75 cars and 15 to a race, that's 24 to 28 races.

### The next 5 from two semi-finals

The 5 places are shared across both semis. Better finishes go first: both 6th places, both 7th places, then one of the 8th places. The 8th-placed driver with the better event points ranking gets it.

### 12 grid boxes for now

Every track has 12 grid boxes today, so the engine caps every race at the track's `grid.slots`. The heats run with up to 12 cars, and 2 drivers (not 3) come through the Last Chance Qualifier into a 12-car final. An event is then 28 to 36 races. When World raises `grid.slots` to 15 (see [the request](requests/series.md)), new events use the full format without a code change.

### Smaller fields

The engine works from 16 cars, and `npm run series-check` tests every size from 16 to 80. With fewer than 48 cars everyone reaches the quarter-finals, and the races get smaller.

### Grids

- **Heat 1** goes by the event's seeding, and later heats by event points so far.
- **Heats, quarters and semis** are dealt in a snake (1-2-3-4, then 4-3-2-1), so the races are equally strong. The best-ranked driver in each race starts on pole.
- **Quarters** are seeded on event points.
- **Semis** are seeded on quarter-final finishes: the winners first, then the second places. Event points split equal finishes.
- **Last Chance Qualifier:** the 5 from the semis start ahead of the 4 on event points.
- **Final:** the semi winners at the front, then the second places, and so on. The Last Chance qualifiers start at the back.

### Ties, retirements and penalties

- **Ties on event points** are split by the best heat finishes, then the latest heat, then the fastest heat lap, then the seeding.
- **Retired cars** are classified last, in order of distance covered. They score 0 in heats and semis, and in the final they keep the points for their position.
- **Time penalties** (jump start, missed joker) are already in the sim's race time, so they count in the finishing order.

## Config

- **`config/format.json`**: race sizes, laps, heat rounds and how many go through at each stage. `entry` is the field size and how many get in on season points.
- **`config/points.json`**: event points for the heats, and championship points for the semis and the final. A driver can score in both. `dnfScores` says whether a retired car keeps the points for its position.

## Code

- **`format.ts`** is the engine. An `EventRecord` holds the seeding and the results so far. `eventState()` works out everything else from it: grids, rankings, the next race and the final classification. Only the record needs saving.
- **`races.ts`** turns a planned race into a `RaceSpec` (`buildSpec`) and simulates one without showing it (`runSpec`). A skipped race gives exactly the result the broadcast would have shown.
- **`seeds.ts`** makes each race's seed from the season seed and the race id. Each AI driver's calls have their own seed, so changing your calls never changes theirs.

`rowsFromResults()` matches results to drivers by `result.car`. The sim returns results in finishing order, not entry order as the contract says (see [the request](requests/series.md)).

## Checks

`npm run series-check` takes about 10 seconds. It runs 1,040 made-up events over every field size from 16 to 80, on 12-car and 15-car grids, then a 72-car event through the real sim. It checks that every driver is placed exactly once, the right drivers go through at each stage and the points add up. Add a number for another seed. Real races are spread over threads by `scripts/series-pool.ts`, and until there are 72 drivers, stand-ins fill the field.
