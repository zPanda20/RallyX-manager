import type { RaceOutcome, RaceSpec } from '../contracts/raceSpec';

let worker: Worker | null = null;

/** Simulate a race in the worker. One at a time: wait for each before starting the next. */
export function simulateInWorker(spec: RaceSpec): Promise<RaceOutcome> {
  worker ??= new Worker(new URL('./simWorker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<{ outcome?: RaceOutcome; error?: string }>) =>
      e.data.outcome ? resolve(e.data.outcome) : reject(new Error(e.data.error));
    w.onerror = (e) => reject(new Error(e.message || 'the race simulation could not start'));
    w.postMessage(spec);
  });
}
