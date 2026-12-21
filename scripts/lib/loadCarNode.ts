import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { prepareCarTemplate, type CarTemplate } from '../../src/car/carModel';

export const CAR_PATH = resolve(import.meta.dirname, '../../assets/cars/rally-car-01.glb');

/** Load and prepare the car in Node, with the same load-time code as the game. */
export async function loadCarNode(): Promise<CarTemplate> {
  const buf = readFileSync(CAR_PATH);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new GLTFLoader().parseAsync(ab, '');
  return prepareCarTemplate(gltf.scene);
}
