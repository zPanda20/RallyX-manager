# The broadcast

`race.html` simulates a race, then plays its timeline back as TV. The code is in `src/broadcast/`; `src/race/main.ts` wires it to the page.

| File | What it does |
|---|---|
| `session.ts` | Which race is on: one handed over by the Series lane, or a quick random race. Sends the result back. |
| `clock.ts` | Playback time, speed, pause, jumps, and whether the viewer skipped to the result. |
| `carField.ts`, `wetSpots.ts` | The cars: liveries, poses from the timeline, dust, smoke, sparks and splashes, and where the road is water or ice. |
| `cameraRig.ts` | The cameras: where each one is and what it looks at. |
| `cameraSpots.ts`, `sightlines.ts` | Fixed camera spots around a track, and what each can see. |
| `battles.ts` | Who is within half a second of whom, and which fight is the hottest. |
| `director.ts` | The AI director: which shot is on air. |
| `moments.ts`, `shotPlan.ts` | What is worth showing, and the running order made from it. |
| `replays.ts` | Which incidents get a replay, the top moments reel, and playing them. |
| `tuning.ts` | Every number that shapes the director and the replays. |
| `adaptive.ts` | Lowers the resolution when frames take too long. |
| `directorDebug.ts` | The `?director=debug` panel. |
| `overlays.ts` | Puts the graphics together: `tower.ts`, `popups.ts`, `nameCard.ts`, `trackMap.ts`, `resultsCard.ts`, and `teamMark.ts` for the team logos. |
| `broadcast.css` | How all of it looks. |

Everything on screen is a function of the clock's time `t`, so any part can jump to any moment.

## Opening a race

- `race.html?spec=pending` plays the race the Series lane saved with `sendRaceToBroadcast()`. The result card has a **Continue** button, which calls `finishRace()` and returns to the spec's `returnUrl`. The track picker and New race are hidden. If the page is reloaded, the same race starts again.
- `race.html?spec=demo` hands itself a sample race the same way, to try the hand-off without the Series pages.
- `race.html` on its own is a quick random race: `?track=track-01&seed=1&laps=5&cars=10`. A hand-off left unfinished in the same tab doesn't affect it.
- A quick race also takes `&weather=dry|damp|wet`, and has a weather menu beside the track menu.
- All of them take `?t=<seconds>&speed=1|2|4&cam=tv|<camera>&car=<index>&paused=1`, and `&director=debug`.

`skipped` in the outcome is true when the viewer pressed **Skip to result**. Restarting and then watching to the end makes it false again. Results go back in entry order (`results[i].car === i`), as the contract says.

## The director

The **TV** button (the default) lets the director choose the cameras. The race is simulated before it plays, so the director plans the whole race at the start (about 50 ms) and playback only looks up the current shot. Skipping, restarting and changing speed can't confuse it.

1. **Moments** (`moments.ts`). Each event gets a score: a base for its kind, times how severe it was (closing speed, airtime), times a bonus for places near the front, times a small bonus for the player's own drivers (`spec.focusDriverIds`). Pairs of cars that stay within 0.5 s for 2 s or more become battles. Event types it doesn't know are skipped.
2. **Running order** (`shotPlan.ts`). The best moment is placed first, with a lead-in so the viewer sees it coming, then the next best that still fits. Scores drop for the same kind of moment or the same car shown nearby in time.
3. **Gaps** go to the best battle, or a calm shot of a car near the front or one not seen for a while.
4. **Cameras** are picked in order. Each kind of moment has its favourites. A fixed camera only counts if it sees the car at the key moment and for most of the shot, and a camera used recently is marked down.

Cuts are at least 2 s apart for the viewer at every speed: at 4x the shots cover more of the race. Click a car in the tower and the director stays with that car. Click it again to go back to the whole race.

`?director=debug` lists the shot on air, the next four, and the moments coming up with their scores. A star marks the ones that get a shot.

### Tuning the director

Everything is in `tuning.ts`:

