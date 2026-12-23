// Builds the game's own car models. Run: npm run cars
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { audiQuattro } from './cars/audi-quattro';
import { bmwM3 } from './cars/bmw-m3';
import { citroenVisa } from './cars/citroen-visa';
import { cupraIbiza } from './cars/cupra-ibiza';
import { dacia1300 } from './cars/dacia-1300';
import { fordRs200 } from './cars/ford-rs200';
import { hyundaiPony } from './cars/hyundai-pony';
import { lanciaDelta } from './cars/lancia-delta';
import { mgMetro, wuling } from './cars/mg-wuling';
import { peugeot205 } from './cars/peugeot-205';
import { alpineA290, renault5 } from './cars/renault-alpine';
import { subaruImpreza } from './cars/subaru-impreza';
import { toyotaCelica } from './cars/toyota-celica';
import { writeGlb, type CarNode } from './lib/carBuilder';

const CARS: Record<string, () => CarNode> = {
  'lancia-delta': lanciaDelta,
  'renault-5': renault5,
  'alpine-a290': alpineA290,
  'audi-quattro': audiQuattro,
  'ford-rs200': fordRs200,
  'toyota-celica': toyotaCelica,
  'subaru-impreza': subaruImpreza,
  'mg-metro': mgMetro,
  wuling,
  'peugeot-205': peugeot205,
  'hyundai-pony': hyundaiPony,
  'citroen-visa': citroenVisa,
  'dacia-1300': dacia1300,
  'cupra-ibiza': cupraIbiza,
  'bmw-m3': bmwM3,
};

for (const [id, make] of Object.entries(CARS)) {
  const car = make();
  const glb = writeGlb(car, 'RallyX Manager, npm run cars');
  writeFileSync(resolve(import.meta.dirname, `../assets/cars/${id}.glb`), glb);
  const tris = (n: CarNode): number => (n.part?.count ?? 0) + (n.children ?? []).reduce((s, c) => s + tris(c), 0);
  console.log(`${id}: ${tris(car)} triangles, ${(glb.length / 1024).toFixed(0)} KB`);
}
