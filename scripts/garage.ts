/**
 * Writes what the livery garage (zPanda20/livery-garage) shows of this game: `garage.json`, with the
 * cars, teams and liveries and where their files are, and a small picture of every livery in `garage/`.
 * The manager screens show the same pictures, and those in `garage/top/`, which are from above, for the grids.
 * `npm run build` runs it, so they are published with the game and always up to date. `npm run dev` puts
 * them in public/, and only draws them again when a livery, a car or a team has changed.
 *
 *   npx tsx scripts/garage.ts [folder] [--if-changed]     (default: dist)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import type { Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cars } from '../data/cars.json';
import { drivers, teams } from '../data/teams.json';
import list from '../liveries/liveries.json';
import { DOOR_PLATE, PANELS, PX_PER_M, ROOF_PLATE, TEMPLATE_HEIGHT, TEMPLATE_WIDTH } from '../src/livery/layout';
import type { LiveryEntry } from '../src/livery/liveries';
import { HEIGHT, pictureOf, TOP_HEIGHT, TOP_WIDTH, WIDTH } from './lib/garagePicture';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const folder = resolve(args.find((a) => !a.startsWith('--')) ?? join(root, 'dist'));

if (args.includes('--if-changed') && existsSync(join(folder, 'garage.json'))) {
  const made = statSync(join(folder, 'garage.json')).mtimeMs;
  const from = ['data', 'liveries', 'assets/cars', 'assets/badges', 'scripts/garage.ts', 'scripts/lib/garagePicture.ts'].flatMap((path) => {
    const at = join(root, path);
    return statSync(at).isDirectory() ? readdirSync(at).map((f) => join(at, f)) : [at];
  });
  if (from.every((f) => statSync(f).mtimeMs < made)) process.exit();
  console.log('Liveries or cars have changed: drawing their pictures again.');
}
const livery = { Paint: 1, Paint2: 2, Stripe: 2 } as const;
/** The attributes in our own models that say where a corner takes its paint from: see docs/car-model.md. */
const paintFrom = { position: '_livery', normal: '_liverynormal' };

type Vec3 = [number, number, number];
interface Spot {
  center: Vec3;
  normal: Vec3;
}
const models = new Map<string, Object3D>();
async function describe({ id, make, name }: { id: string; make: string; name: string }) {
  const file = `assets/cars/${id}.glb`;
  const glb = readFileSync(join(root, file));
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  models.set(id, scene);
  const { plates, badges } = scene.getObjectByName('Body')!.parent!.userData as { plates: { door: Spot; roof: Spot }; badges?: (Spot & { width: number; height: number })[] };
  const door = (name: 'left' | 'right') => {
    const side = ([x, y, z]: Vec3): Vec3 => [name === 'left' ? x : -x, y, z];
    return { name, center: side(plates.door.center), normal: side(plates.door.normal), up: [0, 1, 0], width: DOOR_PLATE.width };
  };
  // The file name as in src/car/carModels.ts.
  const badge = `assets/badges/${make.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, '-')}.png`;
  return {
    id,
    make,
    name,
    file,
    paintFrom,
    livery,
    plates: [door('left'), door('right'), { name: 'roof', ...plates.roof, up: [0, 0, 1], width: ROOF_PLATE.width }],
    lamps: { Headlight: { color: '#fff1d0', strength: 0.9 }, Taillight: { color: '#ff1c10', strength: 0.8 } },
    ...(badges && existsSync(join(root, badge)) && { badge: { image: badge, spots: badges } }),
  };
}

const side = PANELS.find((p) => p.id === 'left')!;
const garage = {
  format: 1,
  game: { id: 'rallyx', name: 'RallyX Manager' },
  /** The cars and paintings are read from the repository, as it was when this was published. */
  files: `https://raw.githubusercontent.com/zPanda20/RallyX-manager/${process.env.GITHUB_SHA ?? 'main'}/`,
  template: { length: side.widthM, width: PANELS.find((p) => p.id === 'front')!.widthM, height: side.heightM },
  // Rally Car 01, which no team drives, has its number built in instead of places for plates.
  cars: await Promise.all(cars.filter((c) => teams.some((t) => t.car === c.id)).map(describe)),
  teams: teams.map(({ id, name, colours, car }) => ({ id, name, colours, car })),
  liveries: (list.liveries as LiveryEntry[]).flatMap(({ id, image, team: teamId, seat, oneOff, paint, paint2, number }) => {
    const team = teams.find((t) => t.id === teamId);
    if (!team || !image) return [];
    return {
      id,
      team: team.id,
      seat,
      oneOff,
      image: `liveries/${image}`,
      picture: `garage/${id}.webp`,
      paint: paint ?? team.colours[0],
      paint2: paint2 ?? team.colours[1],
      number: { value: String(drivers.find((d) => d.team === team.id && d.seat === (seat ?? 1))?.number ?? ''), ...number },
    };
  }),
};

mkdirSync(join(folder, 'garage/top'), { recursive: true });
const template = { width: TEMPLATE_WIDTH, height: TEMPLATE_HEIGHT, pxPerM: PX_PER_M, panels: PANELS };
const canvas = createCanvas(TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
const ctx = canvas.getContext('2d');
const views = [
  { view: 'corner', path: 'garage', width: WIDTH, height: HEIGHT },
  { view: 'top', path: 'garage/top', width: TOP_WIDTH, height: TOP_HEIGHT },
] as const;
// Car by car, so that what each pixel shows is worked out once for each model.
for (const { id: carId } of garage.cars) {
  const wearing = garage.liveries.filter((l) => garage.teams.find((t) => t.id === l.team)!.car === carId);
  if (!wearing.length) continue;
  const pictures = views.map(({ view, path, width, height }) => {
    const small = createCanvas(width, height);
    return { path, small, ctx: small.getContext('2d'), draw: pictureOf(models.get(carId)!, { template, livery, paintFrom, view }) };
  });
  for (const { id, image, paint, paint2 } of wearing) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(await loadImage(join(root, image)), 0, 0, canvas.width, canvas.height);
    const painting = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (const p of pictures) {
      const data = p.ctx.createImageData(p.small.width, p.small.height);
      data.data.set(p.draw(painting, paint, paint2));
      p.ctx.putImageData(data, 0, 0);
      writeFileSync(join(folder, p.path, `${id}.webp`), await p.small.encode('webp', 85));
    }
  }
}
writeFileSync(join(folder, 'garage.json'), JSON.stringify(garage));
console.log(`garage.json: ${garage.cars.length} cars, ${garage.teams.length} teams, ${garage.liveries.length} liveries`);
