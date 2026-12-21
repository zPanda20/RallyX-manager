# Rallycross Manager (working title)

A browser rallycross series sim: big fields, mixed surfaces, jumps, a mandatory joker lap, and an AI-directed TV broadcast. See [CLAUDE.md](CLAUDE.md) for the full spec.

## Running it

```sh
npm install
npm run dev          # http://localhost:5173: race view at /race.html, track at /track-preview.html, liveries at /livery-preview.html
npm run build        # static build in dist/ for GitHub Pages
npm run race -- 7    # simulate race seed 7 in the terminal (result, events, determinism check)
npm run drama -- 100 # simulate 100 races and report the entertainment numbers against config/drama.json
npm run template     # writes liveries/template/livery-template.png
npm run test-livery  # writes liveries/test-arrows.png (the orientation test livery)
```

## Tracks and racing

Tracks are data (`tracks/*.json`); see [docs/tracks.md](docs/tracks.md). The race sim runs first and records a timeline that the race view plays back; see [docs/race-sim.md](docs/race-sim.md).

## Liveries

Paint over `liveries/template/livery-template.png` (2048 × 1024) in any app, save it as `liveries/<liveryId>.png`, and add an entry to `liveries/liveries.json`. Drop the PNG on the livery preview page to check it before adding it. Details: [docs/liveries.md](docs/liveries.md).

## Credits

"Rally Car 01" by vinish.dev (https://vinish.dev/free-3d-models/low-poly-cars#rally-car-01), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The model file in `assets/cars/` is unchanged; the game hides the baked number board, applies liveries and adds steering pivots in code at load time.

See also [CREDITS.md](CREDITS.md).
