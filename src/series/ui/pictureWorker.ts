/** Draws a livery on a car it wasn't published on (carPictures.ts), one picture at a time. */
import type { Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PANELS, PX_PER_M, TEMPLATE_HEIGHT, TEMPLATE_WIDTH } from '../../livery/layout';
import { CAR_PAINT, pictureOf, TOP_HEIGHT, TOP_WIDTH, HEIGHT, WIDTH } from './drawPicture';

export interface PictureJob {
  id: number;
  car: string;
  image: string;
  paint: string;
  paint2: string;
  view: 'corner' | 'top';
}

const models = import.meta.glob('../../../assets/cars/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const paintings = import.meta.glob('../../../liveries/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const template = { width: TEMPLATE_WIDTH, height: TEMPLATE_HEIGHT, pxPerM: PX_PER_M, panels: PANELS };

const scenes = new Map<string, Promise<Object3D>>();
function sceneOf(car: string): Promise<Object3D> {
  let scene = scenes.get(car);
  if (!scene) scenes.set(car, (scene = new GLTFLoader().loadAsync(new URL(models[`../../../assets/cars/${car}.glb`], self.location.href).href).then((g) => g.scene)));
  return scene;
}

/** What each pixel shows is worked out once for each car and view. */
const painters = new Map<string, ReturnType<typeof pictureOf>>();
const painting = new OffscreenCanvas(TEMPLATE_WIDTH, TEMPLATE_HEIGHT).getContext('2d', { willReadFrequently: true })!;

async function draw({ car, image, paint, paint2, view }: PictureJob): Promise<Blob> {
  const key = `${car}/${view}`;
  let paintOn = painters.get(key);
  if (!paintOn) painters.set(key, (paintOn = pictureOf(await sceneOf(car), { template, ...CAR_PAINT, view })));
  const bitmap = await createImageBitmap(await (await fetch(new URL(paintings[`../../../liveries/${image}`], self.location.href))).blob());
  painting.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  painting.drawImage(bitmap, 0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  bitmap.close();
  const pixels = paintOn(painting.getImageData(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT).data, paint, paint2);
  const canvas = new OffscreenCanvas(...(view === 'top' ? [TOP_WIDTH, TOP_HEIGHT] : [WIDTH, HEIGHT]) as [number, number]);
  const out = new ImageData(canvas.width, canvas.height);
  out.data.set(pixels);
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  return canvas.convertToBlob();
}

let queue = Promise.resolve();
self.onmessage = ({ data: job }: MessageEvent<PictureJob>) => {
  queue = queue.then(() => draw(job)).then(
    (blob) => self.postMessage({ id: job.id, blob }),
    (err: unknown) => {
      console.warn('no picture of', job, err);
      self.postMessage({ id: job.id, blob: null });
    });
};
