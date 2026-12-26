/** spectator.html: a quick race, a full event, or a whole season, with no team of your own. */
import './series.css';
import { sendRaceToBroadcast, takeRaceOutcome, type RaceOutcome, type RaceSpec, type Weather } from '../../contracts/raceSpec';
import { DRIVERS, drawGrid, pickField, teamOf } from '../../sim/field';
import { TRACKS, trackDef, trackName } from '../../track/tracks';
import { FORMAT } from '../config';
import { regionById, REGIONS, roundsIn } from '../regions';
import { listSlots, startSeason } from '../saves';
import type { CalendarEntry } from '../season';
import { simulateInWorker } from '../simClient';
import { conditionsAt } from '../conditions';
import { backdrop, button, h, logo, plainTopbar, seconds, title, weatherChip, WEATHER_NAME } from './dom';
import { carOf } from '../../sim/cars';
import { carPicture } from './carPictures';
import { makeCell, table } from './tables';
import { trackFacts, trackOutline } from './trackArt';

const root = document.getElementById('app')!;
document.body.prepend(backdrop());
const LAST_KEY = 'rx.quickRace';
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

interface QuickRace { trackId: string; weather: Weather; laps: number; cars: number }
let quick: QuickRace = { trackId: TRACKS[0].id, weather: 'dry', laps: 5, cars: 10 };
let event: CalendarEntry = { trackId: TRACKS[0].id, weather: 'dry' };
let region = REGIONS[0].id;
let result: { spec: RaceSpec; outcome: RaceOutcome } | null = null;
let problem: string | null = null;
let busy = false;

/** The last quick race, kept for this tab so its result can be shown on the way back. */
function lastSpec(): RaceSpec | null {
  try {
    return JSON.parse(sessionStorage.getItem(LAST_KEY) ?? 'null') as RaceSpec | null;
  } catch {
    return null;
  }
}

const last = lastSpec();
const outcome = takeRaceOutcome();
if (last) {
  quick = { trackId: trackDef(last.trackId).id, weather: last.weather, laps: last.laps, cars: last.entries.length };
  if (outcome?.specId === last.id) result = { spec: last, outcome };
}

function quickSpec(): RaceSpec {
  const seed = newSeed();
  return {
    id: `quick-${seed.toString(36)}`,
    trackId: quick.trackId,
    seed,
    laps: quick.laps,
    entries: drawGrid(pickField(DRIVERS, quick.cars, seed), seed, conditionsAt(quick.trackId, quick.weather)),
    weather: quick.weather,
    round: 'exhibition',
    raceName: 'Quick race',
    eventName: trackName(trackDef(quick.trackId)),
    focusDriverIds: [],
    returnUrl: './spectator.html',
  };
}

function remember(spec: RaceSpec) {
  sessionStorage.setItem(LAST_KEY, JSON.stringify(spec));
}

function watch() {
  const spec = quickSpec();
  remember(spec);
  sendRaceToBroadcast(spec);
}

async function skip() {
  if (busy) return;
  const spec = quickSpec();
  busy = true;
  problem = null;
  render();
  try {
    result = { spec, outcome: await simulateInWorker(spec) };
    remember(spec);
  } catch (err) {
    console.error(err);
    problem = 'That race could not be simulated.';
  }
  busy = false;
  render();
  scrollTo(0, 0);
}

/** Start an event or a season in a free save slot. */
function begin(what: { calendar: CalendarEntry[] } | { region: string }) {
  const free = listSlots().find((s) => s.status === 'empty');
  problem = 'All save slots are in use. Delete a season on the main menu first.';
  if (free) {
    try {
      startSeason(free.slot, { seed: newSeed(), teamId: null, ...what });
      location.href = `./season.html?slot=${free.slot}`;
      return;
    } catch {
      problem = 'The browser would not save this. Check that this site may store data.';
    }
  }
  render();
  scrollTo(0, 0);
}

function select<T extends string | number>(label: string, options: [T, string][], value: T, set: (v: T) => void) {
  const el = h('select', { onchange: () => { set(options[el.selectedIndex][0]); render(); } },
    options.map(([v, text]) => h('option', { value: v, selected: v === value }, text)));
  return h('label', { class: 'field' }, h('span', {}, label), el);
}

const range = (from: number, to: number): [number, string][] => Array.from({ length: to - from + 1 }, (_, i) => [from + i, String(from + i)]);
const trackOptions = TRACKS.map((t): [string, string] => [t.id, trackName(t)]);
const weatherOptions = Object.entries(WEATHER_NAME) as [Weather, string][];

