# Rallycross Manager — 3D Racing Sim (working title)

> **Parallel work:** several Claude Code sessions build this at once, each in its own **lane**. Before doing anything, read `docs/OWNERSHIP.md` (which files your lane may edit, git workflow) and `docs/CONTRACTS.md` (the hand-offs between lanes, code in `src/contracts/`). Milestones 1–3, tracks 1–2, the Series format engine and Broadcast parts 1–2 are on `main`. Current lanes: **World** (tracks, sim, scenery, sound), **Broadcast** (milestone 4), **Series** (milestone 5), **Liveries** (Luke's livery chat).

Read this first. It records the decisions already made. Ask before changing anything marked **Decided**.

## The game in one paragraph

A browser rallycross series sim with huge fields (75-car events, and 72 four-car teams split over three regional championships), mixed tarmac/gravel tracks, jumps, a mandatory joker lap, contact and mechanical drama. **Management mode:** you pick a team, make pre-race calls, then watch the race play out on an AI-directed TV broadcast. **Spectator mode:** just watch. Teams run cars from multiple manufacturers, in liveries that Luke paints himself. **The goal is entertainment:** every race should be fun to watch.

## Decided

| Topic | Decision |
|---|---|
| Player role | Management mode: **pre-race calls only, then watch**. Spectator mode: watch only. No live input during a race. |
| Players | **Single-player first.** Structure everything so a shared multiplayer room can be added later without a rewrite (see Architecture). |
| Season | **Regional championships** (`config/regions.json`): Europe, the Americas, and Africa, Asia and Pacific. Each has 24 teams, 96 drivers and six rounds, one on each of its own tracks. You race in your team's region. The other two regions race in the background. Then the top 24 drivers of each region meet in the **World Championship**: 72 cars, three rounds, everyone from zero points. |
| Event format | **75-car events:** 4 heat rounds, quarter-finals, semi-finals, a Last Chance Qualifier and a 13-car final (see Event format). Races of up to 15 cars. |
| Excitement | All of: **contact and bumping, joker lap drama, jumps and big slides, mechanical failures.** |
| Simulation | **Hybrid:** scripted racing lines and pace, plus a light physics layer for contact, spins, slides and jumps. |
| Pre-race calls | **Joker lap timing, driver aggression, car setup/tyres, start strategy.** |
| Management depth | **Light:** pick a team, make race calls, watch, score points. Seasons only. No budget or upgrades in v1. **Driver contracts and free agency** are planned for the off-season, using the shared driver market (`docs/MARKET.md` in `race-manager-3d-engine`). They are not in RallyX yet. |
| Field | **72 teams × 4 cars = 288 drivers**, all fictional, with ratings (`data/teams.json`). **Drivers can change teams** (the moves themselves aren't built yet), so a driver's id never has a team in it (`dax-moreau`). Their `team` and `seat` (1–4) say what they drive. 44 more drivers are free agents without a team (`freeAgents`), waiting for the driver market. Seven of the teams are real sponsor brands: Monster Energy, Red Bull, Scalextric, The North Face, BackPocket, JF Design and Muc-Off. Another 38 are heritage teams from Luke's sheets, mostly real brands, with only one factory team per car make. Their race numbers start with a 0 (035), so a number can be text. 75 of a region's 96 drivers enter each event. |
| Cars | **Multiple manufacturers** (`data/cars.json`; each team's car is `car` in `data/teams.json`). All cars drive the same, so the racing is close. Teams will be able to swap manufacturers in the off-season (not built yet). |
| Liveries | **Luke paints images** on a template PNG. The game projects them onto the car. Race numbers are added at runtime. A livery belongs to a team's seat, never to a driver. |
| Tracks | **18 hand-designed** circuits, six per region, defined as data. |
| Cameras | **AI TV director:** automatic broadcast cuts to the action, with replays. |
| Pacing | **Every race is watchable**, at 1×/2×/4× speed or skipped to the result. |
| Damage | **Effects only:** smoke, sparks, a puncture wobble and lost pace. The car model never changes. No rollovers, no parts falling off. |
| Platform | **Laptop browser** (desktop Chrome first). Hosted on GitHub Pages. |
| Look | **Modern TV broadcast:** clean overlays, timing tower, joker indicators, slick replays. |

## Licence (must do)

The car is **"Rally Car 01" by vinish.dev, CC BY 4.0** (https://vinish.dev/free-3d-models/low-poly-cars#rally-car-01). Put the credit line in the README and on an in-game Credits screen. Keep the original file unchanged in `assets/cars/`. Any changes happen at load time in code.

## The car model (measured)

- Root `RallyCar01` with children `Body`, `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`.
- Wheels at X ±0.79, Y 0.33, Z +1.32 (front) / −1.23 (rear). Wheel radius about 0.33 m. Right wheels are turned 180° about Y, so spinning on local X rolls forward on both sides.
- Metres, +Y up, front faces +Z, origin on the ground under the car. Size about 1.86 × 1.60 × 4.18 m (height includes the roof spoiler).
- Flat-shaded, no textures, **no UVs**. About 2,700 triangles, about 118 KB.
- Materials: `Paint`, `Paint2`, `Stripe`, `Glass`, `Trim`, `Tyre`, `Rim`, `Headlight`, `Taillight`.
- **Baked-in details to deal with at load time:** the model has geometry for a door number board with "07" on it, plus white stripes in `Stripe`. Find these faces in code and either hide them or re-colour them, so the projected livery and the runtime numbers own the car's look. Document what you did.
- Steering: wrap `Wheel_FL` and `Wheel_FR` in steering pivot groups at load time (steer on Y, spin on X).

## Liveries (Decided approach)

- **Image projection, not UVs.** A shader (an `onBeforeCompile` patch on the standard material) projects the livery image using **object-space position**:
  - left side panel for faces pointing +X (the car's own left; `Wheel_FL` is at +X)
  - right side panel for −X
  - top panel for +Y
  - front panel for +Z
  - rear panel for −Z
  
  Blend between panels by the face normal. Flat shading means each face mostly picks one panel, which suits the style.
- The projection applies to `Paint`, `Paint2` and `Stripe`. `Glass`, `Trim`, `Tyre`, `Rim` and both lights stay as they are.
- **Template tool:** `npm run template` renders a **2048 × 1024 PNG template**. It has the car's real outline (silhouette plus panel and window lines) in each of the five panels, labelled, with a safe area for numbers. Luke paints over this in any app.
- **Liveries folder:** `liveries/<liveryId>.png` plus `liveries/liveries.json`, which maps each livery to a team, or to one `seat` of a team, with optional `Paint`/`Paint2` fallback colours and a number colour/plate style.
- **Race numbers** are drawn at runtime with a small canvas texture onto plates on both doors and the roof (the roof plate matters for overhead cameras). One livery can carry any number.
- A **livery preview page** (turntable plus the template on screen) for checking a new livery quickly. Drop a PNG in and see it on the car.
- **One-off liveries:** a team can have extra liveries for single events, marked `"oneOff": true` in `liveries.json`. Monster's and Red Bull's cars normally all run their team's standard livery, and the flavours are one-offs. One-offs turn up at random for now, and only on their own team's cars.
- Fallback: if a car has no livery image, generate a simple two-colour design from the team colours so the grid is never blank.

## Architecture (Decided)

- **Stack:** Vite, TypeScript, three.js, Rapier (`@dimforge/rapier3d-compat`) for the physics layer. Static build for GitHub Pages.
- **Simulate first, then render.** The race simulation runs at a fixed timestep (60 Hz) and is **deterministic from a seed plus the pre-race calls** (seeded RNG only, never `Math.random`). It writes a **race timeline**:
  - each car's position, rotation, speed, wheel steer, slide amount, airborne flag and effect states, sampled at about 30 Hz
  - an **event stream** (overtakes, contact, spins, jumps, joker entry/exit, failures, finish)
- The **renderer only plays timelines back.** That gives fast-forward, skip-to-result, instant replays and the director's look-ahead almost for free. It also makes multiplayer easy later: one machine simulates, everyone else plays the same timeline.
- Simulate in chunks ahead of playback (in a Web Worker if needed), so a race starts playing within about a second.
- Keep the sim free of rendering code so it can later run on a server.

## Racing simulation (Hybrid)

**Scripted layer (decides pace and racecraft):**
- Each track has a centreline with several **racing lines** (inside, outside, defensive) and the **joker branch**.
- Cars follow a line using a target speed that comes from the corner's curvature, the surface (tarmac or gravel) and the weather. That's adjusted by driver ratings, setup, tyres, damage, a small per-lap variation (consistency) and mistakes.
- Overtaking happens through line choice (switchbacks, dives up the inside, the outside line on gravel), the joker offset, mistakes, and contact.
- Driver ratings (0–100): `pace`, `racecraft`, `aggression`, `consistency`, `starts`, `gravel`, `tarmac`, `jumps`.

**Physics layer (Rapier; makes it look and feel real):**
- A simple box/capsule body per car. Contact pushes cars apart and can turn into a **bump** (lost time), a **spin** (lost positions) or a **puncture/damage**, depending on impact speed, angle and the aggression setting.
- **Jumps:** real airtime with a landing bounce. A bad landing (low `jumps` rating or soft/stiff setup mismatch) means a wobble or lost time.
- **Slides:** visual drift angle driven by surface and speed. Bigger on gravel.
- After an incident, the car blends back to the scripted line.

**Joker lap:**
- Mandatory once per race. The joker route is longer (about +2–3 s).
- Missing it means a time penalty.
- The timing tower shows who has used their joker and **a projected order** once everyone has.

**Mechanical failures:** a small chance per race (tunable), raised by damage and aggression. Types: puncture (wobble, big slowdown), engine issue (smoke, lower top speed), retirement.

**Starts:** standing starts from a staggered grid (rows of 3–4). A good launch gains places. A big launch can wheelspin, stall or **jump start** (time penalty).

## Entertainment tuning (must do)

Fun is the goal, so measure it. `npm run drama` simulates 1,000 seeded races per track and reports:
- overtakes per race
- lead changes
- races decided in the last lap
- contacts, spins and failures per race
- the share of races with at least one notable incident
- average winning margin
- how often the joker changes the outcome

Put targets and tuning knobs in one `config/drama.json` (contact probability, spin chance, failure rate, pace spread, mistake rate, and so on). Tune until the numbers hit the targets. Starting targets, to adjust by watching:
- 8–28 overtakes per race with 15 cars, 5–16 with 12 and 3–10 with 10 (raised to fit today's races, which Luke likes)
- at least 1 lead change in 40% of races
- at least 1 notable incident in 70% of races
- finals decided by under 1.5 s about half the time

No rubber-banding. The drama comes from close car parity (all cars drive the same), the joker, mistakes and contact.

## AI TV director

- Reads the event stream **ahead of playback** (the timeline is pre-simulated) and scores moments: contact, overtake, battle under 0.5 s, jump, joker entry/exit, spin, failure, last lap, photo finish. Recent shots are scored down so it doesn't repeat itself.
- **Cameras:**
  - helicopter (follows the lead pack or the hottest battle)
  - trackside cameras placed per track
  - jump cam (low, at the jump landing)
  - joker cam
  - chase/rear cam
  - start-line cam
  - roof cam (looks over the car's roof)
- **Cuts** happen at least 2 s apart, with a smooth move or a hard cut depending on the shot.
- **Instant replays** after big incidents, using slow motion and a different camera angle. A **top-moments replay** reel after each race.
- Spectator and management modes use the same director. In management mode it **favours your drivers** a little without ignoring the main action.

## Broadcast overlays (modern TV look)

- Timing tower: position, number, driver short name, gap/interval, joker used, places gained or lost.
- Lap counter, race name (Heat 2 Race 3, Semi 1, Final…) and a weather icon.
- Event pop-ups: "JOKER", "CONTACT", "PUNCTURE", "FASTEST LAP", "JUMP START".
- A driver name card when the camera cuts to a car.
- A small track map with dots coloured by team.
- Results screen after each race. Event standings between rounds.
- Playback controls: 1×/2×/4×, skip to result, replay last incident.

## Event format (tunable numbers in `config/format.json` and `config/points.json`)

Full details: `docs/series.md` (the Series lane owns the format). In short, for the 75 cars of a regional event:

| Stage | Races | Who goes through |
|---|---|---|
| Heats 1–4 | Everyone once per round, races of 10–15 cars, 4 laps | Top 48 on event points |
| Quarter-finals | 4 × 12 cars, 4 laps | Top 6 of each |
| Semi-finals | 2 × 12 cars, 5 laps | Top 5 of each go straight to the final |
| Last Chance Qualifier | 14 cars (next 5 from each semi + 4 best on event points not yet through), 4 laps | Top 3 |
| Final | 13 cars, 6 laps | — |

- **Heat grids:** heat 1 is a random draw, heat 2 reverses the start positions against new opponents, heat 3 goes by championship order (a draw for drivers without points), and heat 4 by event points so far. This stops a lucky first draw deciding the event.
- **Entries:** the top 30 in season points are in automatically. The rest are drawn at random from the remaining drivers. A team can have anywhere from none to all four of its cars at an event. The player follows the same rules, but can bring their team up to 2 cars if fewer get in. Later, richer teams will be more likely to be drawn.
- **Event points** come from the heats (top 10 in each heat race score). **Championship points** come from the semis and the final.
- That's 28 races per event with 75 cars. Races are capped at each track's `grid.slots`, which is 15 on every track.
- The engine works for any field from 16 cars upwards.
- A season is your team's regional championship: six rounds, one on each of the region's tracks, in a random order. After it comes the World Championship: three rounds, one per region, for the top 24 drivers of each. You can race it, watch it or sim through it. Single events in spectator mode draw 60–75 cars from all 72 teams. Seasons saved before regions carry on with all the teams and 8 events.

## Management mode (light)

- New season: pick one of the 72 teams, listed by region. You manage all four of its cars.
- Before each of your drivers' races, set:
  - **Joker plan:** early / mid / late / reactive (take it when it gains clear air or covers a rival).
  - **Aggression:** clean / balanced / elbows-out.
  - **Setup:** surface bias (gravel ↔ tarmac), suspension (soft for jumps ↔ stiff for tarmac), tyres (dry / wet, given the weather).
  - **Start:** safe / normal / big launch.
- Each call has a clear trade-off with a one-line hint. Defaults are sensible, so you can skip straight to watching.
- AI teams make their own calls from their personalities.
- **Weather** per event: dry / damp / wet. It changes grip by surface and makes the tyre choice matter.
- Save the season in localStorage. Season standings for drivers and teams.

## Spectator mode

Pick a track (or a full event), pick the weather, and watch. You can also pick "random season", choose a region and watch a whole championship unfold.

## Tracks (18, data-driven)

- Each is a JSON file with:
  - centreline points
  - width
  - surface segments (tarmac or gravel)
  - elevation, including jumps (crest position, height, landing)
  - the joker branch (where it splits and rejoins)
  - start grid slots
  - trackside camera positions
  - simple scenery tags
- Lap length of about 0.9–1.3 km and lap times around 45–60 s. Make each track different (a big jump, a tight hairpin, a long gravel sweeper, a fast joker).
- The low-poly environment matches the car's flat-shaded style: barriers, tyre walls, grandstands, crowd cards, marshal posts, banners for fictional sponsors. Dust on gravel, spray in the wet.
- Track names and the series name are placeholders until Luke names them.

## Performance (laptop browser)

- Up to 15 cars on track, about 2.7k triangles each.
- Pooled particles for dust, spray, smoke and sparks. A soft shadow blob or a single shadow-casting light.
- 60 fps on a mid-range laptop at 1080p.
- Load the car once and clone it per driver, sharing the geometry, with a livery material per car.

## Build order (milestones)

1. **Car + liveries.** Load the car and deal with the baked number board and stripes. Projection shader, template generator, liveries.json, the preview page, runtime number plates.
   **Done when** a hand-painted test PNG shows correctly on all sides.
2. **First track + core sim.** Track data format and one track. Scripted racing lines, 10 AI cars, laps, joker, timeline output and a simple chase cam for playback.
3. **Physics and drama.** Rapier contact, spins, jumps, slides, failures, starts and effects. Build the `npm run drama` harness and tune to the targets.
4. **Broadcast.** AI director, camera set, replays, overlays, playback speeds.
5. **The series.** Event format (75-car events), 72 four-car teams in three regional championships and a World Championship, with fictional drivers and ratings, a season, management calls, spectator mode, save/load.
6. **Content and polish.** Tracks 2–4, weather, scenery, sound (engine drone, crowd, impacts), the credits screen.

After each milestone, commit and push. Post screenshots or a short clip of the race view where you can.

## Open questions (for Luke)

- Series name, team names and driver names (Claude Code can generate placeholders).
- Track names and themes (e.g. forest, quarry, coastal, stadium).
- Should drivers have personalities that come through in the broadcast (rivalries, hot-heads)? That would make a good v1.1.
