# Requests from the World lane

## Let the quick race use 15 cars   (status: open)
- **To:** Broadcast
- **File(s):** `src/race/main.ts` (line 38: `Math.min(12, Number(params.get('cars') ?? 10))`)
- **Need:** every track now has 15 grid boxes, so `race.html?cars=15` can work. Please cap at `track.def.grid.slots` instead of 12.
- **Workaround meanwhile:** none needed; 15-car races are tested with `npm run race -- 7 --cars 15 --track track-02` and `npm run drama -- --cars 15`.

## Say so when a car is forced into the joker   (status: open)
- **To:** Broadcast
- **File(s):** `src/broadcast/popups.ts` (`joker-in`)
- **Need:** `joker-in` events can now have a note: `forced` (the car was pushed into the joker and has to take it) or `again` (it had already done its joker). The pop-up could read "Forced into the joker" instead of "Joker".
- **Workaround meanwhile:** none needed; the pop-up says "Joker" as before.

## Night lighting hooks in the race view   (status: done in the track 10 PR)
- **To:** Broadcast
- **File(s):** `src/render/stage.ts`, `src/render/effects.ts`, `src/race/main.ts`
- **Need:** track 10 is raced at night (Luke asked for it), which can't be done without the race view's lights. The PR makes small edits there: the sky, fog and lights moved to `addLighting()` in `src/track/night.ts`, `Stage.particleLight` and `Effects.light` dim dust and smoke. Day tracks render exactly as before.
- **Workaround meanwhile:** none needed. Please keep the calls if you rework these files.

## Dust in the colour of the track's dirt   (status: done in PR 27)
- **To:** Broadcast
- **File(s):** `src/render/effects.ts` (`dust`)
- **Need:** dust is the same tan on every track. Angola's dirt is red, so red-brown dust would suit it. Could `Effects` take a dust colour from the track's theme? Tell World and we will add a `dust` colour to each theme.
- **Workaround meanwhile:** none needed; the dust stays tan.

## Water splashes at a ford   (status: open)
- **To:** Broadcast
- **File(s):** `src/render/effects.ts`, `src/broadcast/carField.ts`
- **Need:** Iceland (track 15) has a river to drive through (`fords` in the track file). A proper splash, thrown up and out to both sides, would suit it better than smoke.
- **Workaround meanwhile:** the sim sets the tyre smoke flag in a ford and on ice, so cars trail white puffs.
