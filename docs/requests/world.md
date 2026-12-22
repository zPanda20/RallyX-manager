# Requests from the World lane

## Let the quick race use 15 cars   (status: open)
- **To:** Broadcast
- **File(s):** `src/race/main.ts` (line 38: `Math.min(12, Number(params.get('cars') ?? 10))`)
- **Need:** every track now has 15 grid boxes, so `race.html?cars=15` can work. Please cap at `track.def.grid.slots` instead of 12.
- **Workaround meanwhile:** none needed; 15-car races are tested with `npm run race -- 7 --cars 15 --track track-02` and `npm run drama -- --cars 15`.
