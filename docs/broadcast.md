# The broadcast

`race.html` simulates a race, then plays its timeline back as TV. The code is in `src/broadcast/`; `src/race/main.ts` wires it to the page.

| File | What it does |
|---|---|
| `session.ts` | Which race is on: one handed over by the Series lane, or a quick random race. Sends the result back. |
| `clock.ts` | Playback time, speed, pause, jumps, and whether the viewer skipped to the result. |
| `carField.ts` | The cars: liveries, poses from the timeline, dust, smoke and sparks. |
| `cameraRig.ts` | Where the camera is and what it looks at. |
| `director.ts` | Which car to show. A stub for now: it follows the leader. |
| `overlays.ts`, `eventText.ts` | Tower, lap, clock, banners, ticker and result card, and their wording. |

Everything on screen is a function of the clock's time `t`, so any part can jump to any moment.

## Opening a race

- `race.html?spec=pending` plays the race the Series lane saved with `sendRaceToBroadcast()`. The result card has a **Continue** button, which calls `finishRace()` and returns to the spec's `returnUrl`. The track picker and New race are hidden. If the page is reloaded, the same race starts again.
- `race.html?spec=demo` hands itself a sample race the same way, to try the hand-off without the Series pages.
- `race.html` on its own is a quick random race: `?track=track-01&seed=1&laps=5&cars=10`. A hand-off left unfinished in the same tab doesn't affect it.
- All of them take `?t=<seconds>&speed=1|2|4&cam=chase|heli&car=<index>&paused=1`.

`skipped` in the outcome is true when the viewer pressed **Skip to result**. Restarting and then watching to the end makes it false again. Results go back in entry order (`results[i].car === i`), as the contract says.
