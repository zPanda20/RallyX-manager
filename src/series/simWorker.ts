/** Simulates races off the main thread, so skipping a round doesn't freeze the page. */
import type { RaceSpec } from '../contracts/raceSpec';
import { runSpec } from './races';

self.onmessage = async (e: MessageEvent<RaceSpec>) => {
  try {
    self.postMessage({ outcome: await runSpec(e.data) });
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
