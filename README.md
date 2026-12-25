# Rallycross Manager (working title)

A browser rallycross series sim: big fields, mixed surfaces, jumps, a mandatory joker lap, and an AI-directed TV broadcast. See [CLAUDE.md](CLAUDE.md) for the full spec.

## Running it

```sh
npm install
npm run dev          # http://localhost:5173: race view at /race.html, track at /track-preview.html, liveries at /livery-preview.html
npm run build        # static build in dist/ for GitHub Pages
npm run race -- 7    # simulate race seed 7 in the terminal (result, events, determinism check); add --track track-02 for track 2
npm run drama        # simulate 1,000 races per track and report the entertainment numbers against config/drama.json
npm run sound        # write every sound in the game as WAV files in sounds/ (see docs/sound.md)
npm run template     # writes liveries/template/livery-template.png
npm run test-livery  # writes liveries/test-arrows.png (the orientation test livery)
```

## Tracks and racing

Tracks are data (`tracks/*.json`): Serra Alta (track 1), Vall d'Or (track 2), Hell-Lanke (track 3), Spa-Francorchamps (track 4), Cape Town (track 5), Istanbul Park (track 6), Trois-Rivières (track 7), Argentina (track 8), Hong Kong (track 9), Abu Dhabi (track 10), Switzerland (track 11), Angola (track 12), Australia (track 13), India (track 14), Iceland (track 15), Mexico (track 16), the USA (track 17), Brazil (track 18), Silverstone (track 19), Lohéac (track 20), Jakarta (track 21), Japan (track 22), Puerto Rico (track 23) and Colombia (track 24). Pick one with the track picker or `?track=track-02`. See [docs/tracks.md](docs/tracks.md). The race sim runs first and records a timeline that the race view plays back; see [docs/race-sim.md](docs/race-sim.md). How the sound works is in [docs/sound.md](docs/sound.md).

## Liveries

Paint over `liveries/template/livery-template.png` (2048 × 1024) in any app, save it as `liveries/<liveryId>.png`, and add an entry to `liveries/liveries.json`. Drop the PNG on the livery preview page to check it before adding it. Details: [docs/liveries.md](docs/liveries.md).

## Credits

"Rally Car 01" by vinish.dev (https://vinish.dev/free-3d-models/low-poly-cars#rally-car-01), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The model file in `assets/cars/` is unchanged; the game hides the baked number board, applies liveries and adds steering pivots in code at load time.

See also [CREDITS.md](CREDITS.md).