function resultPanel(r: NonNullable<typeof result>) {
  const rows = [...r.outcome.results].sort((a, b) => a.position - b.position);
  const win = rows[0].totalTime;
  return h('section', { class: 'panel scroll quick-result' },
    h('h2', {}, `Result · ${r.spec.eventName}`, weatherChip(r.spec.weather)),
    table([{ label: 'Pos', cls: 'pos' }, { label: 'Driver' }, { label: 'Team', cls: 'wide' }, { label: 'Manufacturer', cls: 'maker' }, { label: 'Grid', cls: 'num' }, { label: 'Best lap', cls: 'num' }, { label: 'Joker', cls: 'num' }, { label: 'Time', cls: 'num' }],
      rows.map((x) => {
        const d = r.spec.entries[x.car].driver;
        const team = teamOf(d);
        return {
          cells: [x.position, h('span', { class: `driver ${x.position <= 3 ? 'big' : ''}` }, team ? logo(team, x.position <= 3 ? 48 : 24) : null, x.position <= 3 ? carPicture(d) : null, h('span', { class: 'no' }, d.number), h('span', { class: 'name' }, d.name)), team?.name ?? '', makeCell(carOf(team).make), x.gridPosition, seconds(x.bestLap),
            x.jokerLap === null ? '–' : `Lap ${x.jokerLap}`, x.status === 'dnf' ? 'DNF' : x.position === 1 || win === null ? seconds(x.totalTime) : `+${(x.totalTime! - win).toFixed(3)}`],
        };
      })));
}

function render() {
  const tracks = regionById(region).tracks;
  const rounds = roundsIn(regionById(region));
  const slots = trackDef(quick.trackId).grid.slots;
  const maxCars = Math.min(slots, DRIVERS.length);
  quick.cars = Math.min(quick.cars, maxCars);
  root.replaceChildren(
    plainTopbar('Spectator'),
    h('div', { class: 'alerts', role: 'status' }, problem ? h('p', { class: 'problem' }, problem) : null, busy ? h('p', { class: 'busy' }, 'Simulating the race…') : null),
    h('main', {},
      h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, 'Spectator'), title('Sit back and watch'), h('p', {}, 'No team and no calls. The AI runs every car.'))),
      result ? resultPanel(result) : null,
      h('div', { class: 'modes' },
        h('section', { class: 'panel mode' }, h('h2', {}, 'Quick race'), h('p', {}, 'One race with a random grid.'),
          select('Track', trackOptions, quick.trackId, (v) => (quick.trackId = v)),
          trackOutline(trackDef(quick.trackId)), h('p', { class: 'facts' }, trackFacts(trackDef(quick.trackId))),
          select('Weather', weatherOptions, quick.weather, (v) => (quick.weather = v)),
          h('div', { class: 'two' },
            select('Laps', range(2, 10), quick.laps, (v) => (quick.laps = v)),
            select('Cars', range(4, maxCars), quick.cars, (v) => (quick.cars = v))),
          h('div', { class: 'go' }, button('Result only', () => void skip(), '', { disabled: busy }), button('Watch race', watch, 'primary', { disabled: busy }))),
        h('section', { class: 'panel mode' }, h('h2', {}, 'Full event'), h('p', {}, `Four rounds of heats, then the knockouts, with ${DRIVERS.length < FORMAT.entry.min ? DRIVERS.length : `${FORMAT.entry.min} to ${FORMAT.entry.max}`} cars. Watch or skip each race.`),
          select('Track', trackOptions, event.trackId, (v) => (event = { ...event, trackId: v })),
          trackOutline(trackDef(event.trackId)), h('p', { class: 'facts' }, trackFacts(trackDef(event.trackId))),
          select('Weather', weatherOptions, event.weather, (v) => (event = { ...event, weather: v })),
          h('div', { class: 'go' }, button('Start event', () => begin({ calendar: [event] }), 'primary'))),
        h('section', { class: 'panel mode' }, h('h2', {}, 'Regional season'), h('p', {}, `A whole championship of ${rounds} rounds, each on a different track, with the weather drawn at random. Drop in for the races you want to see.`),
          select('Region', REGIONS.map((r): [string, string] => [r.id, r.name]), region, (v) => (region = v)),
          h('p', { class: 'facts' }, `${rounds < tracks.length ? `${rounds} of these ${tracks.length}: ` : ''}${tracks.map((id) => trackName(trackDef(id))).join(', ')}`),
          h('div', { class: 'go' }, button('Start season', () => begin({ region }), 'primary')))),
      h('p', { class: 'muted note' }, 'A damp or wet track has less grip, so races are slower and wilder. Events and seasons are saved on the main menu.')));
}

render();
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
