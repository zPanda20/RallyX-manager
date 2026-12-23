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

/** The car a team runs. */
export function carOf(team: TeamDef | undefined): CarDef {
  return CARS.find((c) => c.id === team?.car) ?? DEFAULT;
}

export const carLabel = (c: CarDef) => `${c.make} ${c.name}`.trim();
