/** The car models teams can run (data/cars.json). They all drive the same; only looks and sound differ. */
import carsJson from '../../data/cars.json';
import type { TeamDef } from './types';

export interface CarDef {
  /** The file name in assets/cars. */
  id: string;
  make: string;
  name: string;
  /** Its sound: a name from ENGINES in src/audio/synth/engineVoice.ts. */
  engine: string;
}

export const CARS: CarDef[] = carsJson.cars;
const DEFAULT = CARS.find((c) => c.id === 'rally-car-01')!;

/** The car a team runs. `car` is another one than in data/teams.json, for a team that has changed manufacturer (`Entry.car`). */
export function carOf(team: TeamDef | undefined, car = team?.car): CarDef {
  return CARS.find((c) => c.id === car) ?? DEFAULT;
}

export const carLabel = (c: CarDef) => `${c.make} ${c.name}`.trim();