- `MOMENTS`: for each kind, its base `score`, the seconds shown before (`lead`) and after (`tail`), and how well each camera suits it (`cams`, 0 to 1).
- `DIRECTOR`: shot lengths, the bonuses for the front of the race and for the player's drivers, and the penalties for repeating a car, a kind of moment, a camera or a spot.

To see more of something, raise its `score`. If the picture feels restless, raise `calmShot` and `worthCutting`.

## Cameras

| `cam` | What it does |
|---|---|
| `chase` | Behind the car. |
| `rear` | Ahead of the car and a little to the side, looking back at whoever is behind. |
| `roof` | On the car's roof, looking forward. |
| `heli` | High and to the side. Follows the hottest battle, or the lead pack when nobody is fighting, and widens to fit every car nearby. If you click a car, it follows that one. |
| `trackside` | The fixed camera with the best view of the car. Cuts to another when that one is clearly better. |
| `jump`, `joker`, `start` | Only the fixed cameras of that kind. While they can't see the chosen car, they show the nearest one they can. |

Chase, rear, roof and helicopter glide with their car. Fixed cameras stand still, pan and zoom, and always change with a hard cut.

### Fixed spots

`buildCameraSpots()` places them when the track loads (about 0.1 s):

- **Corners:** near the apex, on the outside if the view is good.
- **Jumps:** low on the verge past the landing, looking back at the crest.
- **Joker:** one at the split, one at the merge.
- **Start:** ahead of the front row, looking back at the grid.
- **Gaps:** extra spots for any stretch no other camera can see.

Each comes from a short list of candidate places. The one that sees most of its stretch of road wins. `sightlines.ts` works that out from a height map of the ground, walls, stands and buildings, so a camera isn't left staring at a wall.

### Placing cameras by hand

A track can list its own in `cameras` in `tracks/<id>.json`. A kind that appears there replaces the generated spots of that kind; the other kinds are still generated.

```json
{ "kind": "jump", "path": "main", "s": 944, "lateral": -9.7, "height": 0.9, "aim": 918 }
```

- `kind`: `corner`, `jump`, `joker` or `start`
- `path`, `s`, `lateral`: the place, in metres along the path and to the right of its centreline
- `height`: metres above the ground there
- `aim`: optional, the `s` it points at while no car is in view

### Tuning

- `SPOT_HOLD` and `LOST_HOLD` (`cameraRig.ts`): how long a fixed camera keeps its shot, and how long once it has lost the car.
- `HELI_HOLD` (`cameraRig.ts`): how long the helicopter stays with one battle.
- `BATTLE_GAP` (`battles.ts`): what counts as a battle, in seconds.
- `spotScore()` (`cameraSpots.ts`): what makes a good view. Cars coming at the camera, about 30 m away, that stay in sight for the next 2.4 s score best.
- `REACH` (`cameraSpots.ts`): the furthest a fixed camera follows a car.

## Graphics

- **Header:** event, race, lap, clock and weather. The lap box turns red on the final lap.
- **Timing tower:** position, team logo, number, code, places won or lost since the grid, joker and gap. The row in white is the car in the picture. A red edge marks the player's drivers. Click "Gap" to switch to the interval to the car ahead. Click a row to stay with that car.
- **Joker box:** empty until the joker is used, blinking while the car is on it, solid yellow afterwards.
- **Pop-ups:** one at a time. When several events overlap, the more important one wins (`rank` in `popups.ts`).
- **Driver card:** appears for 4.5 s when the picture cuts to another car.
- **Track map:** dots in team colours, a ring round the car in the picture, the joker in yellow.
- **Results:** fastest lap in purple, places against the grid, penalties under the time.
- **Controls** fade out after 3 s without mouse or keyboard.

**Team logos** come from `liveries/logos/<teamId>-on-dark.svg` and `-on-light.svg`, and show in the tower, pop-ups, driver card, replay caption and results. White rows use the light version. A team without a logo file gets a block of its colours instead (`teamMark.ts`).

