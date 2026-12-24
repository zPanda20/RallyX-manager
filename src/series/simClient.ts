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

let own: Simulate | null = null;

/** Simulate one of the player's races. One at a time, as above. */
export const simulateInWorker: Simulate = (spec) => (own ??= createSimWorker())(spec);
