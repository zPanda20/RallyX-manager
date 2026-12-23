import { loadCarTemplate, type CarTemplate } from './carModel';

const files = import.meta.glob('../../assets/cars/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const loaded = new Map<string, Promise<CarTemplate>>();

/** Fetch a model the first time it is asked for; every car of that model shares it. */
export function loadCar(id: string): Promise<CarTemplate> {
  let car = loaded.get(id);
  if (!car) {
    const url = files[`../../assets/cars/${id}.glb`];
    if (!url) throw new Error(`no car model ${id}`);
    car = loadCarTemplate(url);
    loaded.set(id, car);
  }
  return car;
}
