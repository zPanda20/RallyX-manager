/**
 * CONTRACT: how the Series lane hands a race to the Broadcast lane, and how the result comes back.
 * See docs/CONTRACTS.md. Change this file only through a request in docs/requests/.
 *
 * Flow:
 *   1. Series builds a RaceSpec and calls sendRaceToBroadcast(spec): it is saved in
 *      sessionStorage and the browser opens race.html?spec=pending.
 *   2. Broadcast reads it with readPendingRace(), simulates it with simulateRace() (deterministic,
 *      so the same spec always gives the same race), plays it, and when the viewer continues calls
 *      finishRace(outcome): the outcome is saved and the browser returns to spec.returnUrl.
 *   3. Series reads the outcome with takeRaceOutcome() and updates standings.
 * Series may also call simulateRace() itself with the same spec (e.g. "skip to result" for a whole
 * round); the result is identical to what Broadcast would show.
 */
import type { CarResult, Entry, RaceSetup, Weather } from '../sim/types';

export type { Weather };

/** Which round of an event a race belongs to. Drives the on-screen race name and graphics. */
export type RaceRound = 'heat' | 'lcr' | 'semi' | 'final' | 'exhibition';

export interface RaceSpec {
  /** Unique id for this race, e.g. "s1-e3-heat2-r1". */
  id: string;
  /** Track id, e.g. "track-01" (see src/track/tracks.ts). */
  trackId: string;
  seed: number;
  laps: number;
  /** Grid order, pole first. Calls already filled in (player's calls or AI calls). */
  entries: Entry[];
  /** Changes the grip, so the race too (src/sim/weather.ts). The Broadcast shows it. */
  weather: Weather;
  round: RaceRound;
  /** Human name shown on screen, e.g. "Heat 2 · Race 1", "Semi-final 1", "Final". */
  raceName: string;
  /** Event / season context for graphics, e.g. "Round 3 · Vall d'Or". Optional. */
  eventName?: string;
  /** Driver ids the director should favour a little (the player's team). Empty in spectator mode. */
  focusDriverIds: string[];
  /** Where Broadcast sends the viewer after the race. Relative URL, e.g. "./season.html". */
  returnUrl: string;
}

export interface RaceOutcome {
  specId: string;
  /**
   * In entry order (results[i].car === i); `position` is the finishing place.
   * The sim's RaceTimeline.results is in finishing order instead, so sort by `car` before filling this in.
   */
  results: CarResult[];
  /** True if the viewer skipped to the result instead of watching to the end. */
  skipped: boolean;
}

/** The RaceSetup the sim needs, from a spec. */
export function setupFromSpec(spec: RaceSpec): RaceSetup {
  return { seed: spec.seed, laps: spec.laps, entries: spec.entries, weather: spec.weather };
}

const PENDING_KEY = 'rx.pendingRace';
const OUTCOME_KEY = 'rx.raceOutcome';

function store(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Series → Broadcast: save the spec and open the broadcast page. */
export function sendRaceToBroadcast(spec: RaceSpec, raceUrl = './race.html'): void {
  store()?.setItem(PENDING_KEY, JSON.stringify(spec));
  // The menus are shown in a frame (src/audio/music/frame.ts). A race takes the whole window.
  const page = window.frameElement ? window.parent : window;
  page.location.href = new URL(`${raceUrl}?spec=pending`, window.location.href).href;
}

/** Broadcast: the spec to play, or null when race.html was opened on its own (dev/quick race). */
export function readPendingRace(): RaceSpec | null {
  const raw = store()?.getItem(PENDING_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RaceSpec;
  } catch {
    return null;
  }
}

/** Broadcast → Series: save the outcome, clear the pending spec, and go back. */
export function finishRace(spec: RaceSpec, outcome: RaceOutcome): void {
  const s = store();
  s?.setItem(OUTCOME_KEY, JSON.stringify(outcome));
  s?.removeItem(PENDING_KEY);
  window.location.href = spec.returnUrl;
}

/** Series: read and clear the last outcome (null if none). */
export function takeRaceOutcome(): RaceOutcome | null {
  const s = store();
  const raw = s?.getItem(OUTCOME_KEY);
  if (!raw) return null;
  s?.removeItem(OUTCOME_KEY);
  try {
    return JSON.parse(raw) as RaceOutcome;
  } catch {
    return null;
  }
}
