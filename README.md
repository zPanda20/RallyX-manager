# Rallycross Manager (working title)

A browser rallycross series sim: big fields, mixed surfaces, jumps, a mandatory joker lap, and an AI-directed TV broadcast. See [CLAUDE.md](CLAUDE.md) for the full spec.

## Running it

```sh
npm install
npm run dev          # http://localhost:5173 (livery preview at /livery-preview.html)
npm run build        # static build in dist/ for GitHub Pages
npm run template     # writes liveries/template/livery-template.png
npm run test-livery  # writes liveries/test-arrows.png (the orientation test livery)
```

## Liveries

Paint over `liveries/template/livery-template.png` (2048 × 1024) in any app, save it as `liveries/<liveryId>.png`, and add an entry to `liveries/liveries.json`. Drop the PNG on the livery preview page to check it before adding it. Details: [docs/liveries.md](docs/liveries.md).

## Credits

"Rally Car 01" by vinish.dev (https://vinish.dev/free-3d-models/low-poly-cars#rally-car-01), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The model file in `assets/cars/` is unchanged; the game hides the baked number board, applies liveries and adds steering pivots in code at load time.

See also [CREDITS.md](CREDITS.md).