Colours mean something everywhere: team colours for the dots on the track map, yellow for the joker, green for gained, red for trouble. They are variables at the top of `broadcast.css`.

## Replays

- **Instant replays** follow big incidents: spins, hard contacts, retirements and heavy landings. They start when the live shot ends, in slow motion, from a different camera. The race waits while one plays, so nothing is missed. They only happen with the TV director on, at 1x or 2x, and when no single car is picked.
- **Replay** (or the R key) shows the last incident again at any time. That also covers overtakes, lead changes and softer contacts.
- **Top moments** play after the race: up to four incidents and the win. "Skip to results" ends the reel. The results screen has a button to watch it again. Pressing "Skip to result" during the race goes straight to the results, without the reel.
- Contact, spin and puncture in one go count as one incident.

`REPLAY` in `tuning.ts` holds the scores a moment needs, how far apart instant replays are, clip lengths and slow-motion speeds.

## Playback controls

Restart, pause (space), 1x/2x/4x, Replay (R), Skip to result, the volume and mute (M), the camera menu, and full screen (F). The sound itself is in [sound.md](sound.md). Escape leaves a replay. The number keys pick a car, like a click in the tower.

Full screen (`fullscreen.ts`) shows the whole page, graphics included, and turns a phone on its side where the browser allows it. The browser ends it when the page changes, so it lasts for one race. iPhones can't do it, so the button is hidden there.

## Dust

Dust is tan unless the track says otherwise. A track sets its own colour with `dust` on the theme tag in its `scenery`:

```json
{ "type": "theme", "name": "luanda", "dust": "#c77a45" }
```

- Pick a paler, less saturated shade than the theme's `dirt`. Dust is see-through and not lit by the sun, so the same colour as the road looks too dark.
- It is the colour as seen on screen by day. Night tracks dim it by themselves.
- Two themes with dirt that is clearly not tan have a colour of their own in `src/render/dust.ts`: `nordic` (grey) and `pampa` (brown). A `dust` in the track file wins over it.

## Water and ice

- **Fords:** where a track's `fords` say the road is under water, each axle throws sheets of drops and mist up and out to both sides, harder the faster the car goes. The front wheels throw the most.
- **Ice:** a car sliding on an `ice` surface kicks up low, thin ice dust instead of tyre smoke.
- `wetSpots.ts` finds these places from the track file, so a new track gets both without extra work. The sim flags them as tyre smoke, and `carField.ts` draws the right thing instead.
- Both use the same particle pool as the dust, so they add no draw calls.

## Weather

The page builds the scene for the race's weather when it loads. Dry races look exactly as they did before. Colours, sky and road are in `src/track/weatherLook.ts` (`LOOKS` holds every number), the rain in `src/render/rain.ts` and the spray in `carField.ts`.

- **Wet:** low cloud, rain, haze that hides the mountains, a dark shining road with puddles and rain rings, and the cars' lamps lit. Cars trail a cloud of spray on asphalt and throw mud on the dirt instead of dust and tyre smoke.
- **Damp:** grey sky and no rain. The middle of the road has dried and the edges are still wet, with a few puddles. A little spray, and hardly any dust.
- **At night** (track 10) the floodlights stay as they are and the cloud glows faintly from the city.
- Rain runs on race time: it stops when the race is paused and slows down in a slow-motion replay. At 2x and 4x it falls at normal speed.
- The driver card and the results show each car's tyres when it isn't dry.
- **Cost:** one draw call for the rain and one for the sky, plus a few lines in the road's shader, which mirrors the sky's colour rather than the scene.

## Performance

Up to 15 cars. The page's own work (poses, particles, director, graphics) takes about 2 ms a frame on the build machine, which leaves most of the 16.7 ms a frame has at 60 fps for drawing. If frames average over 20 ms for a second or two, `adaptive.ts` lowers the picture's resolution a step. The graphics stay sharp.
