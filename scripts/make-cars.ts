// Builds the game's own car models. Run: npm run cars
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { lanciaDelta } from './cars/lancia-delta';
import { writeGlb, type CarNode } from './lib/carBuilder';

const CARS: Record<string, () => CarNode> = { 'lancia-delta': lanciaDelta };

for (const [id, make] of Object.entries(CARS)) {
  const car = make();
  const glb = writeGlb(car, 'RallyX Manager, npm run cars');
  writeFileSync(resolve(import.meta.dirname, `../assets/cars/${id}.glb`), glb);
  const tris = (n: CarNode): number => (n.part?.count ?? 0) + (n.children ?? []).reduce((s, c) => s + tris(c), 0);
  console.log(`${id}: ${tris(car)} triangles, ${(glb.length / 1024).toFixed(0)} KB`);
}
