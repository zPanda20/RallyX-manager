# The series

Everything around the races: the event format, the season, management mode and spectator mode. Code is in `src/series/`.

## Event format

Luke's format. An event has 60 to 75 cars:

| Stage | Races | Who races | Who goes through |
|---|---|---|---|
| Heats 1 to 4 | 10 to 15 cars, 4 laps | Everyone, once per round | The top 48 on heat points |
| Quarter-finals | 4 × 12 cars, 4 laps | The top 48, seeded on heat points | Top 6 of each |
| Semi-finals | 2 × 12 cars, 5 laps | 24 cars | Top 5 of each go straight to the final |
| Last Chance Qualifier | 14 cars, 4 laps | The next 5 from each semi, plus the 4 with the most heat points who aren't in the final or already in this race | Top 3 |
| Final | 13 cars, 6 laps | 10 + 3 | |

**Event points** come from every race, and the later ones pay far more (Luke's idea). A win is worth 15 in a heat, 60 in a quarter-final, 120 in a semi-final, 40 in the Last Chance Qualifier and 250 in the final. The top 10 score in a heat, and everyone who finishes scores in the other races.

**Championship points** go to the top 25 of the event, from 60 for the winner down to 1. The first 10 places are the finishing order of the final. Everyone else is placed on event points, and that includes the rest of the final.

**Who goes through** is still decided on heat points alone, meaning the event points from the four heats. The 4 extra places in the Last Chance Qualifier would otherwise mostly go to the last cars of the semis, because they already have points from two knockout races.

With 60 to 75 cars and 15 to a race, that's 24 to 28 races.

### Grid boxes

Every track has 15 grid boxes, which the full format needs. The engine caps every race at the track's `grid.slots`, so a track with fewer still works, with smaller races and fewer places in the Last Chance Qualifier and the final.

### Smaller fields

The engine works from 16 cars, and `npm run series-check` tests every size from 16 to 80. With fewer than 48 cars everyone reaches the quarter-finals, and the races get smaller.

### Grids

- **Heat 1** is a random draw.
- **Heat 2** mixes up the opponents and turns the start positions round: first in heat 1 starts last in heat 2. When the races aren't all the same size it can be one place out.
- **Heat 3** goes by the championship. Drivers without points are drawn at random behind those who have some, so at the first event it's a random draw.
- **Heat 4** goes by heat points so far.
- `heats.grids` in `config/format.json` sets these. A season started before it existed keeps its old grids (every heat by the ranking so far).
- **Heats 3 and 4, quarters and semis** are dealt in a snake (1-2-3-4, then 4-3-2-1), so the races are equally strong. The best-ranked driver in each race starts on pole.
- **Quarters** are seeded on heat points.
- **Semis** are seeded on quarter-final finishes: the winners first, then the second places. Heat points split equal finishes.
- **Last Chance Qualifier:** the 10 from the semis start ahead of the 4 on heat points.
- **Final:** the semi winners at the front, then the second places, and so on. The Last Chance qualifiers start at the back.

### Ties, retirements and penalties

- **Ties on heat points** are split by the best heat finishes, then the latest heat, then the fastest heat lap, then the seeding.
- **Ties on event points** go to the driver who got further, then to the better heat ranking.
- **Retired cars** are classified last, in order of distance covered. They score 0, except in the final, where they keep the points for their position.
- **Time penalties** (jump start, missed joker) are already in the sim's race time, so they count in the finishing order.

## Season

You pick a team, and its region's championship is your season: 24 teams, 96 drivers and six rounds, each on a different track of the region. `src/series/season.ts` runs it.

- **Regions:** Europe, the Americas, and Africa, Asia and Pacific. `config/regions.json` says which teams and tracks belong to each. Luke settled the split, so ask before moving a team.
- **The other two regions** run their own seasons alongside yours, round for round, in the real sim (`others.ts`). When you reach a round, their races for it start in the background on up to four workers, while the season page is open (`othersRunner.ts`). They stop while you watch a race and pick up when you come back. The home screen shows each region's latest winner and leader. The calendar, standings and paddock screens have a tab per region.
- **Calendar:** six of the region's tracks (`regional.rounds` in `config/format.json`), in an order drawn from the season seed. In a region with more than six, the rest sit the season out. A track never sits out twice running, and a new track is raced in the first season after it was added. The browser remembers each region's last tracks under `rx.lastTracks`, apart from the save slots, so deleting a season doesn't upset the rotation. To add a track to a region, add its id to `config/regions.json`. Seasons under way keep their calendar.
- **Entries:** 75 cars at every event (`regional.entry` in `config/format.json`). The top 30 in the championship get in automatically, and the rest are drawn from everyone else. In that draw a car of the region's richest team is twice as likely to come up as one of its poorest (`entry.richest`). The first event is all draw. Teams can have up to 4 cars, and any number of them can be at an event.
- **Your team** goes by the same rules. If fewer than 2 of your cars got in, you can add cars up to 2 (`entry.playerMinimum`) before the first race. Each one replaces the lowest-seeded car from the draw.
- **Weather:** dry, damp or wet, drawn with the weights in `config/format.json`. Half of all events are dry. Rain is rare at the desert tracks (Abu Dhabi, Australia and India), where 9 in 10 are dry; `season.desert` lists them. It changes the grip and which tyres are quicker (`docs/race-sim.md`). The calls screen says what it means, and each of the player's cars starts on the usual tyres for the conditions. On a damp track a changed tyre call is kept for the rest of the event.
- **Drivers' standings:** points from every event. Ties go to the most event wins, then second places and so on, then the season's opening draw.
- **Teams' standings:** the points of all its drivers added together.
- **Manufacturers' standings:** at every event, the championship points of the best 2 cars of each make (`CARS_THAT_COUNT` in `manufacturers.ts`). A make has 2 to 4 teams, so counting every car would favour the makes with the most. They are worked out from the results, so older saves have them too.
- **One-off liveries:** a team with one-offs in `liveries.json` has a 1 in 4 chance per event (`oneOffLiveries.chance`) of running one on one of its cars. It's drawn from the season seed, kept for the whole event and saved with it (`oneOffs.ts`). It never changes a race.
- **Your own team's one-offs** are never drawn: you choose them, in the garage or on the calls screen. Any of your cars in the event can run any of them. A pick lasts from the car's next race to the end of the event, then the usual livery is back (`wearLivery` in `season.ts`). ([Screenshot](screenshots/series-garage-liveries.jpg).)
- **A single event** is a season with one entry in its calendar and no region. Its field is drawn from all 288 drivers, 60 to 75 of them.
- **Seasons from before regions** have no `region` in their save. They carry on as they were, with every team and 8 events.

## World Championship

When all three regions have finished their six rounds, the top 24 drivers of each (`world.perRegion` in `config/format.json`) go through. `src/series/world.ts` starts it.

- **Three rounds, one per region**, each on a track drawn from the six that region raced on this season. The order and the weather are drawn too.
- **72 cars.** Everyone who qualified races in every round, and everyone starts on zero points. The event format is the usual one.
- **Your team** races with the drivers who qualified. Their first calls are the last ones you used in the regional season.
- **Watch or sim.** The last page of the regional season offers both, also when none of your drivers got through. *Sim through it* runs everything that's left, a few races at a time, and *Sim through to the end* does the same from any point later on.
- **The drivers' standings** of a region have a line under the top 24 all season.
- It's a season record of its own, kept in the regional season's `world`, so points and heat 3 grids never mix. `season.html?slot=1` opens it once it has started, and `&show=region` goes back to the regional season. ([Screenshot](screenshots/series-world-championship.jpg).)

After it comes the next season (below).

## From season to season

When the World Championship is over, the season review (`#review`) shows the champions and what the winter brings. From there the player goes into the off-season (below) with the same team, or takes over another one in any region (`new-season.html?slot=1`). Points go back to zero, and the drivers go on. `src/series/career.ts` starts the next season and `src/series/winter.ts` works out the winter:

- **Ratings** move a little. Each follows its usual line for the driver's age, measured from today's 332 drivers: racecraft and consistency grow, starts, jumps and aggression fade, and pace stays about level until the forties. Chance does the rest.
- **Retirement** starts to be possible at 34 and gets likelier every year, a bit less for the better half of the drivers. About 16 of 332 retire each winter.
- **Their seats** are open in the off-season.
- **Newcomers** of 18 to 21 join the free agents, one for each driver who retired. `data/names.json` has the names, and nationalities come up as often as they do in the region today. Nobody gets the name of a driver who has raced before.
- **What is kept** of a finished season is its champions and how the player's team did (`past` in the save), shown on the home screen. Its races are gone, as a finished season takes about 600 KB and browsers allow about 5 MB.
- The numbers are in `config/career.json`. The grid stays as old, as good and as varied as it is today, however many seasons go by. `npm run series-check` tests that over 40 winters.
- A spectator's regional season goes on the same way. A single event or a season from before regions doesn't.

([Screenshot](screenshots/series-season-review.jpg).)

## The off-season

Contracts end, and drivers change teams. The driver market in `race-manager-3d-engine` runs it, the same for all 72 teams. `src/series/offSeason.ts` turns the finished season into a market and the result into the next season. The player decides for their own team on `#offseason`:

1. **Manufacturer**, when the deal has ended. A new one lasts two or three seasons. All cars are equally fast, but they look and sound different, and cost 2 to 8 credits a season.
2. **Oil partner**, when the deal has ended. Seven brands are good for reliability: engine trouble and retirements from failures happen 40% less often. Seven others pay more. A deal lasts one to three seasons. Teams with an oil brand painted on their cars (`painted` in `config/market.json`) always keep it.
3. **Contract talks** with their own drivers whose contracts have ended: pay, seasons, and a place in the team (lead, equal or support), or let them go.
4. **Free agents**, in up to six rounds. All teams bid in the same rounds, from every region. A driver takes the best offer that is good enough for them, and asks for less as the rounds go by.

- **What drivers look at** is how good the team is, the pay, their place in the team, loyalty, the make of car and their home region (`weights`). The screen says how they feel about an offer before it is sent. "Interested" means yes, unless someone offers more.
- **Changing manufacturer:** a team looks at the price, how the manufacturer's teams did last season, and how long they have been together (`makers` in `config/market.json`). About 8 of the 64 teams that can change do so each winter. The eight factory teams never change. A manufacturer has cars for four teams at most, its factory team included, and takes the best ones if more want them. The player's team can be turned down that way, and then gets its next best choice. Every manufacturer always keeps at least one team.
- **A new car** comes with the team's own liveries, one-offs included. `cars` in a season holds the teams that no longer race the car in `data/teams.json`, and `seasonTeam` gives a team with the car it has now. Races get it as `car` on each entry (`Entry.car`), which the race view and the engine sound follow.
- **Manufacturers** each pay for one of their drivers, in one of their customer teams or in the factory team. They can move that driver to the factory team while the contract runs. They never put one in the player's team. A driver they pay for in a team that leaves them goes back to them.
- **Some drivers bring money** to whichever team they drive for.
- **"Let the team decide the rest"** hands the rest of the off-season to the same rules as the other teams. An empty seat always gets somebody in the end, for little or nothing.
- **Transfers** and changes of manufacturer are kept in the new season (`transfers`, `swaps`), and shown on the home screen during the first round and on `#transfers`.
- **Only the player's decisions are saved** (`offSeason`). The rest follows from the season's seed and takes about 0.1 s to work out again, so the page can be closed at any point.
- Screenshots: [manufacturers](screenshots/series-pick-cars.jpg), [contract talks](screenshots/series-contract-talks.jpg), [free agents](screenshots/series-free-agents.jpg), [oil partners](screenshots/series-oil-partners.jpg), [transfer news](screenshots/series-transfer-news.jpg).

## During the season

After every round the paddock talks, and now and then a driver loses or changes seat. `src/series/midSeason.ts` asks the driver market in `race-manager-3d-engine` what happens, in each region on its own. Nothing is random: every change has a reason in the game, and the news says it.

- **Pressure:** a driver who is far behind their best teammate over the last rounds gets a rumour, then a last chance, and only then can lose the seat. A team that is short of money, or teammates who keep hitting each other, can lead there too. Good results or a loyal boss save the seat.
- **When:** nobody is replaced before two rounds have been raced, or after round 4. In most seasons a region has about seven last chances and up to three changes.
- **Poaching:** another team can want a driver who does well. That is a rumour first, and the new team pays for the contract.
- **Injuries:** a very hard crash (`injury.speed` in `config/market.json`) rules both drivers out, usually for a round or two. The game never says more than "ruled out". A free agent stands in. A driver can lose the seat to a stand-in who does clearly better.
- **New drivers** are free agents of the region. Whoever loses their seat becomes one.
- **The player decides about their own team**, on the home screen, until the next round's first race: keep a driver under pressure or sign a free agent, and who stands in for an injured one. Nobody replaces the player's drivers but the player. Other teams can still poach them. A decision can be changed or taken back.
- **Points stay with the team** a driver scored them for. Each driver keeps their own.
- **The World Championship** takes the best 24 who have a seat when the regional season ends. Nothing changes during it.
- **Crash speeds** come from the race's results (`hits` in `CarResult`), so watched, skipped and background races count alike. Only the hits that matter are kept (`crashes` in an event).
- **What happened is saved** (`midSeason`), not worked out again.
- Screenshots: [a driver under pressure](screenshots/series-seats.jpg), [paddock news](screenshots/series-paddock-news.jpg).

## Money and contracts

Every team in a regional season has money in the bank, and every driver has a contract. Money is in made-up credits. `src/series/money.ts` has the sums and `config/market.json` the numbers. What a driver usually earns comes from the shared driver market in `race-manager-3d-engine`.

- **The start:** each team begins a career rich (70 credits), in the middle (45) or poor (20), give or take 8. To change a team, move its id to another list under `start`. Seasons under way keep their money.
- **Salaries** go from 1 to 30 credits a season. They follow a driver's place among all 332 drivers, by the average of their ratings, and only the best earn a lot: the driver in the middle gets about 5.
- **Contracts** last one to three seasons, and are kept until they end.
- **Money moves once a year, in the winter.** Teams get prize money (56 credits for a region's best team of four cars, down to 12 for the last) and 3 for each driver who reached the World Championship. Their oil partner pays too, and so do some drivers. They pay for next season's cars, 2 to 8 credits depending on the manufacturer, and for their drivers. The eight factory teams get their cars for nothing.
- **Running contracts are always paid**, so a few teams can go into the red after a bad season.
- **Being rich doesn't last by itself.** Prize money follows results, so the head start is gone after some seasons. Teams in the middle stay at 45 to 75 credits.
- **Where it shows:** the garage (bank, salaries, cars, prize money as things stand, and each contract), the paddock, the team picker and the season review.
- A single event has no money. Saves from before money get the start of a career when they are opened.

## Saves

`src/series/saves.ts` keeps 6 slots in localStorage, as `rx.save.1` to `rx.save.6`. Each holds `{ version, savedAt, season }`. A finished season is about 660 KB, with the other regions and the World Championship in it. The other regions' finished events keep only the final classification, not every race.

- **What's saved** is the seed, team, calendar, each event's seeding, one-off liveries and results, and your calls. Standings and grids are worked out again on load.
- **The field, format and points** are copied in when a season starts, so config changes only affect new seasons. Seasons from before every race gave event points keep the old rules: event points from the heats only, and championship points from the semis and the final. Driver and team names, numbers and colours follow `data/teams.json`; ratings, teams and seats stay as they were.
- **Driver ids** had their team in them until version 2. `data/driverIds.json` has every old id with the new one, and must never lose or change a line: older saves are read with it (`driverIds.ts`), and the AI's calls are still seeded with a driver's first id, so a season under way keeps the races it would have had.
- **Money** came with version 3, **oil partners** with version 4 and **changes during a season** with version 5 and **deals with manufacturers** with version 6. A save from before gets what a new career would have started with. A season under way goes on, and its first rumours come after its next round. An off-season under way starts again from its first step.
- **Versions:** when `SeasonRecord` changes shape, raise `SAVE_VERSION` and add a step to `MIGRATIONS`. An optional field that older saves can do without doesn't need one. A save from a newer version, or one that can't be read, is reported and left alone.

## Pages

| Page | What it does |
|---|---|
| `index.html` | Main menu, saved seasons and dev tools |
| `new-season.html` | Team picker by region, with the car in its livery |
| `season.html?slot=1` | The season, with the screens below |
| `spectator.html` | Quick race, full event or regional season, with no team |
| `credits.html` | Credits. The car's credit must stay. Add new ones as another `<article>` |

The season's screens are in `src/series/ui/screens/`, one file each, and each has its own address (`season.html?slot=1#garage`):

| Screen | What it shows |
|---|---|
| Home (`#home`) | The next race, your drivers, the top of the championship, the last round and what's coming up |
| Race weekend (`#weekend`) | Every race of a round side by side: its starting grid from above, or its result. Also the event points |
| Garage (`#garage`) | Your four cars in 3D, and each driver's season, contract and ratings, and the team's money. Click a car for a closer look. `#team/<id>` is any other team's |
| Calendar (`#calendar`) | Every round, with its track, weather and winner |
| Standings (`#standings`) | Drivers, teams and manufacturers, with the points of each round |
| Paddock (`#paddock`) | Every team in the region |
| Season review (`#review`) | The champions, who retires and who comes in, and the way into the off-season. Only once the season is complete |
| Off-season (`#offseason`) | Your manufacturer, oil partner, contract talks and free agents, then your line-up for the next season |
| Transfers (`#transfers`) | Who changed teams or cars before this season, by region |
| Paddock news (`#news`) | Rumours, injuries and changes of driver after each round, by region |

`#calls/<race>` and `#result/<race>` are the calls before a race and its result. Screenshots: [home](screenshots/series-home.jpg), [starting grids](screenshots/series-starting-grids.jpg), [garage](screenshots/series-garage.jpg), [calendar](screenshots/series-calendar.jpg), [standings](screenshots/series-standings.jpg), [manufacturers](screenshots/series-manufacturers.jpg).

- **The look** follows Luke's zPanda hub: its fonts, sun, grid and hard shadows. The colours come from the team you manage (`theme.ts` works them out from `colours` in `data/teams.json` and keeps the text readable). Without a team they are the hub's pink and violet.
- **Car pictures** come from the livery garage: `garage/<livery>.webp` from the corner and `garage/top/<livery>.webp` from above (`carPictures.ts`). `npm run build` draws them. `npm run dev` draws them into `public/`, which takes about 20 seconds the first time and again after a car or livery changes. They aren't committed. A team with another car than in `data/teams.json` gets its pictures drawn in the browser, by the same code (`drawPicture.ts`) in a web worker.
- **Calls** come up before every race with one of your drivers, whether you watch or skip. They start from what you last used for that driver, or the defaults.
- **Your entries** show on the home screen before the first race, with buttons to add cars when fewer than 2 got in.
- **Skip round** runs the rest of a heat or the quarter-finals. **Skip rest of event** runs everything. Both use those same calls for your drivers without asking.
- **Watch** sends the race to the broadcast. The season page records the outcome when you come back. If you leave the broadcast early, the race is still there to run.
- **Spectator events and seasons** are seasons without a team, so they use the same save slots. A quick race isn't saved.
- **Skipped races** run in a Web Worker (`simWorker.ts`).
- **Team logos** come from `liveries/logos/<teamId>-on-dark.svg`. A team without one shows its short name instead. In every table the top 3 also show their car.
- The pages live in `src/series/ui/`, with their styles in `series.css` (shared) and `screens.css` (the season's screens).

## Config

- **`config/format.json`**: race sizes, laps, heat rounds, how each heat's grids are set, and how many go through at each stage. `entry` is the field size, how many get in on season points, and how much a rich team helps in the draw.
- **`config/market.json`**: money, prices, salaries, oil partners and how drivers choose (see The off-season, and Money and contracts).
- **`config/points.json`**: event points for each kind of race, and championship points by place in the event. `championship.fromFinal` is how many places the final's finishing order decides. `dnfScores` says whether a retired car keeps the points for its position.

## Code

- **`format.ts`** is the engine. An `EventRecord` holds the seeding and the results so far. `eventState()` works out everything else from it: grids, rankings, the next race and the final classification. Only the record needs saving.
- **`races.ts`** turns a planned race into a `RaceSpec` (`buildSpec`) and simulates one without showing it (`runSpec`). A skipped race gives exactly the result the broadcast would have shown.
- **`regions.ts`** reads `config/regions.json`. **`others.ts`** holds the other regions' seasons and **`othersRunner.ts`** runs them. **`world.ts`** is the World Championship.
- **`season.ts`** and **`saves.ts`** are described above. `specFor()` builds the `RaceSpec` for a race in the season, and `applyOutcome()` records what comes back. It ignores a race it already has, so a reload can't count twice.
- **`seeds.ts`** makes each race's seed from the season seed and the race id. Each AI driver's calls have their own seed, so changing your calls never changes theirs.

`rowsFromResults()` matches results to drivers by `result.car`. The sim returns results in finishing order, not entry order as the contract says (see [the request](requests/series.md)).

## Checks

`npm run series-check` takes about a minute. It runs:

1. 1,040 made-up events over every field size from 16 to 80, on 12-car and 15-car grids
2. that every team and track is in exactly one region, that the tracks rotate between seasons with 5 to 8 of them, and 12 made-up seasons (3 of them regional, with the other regions alongside, and the 3 World Championships that follow), saved and reloaded after every race
3. five seasons in a row for one player, with changes of team and region and off-seasons full of offers: every answer matches what the screen said, reloading changes nothing, and no money appears or disappears. Then 40 winters in a row
4. a full regional season through the real sim
5. the one-off liveries over 400 seasons: how often, and only on the team's own cars, and the player's picks for their own team

It checks that every driver is placed exactly once, the right drivers enter and go through at each stage, and the points and standings add up. It also checks that every change of driver during a season has a reason in the news, and that every seat always has one driver. Add a number for another season seed, or `-- --quick` to stop after the first real event. The region goes by the seed, so three seeds in a row cover all three. Real races are spread over threads by `scripts/series-pool.ts`.
