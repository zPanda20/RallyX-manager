# The broadcast

`race.html` simulates a race, then plays its timeline back as TV. The code is in `src/broadcast/`; `src/race/main.ts` wires it to the page.

| File | What it does |
|---|---|
| `session.ts` | Which race is on: one handed over by the Series lane, or a quick random race. Sends the result back. |
| `clock.ts` | Playback time, speed, pause, jumps, and whether the viewer skipped to the result. |
| `carField.ts` | The cars: liveries, poses from the timeline, dust, smoke and sparks. |
| `cameraRig.ts` | The cameras: where each one is and what it looks at. |
| `cameraSpots.ts`, `sightlines.ts` | Fixed camera spots around a track, and what each can see. |
| `battles.ts` | Who is within half a second of whom, and which fight is the hottest. |
| `director.ts` | Which car to show. A stub for now: it follows the leader. |
| `overlays.ts`, `eventText.ts` | Tower, lap, clock, banners, ticker and result card, and their wording. |

Everything on screen is a function of the clock's time `t`, so any part can jump to any moment.

## Opening a race

- `race.html?spec=pending` plays the race the Series lane saved with `sendRaceToBroadcast()`. The result card has a **Continue** button, which calls `finishRace()` and returns to the spec's `returnUrl`. The track picker and New race are hidden. If the page is reloaded, the same race starts again.
- `race.html?spec=demo` hands itself a sample race the same way, to try the hand-off without the Series pages.
- `race.html` on its own is a quick random race: `?track=track-01&seed=1&laps=5&cars=10`. A hand-off left unfinished in the same tab doesn't affect it.
- All of them take `?t=<seconds>&speed=1|2|4&cam=<camera>&car=<index>&paused=1`.

`skipped` in the outcome is true when the viewer pressed **Skip to result**. Restarting and then watching to the end makes it false again. Results go back in entry order (`results[i].car === i`), as the contract says.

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
