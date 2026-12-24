import type { RaceOutcome, RaceSpec } from '../contracts/raceSpec';

export type Simulate = (spec: RaceSpec) => Promise<RaceOutcome>;

/** A worker that simulates races. One at a time: wait for each before starting the next. */
export function createSimWorker(): Simulate {
  const w = new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
  return (spec) => new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<{ outcome?: RaceOutcome; error?: string }>) =>
      e.data.outcome ? resolve(e.data.outcome) : reject(new Error(e.data.error));
    w.onerror = (e) => reject(new Error(e.message || 'the race simulation could not start'));
    w.postMessage(spec);
  });
}

/** Leaves room for the page and for a race the player may be skipping. */
export const WORKERS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));

const pool: Simulate[] = [];

/** Simulate races that don't depend on each other, a few at a time. */
export async function simulateTogether(specs: RaceSpec[], onOutcome: (o: RaceOutcome) => void): Promise<void> {
  while (pool.length < Math.min(WORKERS, specs.length)) pool.push(createSimWorker());
  let next = 0;
  await Promise.all(pool.map(async (simulate) => {
    while (next < specs.length) onOutcome(await simulate(specs[next++]));
  }));
}

let own: Simulate | null = null;

/** Simulate one of the player's races. One at a time, as above. */
export const simulateInWorker: Simulate = (spec) => (own ??= createSimWorker())(spec);
