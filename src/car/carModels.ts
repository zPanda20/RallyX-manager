import * as THREE from 'three';
import { CARS } from '../sim/cars';
import { loadCarTemplate, type CarTemplate } from './carModel';

const files = import.meta.glob('../../assets/cars/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const badgeFiles = import.meta.glob('../../assets/badges/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const loaded = new Map<string, Promise<CarTemplate>>();

/** Fetch a model the first time it is asked for; every car of that model shares it. */
export function loadCar(id: string): Promise<CarTemplate> {
  let car = loaded.get(id);
  if (!car) {
    const url = files[`../../assets/cars/${id}.glb`];
    if (!url) throw new Error(`no car model ${id}`);
    car = loadCarTemplate(url).then(async (t) => {
      await addBadges(t, id);
      return t;
    });
    loaded.set(id, car);
  }
  return car;
}

/** A manufacturer's badge image (plain letters and dashes in the file name), or undefined for a car without a make. */
export const badgeUrl = (carId: string): string | undefined =>
  badgeFiles[`../../assets/badges/${CARS.find((c) => c.id === carId)?.make.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, '-')}.png`];

interface BadgeSpot {
  center: [number, number, number];
  normal: [number, number, number];
  width: number;
  height: number;
}

/** Put the manufacturer's badge on the nose and tail, where the model says. They belong to the car, not the livery. */
async function addBadges({ root }: CarTemplate, id: string) {
  const spots = root.userData.badges as BadgeSpot[] | undefined;
  const url = badgeUrl(id);
  if (!spots || !url) return;
  const map = await new THREE.TextureLoader().loadAsync(url);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const s of spots) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(s.width, s.height), material);
    badge.name = 'Badge';
    badge.position.set(...s.center);
    badge.lookAt(new THREE.Vector3(...s.center).add(new THREE.Vector3(...s.normal)));
    root.add(badge);
  }
}
