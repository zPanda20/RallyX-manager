# The car model and what we change at load time

`assets/cars/rally-car-01.glb` ("Rally Car 01" by vinish.dev, CC BY 4.0) is kept byte-for-byte unchanged. Everything below happens in code when the car loads (`src/car/bakedDetails.ts`, `src/car/carModel.ts`). Run `npx tsx scripts/inspect-car.ts` to print what the loader finds.

## Orientation

Metres, +Y up, front is +Z. `Wheel_FL` and `Wheel_RL` are at X = +0.79, so **the car's own left (driver's left) is +X** and its right is −X. That's just the right-handed axes: facing +Z with +Y up, +X is on your left.

> CLAUDE.md says "left side panel for faces pointing −X, right for +X". On this model that would put the panel labelled LEFT on the car's right-hand side. The code follows the model's own wheel names: the **left** panel covers faces pointing **+X** and the **right** panel covers −X. If you want the spec's literal mapping, swap the `normal`/`uAxis` entries of `left` and `right` in `src/livery/layout.ts`; nothing else depends on it.

## Baked details found

The body mesh is split by material. Grouping each material's triangles into islands (triangles that share vertex positions) shows:

| What | Material | Islands | Where (car space) | What we do |
|---|---|---|---|---|
| "0" and "7" digits, both doors | `Trim` | 4 (6 or 12 triangles each, 36 in total) | \|x\| ≈ 0.853–0.874, y 0.385–0.624, z −0.51 to −0.21 | **Hidden.** Their triangles are removed from the `Trim` index buffer. |
| White door number board, both doors | `Stripe` | 2 (2 triangles each) | \|x\| ≈ 0.835–0.877, y 0.31–0.70, z −0.66 to −0.06, tilted about 5° (normal ±0.996, −0.089, 0.011) | **Kept and re-coloured.** The board is the door skin itself: there is no `Paint` behind it, so hiding it would leave a hole. It takes the projected livery like any `Stripe` face. The loader measures its centre and normal, and the runtime door number plate is placed on it. |
| Twin white stripes over bonnet, roof and boot | `Stripe` | 4 | x ±0.075–0.25, full length | **Re-coloured** by the livery projection. The fallback livery paints them in the team's second colour. |
| Small white rear rectangle (rear plate) | `Stripe` | 1 | y 0.56–0.68, z ≈ −2.05 | Re-coloured by the rear panel of the livery. |

The digits are found by island bounds, not by triangle index, so the code doesn't depend on the order of faces in the file. It logs a warning if it doesn't find exactly 4 digit islands and 2 boards.

## Other load-time changes

- **Steering pivots:** `cloneCar()` wraps `Wheel_FL` and `Wheel_FR` in `Steer_FL` / `Steer_FR` groups at the wheel positions. Rotate a pivot on Y to steer; rotate a wheel on its local X to roll (the right wheels are already turned 180° about Y, so the same spin direction rolls forward on both sides).
- **Livery materials:** each car gets its own copies of `Paint`, `Paint2` and `Stripe` with the projection shader. `Glass`, `Trim`, `Tyre`, `Rim`, `Headlight` and `Taillight` are shared and unchanged.
- **Sharing:** the car is loaded once. Every car is a clone that shares all geometry.

## Our own car models

`npm run cars` builds the models in `scripts/cars/` into `assets/cars/<id>.glb`: Lancia Delta, Renault 5, Alpine A290, Audi Sport quattro, Ford RS200, Toyota Celica, Subaru Impreza, MG Metro, Wuling, Peugeot 205, Hyundai Pony, Citroën Visa, Dacia 1300, Cupra Ibiza, BMW M3, Volkswagen Golf, Honda Civic, three sisters on a Volvo 480 (Lynk & Co, Volvo, Polestar), the Nissan Z on a Datsun 240Z, the Mitsubishi Lancer Evolution, the Mazda 3, the Mercedes 190 E Evo II, the Alfa Romeo Giulietta and the BYD Flyer, about 4,100 to 7,100 triangles each. Change the numbers in a car's file and run it again; never edit the .glb.

- `data/cars.json` lists the cars with their make, name and engine sound. `car` in `data/teams.json` says which one a team runs. All cars drive the same.
- `scripts/lib/carBody.ts` holds what they share (sides, arches, cabin, wings, wheels, flat noses and tails with holes for lights and grilles). `scripts/lib/carBuilder.ts` makes the triangles and writes the file.
- Every model keeps rally-car-01's size, wheel positions, node names and material names.
- **Shape:** a body is built straight and then bent (`Shape` in each car file): how far the nose and tail sweep back towards the corners, ledges on the tail, a raised bonnet. `_LIVERYNORMAL` keeps the direction a face had before bending, so a ledge doesn't pick up paint from the top panel.
- **Badges:** `assets/badges/<make>.png` goes on the nose and tail, at the places in the root node's extras (`badges` in `Shape`). It belongs to the car, not the livery, so it stays right when a team changes car.
- **Number plates:** the root node's extras say where they sit on the doors and the roof.
- **Liveries** are drawn for rally-car-01's shape. Each painted corner carries a `_LIVERY` position: the place in the livery it takes its paint from. That lines up sill, windows and roof on cars of other heights (the `heights` list in each car file), slides the logo behind the side windows onto the new pillar (`pillarShift`), and moves the tail logo clear of a light bar (`lift`).
- **Lights that wrap into the bonnet** (`onNose`: the Nissan, Mazda, Mercedes and BYD; `onBentNose`: the Alfa Romeo, whose lights reach in over the folds of the bonnet) are laid over the nose like a sticker, up the front and back along the bonnet, instead of being sunk into the flat front.
- See any livery on any car in `livery-preview.html`, with the Car menu or `?livery=<id>&car=<id>`.
