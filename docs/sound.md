# Sound

Every sound is made in code while the race plays. There are no recordings, so nothing to license and nothing to download. The code is in `src/audio/`.

| File | What it does |
|---|---|
| `driveTrace.ts` | Works out gears, revs and throttle for every car from the timeline, once per race. |
| `ground.ts` | What is under a car: asphalt, gravel, sand, dirt, ice or water. |
| `raceSound.ts` | Each frame, turns the race as seen from the camera into numbers for the mixer: loudness, left/right, distance, pitch. Plays event sounds. |
| `player.ts` | Starts the audio in the browser, and keeps volume and mute (saved in localStorage). |
| `synth/` | The sounds themselves. Plain maths with no browser code: it runs on the browser's audio thread (`processor.ts`) and in Node (`npm run sound`). |

The race page calls `sound.setRace()` for a new race and `sound.update()` for every frame it shows, live or replay. When the calls stop (paused, results up), the mixer fades out by itself.

## What you hear

- **Engines** (`engineVoice.ts`): each cylinder sends a pulse down a ringing exhaust. On top: turbo whistle, flutter when the driver lifts, gear whine, bangs on upshifts and off the throttle, launch control on the grid. Three kinds: straight four, straight five and flat four. Every car of a team has the same kind. This is sound only; the cars drive the same.
- **Tyres** (`tyreVoice.ts`): gravel is many separate stones, some hitting the floor of the car. Sand is a smooth hiss. Dirt is a low rumble with thumping clods. Asphalt hums, and squeals in a slide. Ice is a thin scrape, and fords splash.
- **Impacts** (`impacts.ts`): a thump, a crunch, bending metal, plastic and snapping carbon fibre, then bits landing. The harder the contact, the more of each. Engines dip for a moment under a big one. Landings, wall scrapes and flat tyres have their own sounds.
- **Crowd** (`crowd.ts`): a murmur that depends on how close the camera is to the stands, and cheers for the start, passes, crashes and the finish. Kept well below the engines.
- **The camera is the microphone:** cars pass from side to side, their pitch drops as they go by, and distance muffles them. The car in the picture is the loudest. Slow motion sounds deeper.

There are no weather sounds yet: they come with the weather.

## Which ground a track has

`THEME_LOOSE` in `ground.ts` says what each theme's loose surface is made of. A track can choose for itself with `loose` on its theme tag:

```json
{ "type": "theme", "name": "luanda", "loose": "sand" }
```

It takes `gravel`, `sand` or `dirt`. Angola also turns to sand on the beach.

## Tuning

- `MIX` in `synth/mixer.ts`: how loud engines, tyres and impacts are against each other, the echo, and how far a crash pushes the engines down.
- `talk` and `shout` in `synth/crowd.ts`: how loud the crowd is.
- `OTHERS`, `FALLOFF` and `DOPPLER` in `raceSound.ts`: how much the car in the picture stands out, and how passing cars sound.
- `npm run sound -- <folder>` writes every sound as a WAV file and prints how loud and bright each is, and what the mixer costs. Fifteen cars take about 15% of one core on the build machine, on the audio thread, so drawing isn't held up.

Browsers only allow sound after a click on the site. Coming from the season pages that has usually happened. Otherwise the race shows "Click anywhere for sound".
