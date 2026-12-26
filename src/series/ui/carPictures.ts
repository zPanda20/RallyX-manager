/**
 * Small pictures of every livery on its car, drawn from the real models and paintings by scripts/garage.ts.
 * They are published in garage/ next to the pages. A team that has changed manufacturer has its pictures
 * drawn here instead, in the background, the first time they are needed.
 */
import liveryFile from '../../../liveries/liveries.json';
import { TEAMS } from '../../sim/field';
import type { DriverDef } from '../../sim/types';
import { h } from './dom';
import type { PictureJob } from './pictureWorker';

/** Read from the JSON because liveries.ts brings three.js and every painting along. */
const LIVERIES = liveryFile.liveries as { id: string; image?: string; team?: string; seat?: number; oneOff?: boolean; paint?: string; paint2?: string }[];

/** The livery a driver's car wears, picked as resolveLivery() does. */
function liveryOf(driver: Pick<DriverDef, 'team' | 'seat'>, oneOff?: string) {
  const own = LIVERIES.filter((l) => l.team === driver.team);
  const usual = own.filter((l) => !l.oneOff);
  return own.find((l) => l.id === oneOff) ?? usual.find((l) => l.seat === driver.seat) ?? usual.find((l) => !l.seat);
}

let worker: Worker | null = null;
const waiting = new Map<number, (blob: Blob | null) => void>();
const drawn = new Map<string, Promise<string | null>>();

function draw(job: Omit<PictureJob, 'id'>): Promise<string | null> {
  const key = [job.car, job.image, job.view].join('/');
  let picture = drawn.get(key);
  if (!picture) {
    if (!worker) {
      worker = new Worker(new URL('./pictureWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, blob } }: MessageEvent<{ id: number; blob: Blob | null }>) => {
        waiting.get(id)!(blob);
        waiting.delete(id);
      };
    }
    const id = drawn.size;
    picture = new Promise<Blob | null>((resolve) => waiting.set(id, resolve)).then((blob) => blob && URL.createObjectURL(blob));
    drawn.set(key, picture);
    worker.postMessage({ ...job, id } satisfies PictureJob);
  }
  return picture;
}

interface Look {
  /** From the front corner, or from above with the nose up. */
  view?: 'corner' | 'top';
  /** A one-off livery id. */
  oneOff?: string;
  /** The cars of the teams that have changed manufacturer: `cars` of a season. */
  cars?: Record<string, string>;
}

export function carPicture(driver: Pick<DriverDef, 'team' | 'seat'>, { view = 'corner', oneOff, cars }: Look = {}): HTMLElement {
  const [width, height] = view === 'top' ? [96, 208] : [256, 144];
  const livery = liveryOf(driver, oneOff);
  const team = TEAMS.find((t) => t.id === driver.team);
  const car = cars?.[driver.team];
  // The driver and team are always written next to it.
  const img = h('img', { class: `car-${view}`, width, height, alt: '', loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => (img.style.visibility = 'hidden'));
  if (car && car !== team?.car && livery?.image) {
    img.style.visibility = 'hidden';
    void draw({ car, image: livery.image, paint: livery.paint ?? team!.colours[0], paint2: livery.paint2 ?? team!.colours[1], view }).then((url) => {
      if (!url) return;
      img.src = url;
      img.style.visibility = '';
    });
  } else img.src = `./garage/${view === 'top' ? 'top/' : ''}${livery?.id}.webp`;
  return img;
}
