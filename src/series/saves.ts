/** Save slots in localStorage. Each slot is one season, stored with a version number. */
import { nextSeason, tracksRaced, withMakers, withMidSeason, withMoney } from './career';
import { withNewDriverIds } from './driverIds';
import { joinOthers } from './others';
import { createSeason, type SeasonOptions, type SeasonRecord } from './season';

/** Raise this when SeasonRecord changes shape, and add a step to MIGRATIONS. */
export const SAVE_VERSION = 6;
export const SAVE_SLOTS = 6;

/** MIGRATIONS[n] turns a version n season into version n + 1. */
const MIGRATIONS: Record<number, (season: unknown) => unknown> = {
  // Driver ids without a team in them, and a seat for every driver.
  1: withNewDriverIds,
  // Money for every team, and a contract for every driver. The next step adds them.
  2: (season) => season,
  // An oil partner for every team.
  3: (season) => withMoney(season as SeasonRecord),
  // Free agents by region, and room for what happens during a season.
  4: (season) => withMidSeason(season as SeasonRecord),
  // A deal with a manufacturer for every customer team.
  5: (season) => withMakers(season as SeasonRecord),
};

interface SaveFile {
  version: number;
  savedAt: string;
  season: SeasonRecord;
}

export type SlotContents =
  | { slot: number; status: 'empty' }
  | { slot: number; status: 'ok'; savedAt: string; season: SeasonRecord }
  /** `newer`: from a later version of the game. `broken`: can't be read. Neither is ever overwritten silently. */
  | { slot: number; status: 'newer' | 'broken' };

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const key = (slot: number) => `rx.save.${slot}`;

export function readSlot(slot: number, store: Store = window.localStorage): SlotContents {
  const raw = store.getItem(key(slot));
  if (raw === null) return { slot, status: 'empty' };
  try {
    const file = JSON.parse(raw) as SaveFile;
    if (file.version > SAVE_VERSION) return { slot, status: 'newer' };
    let season: unknown = file.season;
    for (let v = file.version; v < SAVE_VERSION; v++) season = MIGRATIONS[v](season);
    const s = season as SeasonRecord;
    if (!s.id || !Array.isArray(s.events) || !s.events.length || !Array.isArray(s.calendar)) return { slot, status: 'broken' };
    return { slot, status: 'ok', savedAt: file.savedAt, season: s };
  } catch {
    return { slot, status: 'broken' };
  }
}

export function listSlots(store: Store = window.localStorage): SlotContents[] {
  return Array.from({ length: SAVE_SLOTS }, (_, i) => readSlot(i + 1, store));
}

/** Throws if the browser refuses (storage full or blocked); the previous save stays as it was. */
export function writeSlot(slot: number, season: SeasonRecord, store: Store = window.localStorage): void {
  const file: SaveFile = { version: SAVE_VERSION, savedAt: new Date().toISOString(), season };
  store.setItem(key(slot), JSON.stringify(file));
}

export function clearSlot(slot: number, store: Store = window.localStorage): void {
  store.removeItem(key(slot));
}

/** The tracks of each region's latest season, by region id. Kept apart from the slots, so deleting a season doesn't lose it. */
const LAST_TRACKS = 'rx.lastTracks';

function readLastTracks(store: Store): Record<string, string[]> {
  try {
    return JSON.parse(store.getItem(LAST_TRACKS) ?? '{}') as Record<string, string[]>;
  } catch {
    return {};
  }
}

/** Create a season, with the other regions' alongside, and save it. Throws like writeSlot. */
export function startSeason(slot: number, options: SeasonOptions, store: Store = window.localStorage): void {
  const last = readLastTracks(store);
  const season = createSeason({ ...options, lastTracks: options.region === undefined ? undefined : last[options.region] });
  joinOthers(season, last);
  writeSlot(slot, season, store);
  if (season.region !== undefined) rememberTracks(season, store);
}

/** Follow the finished season in a slot with the next one. Only its summary stays. Throws like writeSlot, and then the slot is as it was. */
export function continueSeason(slot: number, season: SeasonRecord, teamId: string | null, store: Store = window.localStorage): void {
  const next = nextSeason(season, teamId);
  writeSlot(slot, next, store);
  rememberTracks(next, store);
}

function rememberTracks(season: SeasonRecord, store: Store): void {
  try {
    store.setItem(LAST_TRACKS, JSON.stringify({ ...readLastTracks(store), ...tracksRaced(season) }));
  } catch (err) {
    // The season itself is saved, so carry on. The next one may repeat a track that sat out.
    console.warn('could not save which tracks were raced', err);
  }
}
