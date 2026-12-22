/** Runs races for series-check on a few threads. Races in the same round don't depend on each other. */
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import type { RaceOutcome, RaceSpec } from '../src/contracts/raceSpec';
import { runSpec } from '../src/series/races';

if (!isMainThread) {
  parentPort!.on('message', async (spec: RaceSpec) => parentPort!.postMessage(await runSpec(spec)));
}

export class RacePool {
  private readonly workers = Array.from({ length: Math.min(8, cpus().length) }, () => new Worker(new URL(import.meta.url)));

  /** Outcomes in the order of the specs. */
  async run(specs: RaceSpec[]): Promise<RaceOutcome[]> {
    const out: RaceOutcome[] = [];
    let next = 0;
    await Promise.all(this.workers.map(async (worker) => {
      while (next < specs.length) {
        const i = next++;
        out[i] = await new Promise<RaceOutcome>((ok, fail) => {
          worker.once('message', (m: RaceOutcome) => {
            worker.off('error', fail);
            ok(m);
          });
          worker.once('error', fail);
          worker.postMessage(specs[i]);
        });
      }
    }));
    return out;
  }

  close() {
    for (const w of this.workers) void w.terminate();
  }
}
