# Liveries

A livery is a 2048 × 1024 PNG painted on the template; the game projects it onto the car, so the model needs no UVs.

## Painting one

1. Open `liveries/template/livery-template.png` for Rally Car 01, or the car's own `liveries/template/<car id>.png`. `npm run template` builds one for every car; only the first is kept in the repository.
2. Paint over it on a new layer. Each of the five panels is an outside view of the car, drawn the way you'd see it standing on that side:
   - **LEFT SIDE** is the driver's left (front of the car on the left of the panel).
   - **RIGHT SIDE** is the driver's right (front on the right).
   - **TOP** looks straight down, front to the right, driver's left at the top.
   - **FRONT** is facing the car; **REAR** is standing behind it.
   Text painted the right way round on a panel reads the right way round on the car.
3. Every panel uses the same scale, 230 px per metre, so a stripe that runs from a side panel over the bonnet stays the same width.
4. Shading in the template tells you where each panel ends up:
   - white: painted from this panel
   - light grey: angled faces that blend this panel with its neighbour
   - mid grey: faces painted from another panel
   - blue-grey glass and dark trim, lights and wheels are never painted
5. The red dashed boxes are where the runtime number plates go (both doors and the roof). Anything painted there is covered.
6. Transparent pixels show the livery's `paint` / `paint2` colours.
7. Save it as `liveries/<liveryId>.png` (keep 2048 × 1024) and add an entry to `liveries/liveries.json`.

Any livery fits any car. Our own cars fetch their paint from slightly different heights so that logos land well, and their templates are drawn to match: what you paint on a line lands on that line. The rear pillar is drawn a little behind its window for the same reason.

Drop the PNG on the livery preview page (`npm run dev`, then `/livery-preview.html`) to check it on a turntable before adding it.

## liveries.json

```json
{
  "liveries": [
    {
      "id": "red-arrows",
      "image": "red-arrows.png",
      "team": "team-id",
      "paint": "#c8102e",
      "paint2": "#ffffff",
      "number": { "plate": "white", "color": "#111214" }
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `id` | Unique name. |
| `image` | PNG in `liveries/`. Optional: without it the game draws the two-colour fallback. |
| `team` | The team whose cars wear it. |
| `seat` | Only this one of the team's cars, 1 to 4. It wins over the team's standard livery, which has no seat. A livery is never tied to a driver. |
| `paint`, `paint2` | Fallback colours: shown through transparent pixels, and the two colours of the generated design. |
| `number.plate` | `white`, `black`, `yellow`, `none` (number straight on the paint, with a dark outline), or a hex colour such as `#F7F5F0`. |
| `number.color` | Number colour. Defaults to black on white/yellow plates, white otherwise. |

The race number itself isn't in the livery. It's drawn at runtime, so one livery can carry any number.

**Fallback:** a car with no matching entry gets a generated design from the team colours: the first colour as the base, the second as a side swoosh and twin stripes over the model's own stripe faces. The grid is never blank.

## How the projection works

`src/livery/liveryMaterial.ts` patches `MeshStandardMaterial` with `onBeforeCompile`. For each fragment it uses the object-space position and normal:

- weight per panel = `max(0, dot(normal, panelDirection))^6`, then normalised, so a flat face mostly picks one panel and 45° faces blend two;
- the position is projected onto that panel's image axes (from `src/livery/layout.ts`) and the template is sampled there;
- faces that point down get no panel and keep the base colour.

It applies to `Paint`, `Paint2` and `Stripe` only. All cars share one compiled shader; each car has its own materials and livery texture.

The layout lives in one file, `src/livery/layout.ts`. The shader, the template generator, the test livery and the fallback design all read it, so they can't drift apart.

## Checking orientation

`npm run test-livery` writes `liveries/test-arrows.png`: a different colour per panel (left red, right blue, top green, front yellow, rear purple), the panel's name, arrows pointing to the front, and L/R marks. Screenshots from every side are in `docs/screenshots/`. In the dev preview, `await preview.captureAll('<name>')` in the console saves fresh ones.

## The livery garage

The [livery garage](https://zpanda20.github.io/livery-garage/garage.html) shows every car and livery of Luke's games. `npm run build` ends with `scripts/garage.ts`, which writes `garage.json` (the cars, teams and liveries, and where their files are) and two small pictures of every livery, from the corner and from above, into `dist/`. The season's screens use both. They are published with the game, so a new livery shows up in the garage by itself. Nothing needs to be run or committed. A livery without a team isn't listed.
