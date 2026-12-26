/**
 * Small pictures of every livery on its car, drawn from the real models and paintings by scripts/garage.ts.
 * They are published in garage/ next to the pages.
 */
import liveryFile from '../../../liveries/liveries.json';
import type { DriverDef } from '../../sim/types';
import { h } from './dom';

/** Read from the JSON because liveries.ts brings three.js and every painting along. */
const LIVERIES = liveryFile.liveries as { id: string; team?: string; seat?: number; oneOff?: boolean }[];

/** The livery a driver's car wears, picked as resolveLivery() does. */
export function liveryId(driver: Pick<DriverDef, 'team' | 'seat'>, oneOff?: string): string | undefined {
  const own = LIVERIES.filter((l) => l.team === driver.team);
  const usual = own.filter((l) => !l.oneOff);
  return (own.find((l) => l.id === oneOff) ?? usual.find((l) => l.seat === driver.seat) ?? usual.find((l) => !l.seat))?.id;
}

/** The car from its front corner, or from above with its nose up. */
export function carPicture(driver: Pick<DriverDef, 'team' | 'seat'>, view: 'corner' | 'top' = 'corner', oneOff?: string): HTMLElement {
  const [width, height] = view === 'top' ? [96, 208] : [256, 144];
  // The driver and team are always written next to it.
  const img = h('img', { class: `car-${view}`, src: `./garage/${view === 'top' ? 'top/' : ''}${liveryId(driver, oneOff)}.webp`, width, height, alt: '', loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => (img.style.visibility = 'hidden'));
  return img;
}
