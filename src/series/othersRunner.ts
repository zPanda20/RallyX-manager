/** Runs the other regions' races in the background, on a few workers, while the season page is open. */
import type { SeasonRecord } from './season';
import { createSimWorker, WORKERS, type Simulate } from './simClient';
import { applyOtherOutcome, otherRaces } from './others';

/**
 * Starts straight away. Call the returned function when the player's season
 * reaches a new round, as that opens more races. `onRace` is called after each
 * race, with true when it finished a round.
 */
export function runOtherRegions(season: SeasonRecord, onRace: (roundDone: boolean) => void): () => void {
  const idle: Simulate[] = [];
  const running = new Set<string>();
  let started = 0;
  let broken = false;

  function pump() {
    if (broken) return;
    for (const spec of otherRaces(season)) {
      if (running.has(spec.id)) continue;
      const simulate = idle.pop() ?? (started < WORKERS ? (started++, createSimWorker()) : null);
      if (!simulate) return;
      running.add(spec.id);
      simulate(spec).then((outcome) => {
        const roundDone = applyOtherOutcome(season, outcome);
        running.delete(spec.id);
        idle.push(simulate);
        onRace(roundDone);
        pump();
      }).catch((err) => {
        // Trying again would fail the same way. The next visit to the page starts afresh.
        console.error('the other regions stopped', err);
        broken = true;
      });
    }
  }

  pump();
  return pump;
}
