/**
 * What race is on: the one the Series lane handed over (src/contracts/raceSpec.ts)
 * or, when race.html is opened on its own, a quick random race from the URL.
 */
import { finishRace, readPendingRace, sendRaceToBroadcast, setupFromSpec, type RaceOutcome, type RaceSpec, type Weather } from '../contracts/raceSpec';
import { DRIVERS, drawGrid, pickField } from '../sim/field';
import type { RaceSetup, RaceTimeline } from '../sim/types';
import { dirtShare } from '../sim/weather';
import type { Track } from '../track/track';

export interface RaceSession {
  trackId: string | null;
  /** The hand-off this race came from, or null for a quick race. */
  spec: RaceSpec | null;
  setup: RaceSetup;
  /** On-screen names. */
  raceName: string;
  eventName?: string;
  weather?: Weather;
  focusDriverIds: string[];
}

/** The race the Series lane asked for, if this page was opened to show one. */
export function pendingSession(params: URLSearchParams): RaceSession | null {
  // Only with ?spec=pending: a hand-off abandoned halfway must not take over a
  // plain race.html (quick race) later in the same tab.
  const spec = params.get('spec') === 'pending' ? readPendingRace() : null;
  if (!spec) return null;
  return {
    trackId: spec.trackId,
    spec,
    setup: setupFromSpec(spec),
    raceName: spec.raceName,
    eventName: spec.eventName,
    weather: spec.weather,
    focusDriverIds: spec.focusDriverIds ?? [],
  };
}

/** A quick random race for development. */
export function quickSession(opts: { track: Track; trackName: string; seed: number; laps: number; cars: number; weather: Weather }): RaceSession {
  const { track, trackName, seed, laps, cars, weather } = opts;
  return {
    trackId: track.def.id,
    spec: null,
    setup: { seed, laps, weather, entries: drawGrid(pickField(DRIVERS, cars, seed), seed, { weather, dirt: dirtShare(track) }) },
    weather,
    raceName: `${trackName} · Race ${seed}`,
    focusDriverIds: [],
  };
}

/** Hand ourselves a sample race the way the Series lane does (race.html?spec=demo), to try the hand-off without it. */
export function sendDemoRace() {
  const seed = 11;
  const entries = drawGrid(pickField(DRIVERS, 8, seed), seed, { weather: 'wet', dirt: 0.4 });
  sendRaceToBroadcast({
    id: 'demo-heat2-r1',
    trackId: 'track-02',
    seed,
    laps: 4,
    entries,
    weather: 'wet',
    round: 'heat',
    raceName: 'Heat 2 · Race 1',
    eventName: 'Round 3 · Demo event',
    focusDriverIds: [entries[3].driver.id],
    returnUrl: './index.html',
  });
}

/** What goes back to the Series lane. */
export function raceOutcome(spec: RaceSpec, tl: RaceTimeline, skipped: boolean): RaceOutcome {
  // The contract wants entry order (results[i].car === i); the sim returns finishing order.
  return { specId: spec.id, results: [...tl.results].sort((a, b) => a.car - b.car), skipped };
}

/** Save the outcome and go back to the page that asked for the race. */
export function returnToSeries(spec: RaceSpec, tl: RaceTimeline, skipped: boolean) {
  finishRace(spec, raceOutcome(spec, tl, skipped));
}
