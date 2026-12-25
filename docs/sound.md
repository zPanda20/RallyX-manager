# Sound

The soundtracks are in [music.md](music.md).

Every sound is made in code while the race plays. There are no recordings, so nothing to license and nothing to download. The code is in `src/audio/`.

| File | What it does |
|---|---|
| `driveTrace.ts` | Works out gears, revs and throttle for every car from the timeline, once per race. |
| `ground.ts` | What is under a car: asphalt, gravel, sand, dirt, ice or water. |
| `raceSound.ts` | Each frame, turns the race as seen from the camera into numbers for the mixer: loudness, left/right, distance, pitch. Plays event sounds. |
| `player.ts` | Starts the audio in the browser, and applies volume and mute. |
| `volumes.ts` | The volume sliders, saved in localStorage and shared with the menus. |
| `synth/` | The sounds themselves. Plain maths with no browser code: it runs on the browser's audio thread (`processor.ts`) and in Node (`npm run sound`). |

The race page calls `sound.setRace()` for a new race and `sound.update()` for every frame it shows, live or replay. When the calls stop (paused, results up), the mixer fades out by itself.

## What you hear

- **Engines** (`engineVoice.ts`): each cylinder sends a pulse down a ringing exhaust. On top, for cars with a turbo: a whistle, and a "pew pew pew" when the driver lifts (`flutter.ts`: short double barks of air, matched to a flutter measured in a recording Luke picked, which is not in the repository, with a "stoow" push of air on top. Each turbo has its own mix of the two: `TURBOS`). For all: a little gear whine, bangs on upshifts and off the throttle, launch control on the grid. Each make of car has its own (`engine` in `data/cars.json`, the engines themselves in `ENGINES`):

  | Car | Engine |
  |---|---|
  | Hyundai | Electric motor: one long sweep, no gears (`motorVoice.ts`) |
  | Audi | Straight five, uneven warble |
  | Subaru | Flat four, off-beat burble |
  | Lancia | Supercharged four: a whine that follows the revs, no turbo sounds |
  | Ford | Big turbo four: deep, slow to spool |
  | Toyota | High-revving four with no turbo and loud open throttles |
  | Renault, Alpine | Small raspy turbo four that pops off the throttle |
  | BMW | Big straight six with no turbo: strong and deep, and it climbs to a howl |
  | Lynk & Co | Turbo three: an off-beat thrum and a growl |
  | Volvo | Big, lazy turbo four: low and smooth, with the longest whoosh of all on a lift |
  | Polestar | Electric as well, but lower, rounder and calmer than the Hyundai |
  | Nissan | Straight six with two turbos: the BMW's note with a growl an octave under it, whistles, and a full whoosh on a lift |
  | Volkswagen | Two turbo fours, one at each end, drifting in and out of step; the back one answers each lift a moment later |
  | Honda | Small four with no turbo that revs highest of all, with a second set of cams that kicks in near the top |
  | Cupra | Hard turbo four that revs very high, with a fast crackle off the throttle |
  | Dacia | Simple four with no turbo and a long pipe: low and lumpy |
  | Citroën | Turbo four with a rough pair of cylinders: a low, coarse snarl and a loud gulp of air |
  | Peugeot | Turbo four that bangs away off the throttle |
  | Mitsubishi | Hard, eager turbo four with rally anti-lag: volleys of separate, gunshot-like bangs off the throttle |
  | Mazda | Rotary: limps at idle, buzzes and screams higher than any other, dry pops on a lift |
  | Mercedes | Big, heavy V8 with no turbo: a deep, uneven burble that turns into a bellow, with fat bangs on a lift. It turns faster and barks harder than the MG's |
  | Alfa Romeo | V6 with no turbo: smooth low down, then a clear, rising song with loud intakes |
  | BYD | Hybrid: the electric motor pulls away alone in one smooth sweep, then a tiny three-cylinder engine wakes up and buzzes to the top |
  | MG, Wuling | The big V8, no turbo |

  The sound is kept deep on purpose: little above 2 kHz. This is sound only; the cars drive the same.
- **The big V8** (`recorded.ts`): a real recording, cut into engine cycles of equal length (`assets/sounds/deep-engine.wav`: 26 at idle, 25 at higher revs) and played at the speed of the crank. The made V8 adds rasp and bangs on top and fills any hole, on lifts above all (`EngineVoice.tape`). It turns slower than the others (`crankRevs`) and has no turbo. Until the file has loaded, the made V8 plays alone.
- **Tyres** (`tyreVoice.ts`): gravel is pebbles crunching under the tyre. Sand is a smooth hiss. Dirt is a deep, soft roll with dull thuds. Asphalt is a quiet tread rumble, with a raspy skid in a slide. A pack of cars is not much louder than one (`MIX.tyreCars`). Ice is a thin scrape, and fords splash.
- **Impacts** (`impacts.ts`): a thump, a crunch, bending metal, plastic and snapping carbon fibre, then bits landing. The harder the contact, the more of each. Engines dip for a moment under a big one. Landings, wall scrapes and flat tyres have their own sounds.
- **Crowd** (`crowd.ts`): people talking, louder when the camera is near the stands, and a roar with applause for the start, passes, crashes and the finish. Kept well below the engines.
- **The camera is the microphone:** cars pass from side to side, their pitch drops as they go by, and distance muffles them. The car in the picture is the loudest. Slow motion sounds deeper.

- **Weather:** in the wet, soft steady rain (`rain.ts`) that stops with the race and slows down in slow motion. Wet tarmac hisses with spray and has no skid, and all loose ground turns to mud. Damp tarmac is in between, with no rain.

## Which ground a track has

`THEME_LOOSE` in `ground.ts` says what each theme's loose surface is made of. A track can choose for itself with `loose` on its theme tag:

```json
{ "type": "theme", "name": "luanda", "loose": "sand" }
```

It takes `gravel`, `sand` or `dirt`. Angola also turns to sand on the beach.

## Volumes

The sound button in the race controls opens three sliders: engines, effects (tyres, crashes, crowd and rain) and music, with mute (M) and reset. They are saved in localStorage. The standard mix is engines and effects at 100% and music at 50% (`STANDARD` in `player.ts`). The mixer keeps engines and effects apart (`Bus`), so moving one slider doesn't change how loud the other is.

## Tuning

- `MIX` in `synth/mixer.ts`: how loud engines, tyres and impacts are against each other, the echo, and how far a crash pushes the engines down.
- `MIX.rain`: how loud the rain is.
- `talk` and `shout` in `synth/crowd.ts`: how loud the crowd is.
- `OTHERS`, `FALLOFF` and `DOPPLER` in `raceSound.ts`: how much the car in the picture stands out, and how passing cars sound.
- `npm run sound -- <folder>` writes every sound as a WAV file and prints how loud and bright each is, and what the mixer costs. Fifteen cars take about 20% of one core on the build machine, on the audio thread, so drawing isn't held up.

Browsers only allow sound after a click on the site. Coming from the season pages that has usually happened. Otherwise the race shows "Click anywhere for sound".
