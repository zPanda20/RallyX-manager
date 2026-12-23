/** The pre-race calls screen: one card per driver, each call with its trade-off. */
import type { RaceCalls, Weather } from '../../sim/types';
import { DAMP_WET_TYRES_FROM, type TrackConditions } from '../../sim/weather';
import type { TrackDef } from '../../track/trackTypes';
import { Track } from '../../track/track';
import type { RacePlan } from '../format';
import { seasonDriver, seasonTeam, type SeasonRecord } from '../season';
import { button, h, logo, ordinal } from './dom';

interface Option<T> { value: T; label: string; hint: string }

const JOKER: Option<RaceCalls['joker']>[] = [
  { value: 'early', label: 'Early', hint: 'Joker on lap 1. Gets you out of the pack, but you lose places you must win back.' },
  { value: 'mid', label: 'Mid', hint: 'Joker around half distance. No big risk, no big surprise.' },
  { value: 'late', label: 'Late', hint: 'Joker on the last lap. Clean track position until then, but no lap left to recover.' },
  { value: 'reactive', label: 'Reactive', hint: 'Takes it from lap 2 when stuck behind someone or with clear air behind.' },
];
const AGGRESSION: Option<RaceCalls['aggression']>[] = [
  { value: 'clean', label: 'Clean', hint: 'Fewer mistakes, spins and failures. Passes and defends less.' },
  { value: 'balanced', label: 'Balanced', hint: 'Drives to their own nature.' },
  { value: 'elbows', label: 'Elbows out', hint: 'Attacks and defends hard. More contact, mistakes and failures.' },
];
const START: Option<RaceCalls['start']>[] = [
  { value: 'safe', label: 'Safe', hint: 'Slower off the line, with little risk of wheelspin, a stall or a jump start.' },
  { value: 'normal', label: 'Normal', hint: 'A standard launch.' },
  { value: 'big', label: 'Big launch', hint: 'Quicker off the line, but wheelspin and a jump start (time penalty) are more than twice as likely.' },
];
/** Tyres are only a close call on a damp track, so the hints depend on the weather and the lap. */
function tyreOptions({ weather, dirt }: TrackConditions): Option<RaceCalls['tyres']>[] {
  const lap = `Wet tyres win once about ${Math.round(DAMP_WET_TYRES_FROM * 100)}% of a lap is off the tarmac. Here it is ${Math.round(dirt * 100)}%.`;
  const hints = {
    dry: { dry: 'The right tyres for a dry track.', wet: 'About a second a lap slower on a dry track.' },
    damp: {
      dry: `Better on damp tarmac, worse on damp dirt. ${lap}`,
      wet: `Better on damp dirt, worse on damp tarmac. ${lap}`,
    },
    wet: { dry: '2 to 4 s a lap slower in the rain, with more mistakes and spins.', wet: 'The right tyres for the rain.' },
  }[weather];
  return [{ value: 'dry', label: 'Dry', hint: hints.dry }, { value: 'wet', label: 'Wet', hint: hints.wet }];
}
const BIAS: Option<number>[] = [
  { value: -1, label: 'Gravel', hint: 'Fastest on the gravel, slowest on the tarmac.' },
  { value: -0.5, label: '–', hint: 'Leans to gravel: a little quicker there, a little slower on tarmac.' },
  { value: 0, label: 'Even', hint: 'The same on both surfaces.' },
  { value: 0.5, label: '–', hint: 'Leans to tarmac: a little quicker there, a little slower on gravel.' },
  { value: 1, label: 'Tarmac', hint: 'Fastest on the tarmac, slowest on the gravel.' },
];
/** Stiff suspension only gains on dry tarmac. */
function suspensionOptions(weather: Weather): Option<number>[] {
  if (weather === 'dry') return SUSPENSION;
  const [soft, , even, , stiff] = SUSPENSION;
  const wet = weather === 'wet';
  return [
    { ...soft, hint: `Best landings off the jumps${wet ? ', and finds more grip on wet tarmac.' : '. Costs nothing on damp tarmac.'}` },
    { value: -0.5, label: '–', hint: `Leans soft: safer landings${wet ? ' and a little more grip' : ''}.` },
    even,
    { value: 0.5, label: '–', hint: `Leans stiff: riskier landings${wet ? ', and a little slower in the wet' : ''}.` },
    { ...stiff, hint: wet ? 'Slowest on wet tarmac, and most likely to land a jump badly.' : 'No quicker on damp tarmac, and most likely to land a jump badly.' },
  ];
}
const SUSPENSION: Option<number>[] = [
  { value: -1, label: 'Soft', hint: 'Best landings off the jumps, a touch slower on tarmac.' },
  { value: -0.5, label: '–', hint: 'Leans soft: safer landings, slightly slower on tarmac.' },
  { value: 0, label: 'Even', hint: 'A bit of both.' },
  { value: 0.5, label: '–', hint: 'Leans stiff: slightly quicker on tarmac, riskier landings.' },
  { value: 1, label: 'Stiff', hint: 'Quickest on tarmac, most likely to land a jump badly.' },
];

const SCALE_NAMES: Record<string, string> = { '-0.5': 'halfway to', '0.5': 'halfway to' };

function choice<T extends string | number>(name: string, options: Option<T>[], value: T, set: (v: T) => void): HTMLElement {
  const hint = h('p', { class: 'hint' });
  const buttons = options.map((o, i) => {
    const between = o.label === '–';
    const full = between ? `${SCALE_NAMES[String(o.value)]} ${options[i < options.length / 2 ? 0 : options.length - 1].label.toLowerCase()}` : o.label;
    return button(o.label, () => {
      set(o.value);
      show(o.value);
    }, between ? 'seg tick' : 'seg', { 'aria-label': full, title: o.hint });
  });
  const show = (v: T) => {
    options.forEach((o, i) => buttons[i].setAttribute('aria-pressed', String(o.value === v)));
    hint.textContent = options.find((o) => o.value === v)?.hint ?? '';
  };
  show(value);
  return h('div', { class: 'call' }, h('h4', {}, name), h('div', { class: 'segs', role: 'group', 'aria-label': name }, buttons), hint);
}

const RATINGS = ['pace', 'racecraft', 'aggression', 'consistency', 'starts', 'gravel', 'tarmac', 'jumps'] as const;

export function ratingBars(ratings: Record<(typeof RATINGS)[number], number>): HTMLElement {
  return h('div', { class: 'ratings' }, RATINGS.map((k) =>
    h('div', {}, h('span', {}, k[0].toUpperCase() + k.slice(1)), h('i', {}, h('i', { style: `width: ${ratings[k]}%` })), h('b', {}, ratings[k]))));
}

/** "38% gravel · 1 jump": what the setup calls depend on. */
export function trackFacts(def: TrackDef): string {
  const track = new Track(def);
  let dirt = 0;
  const steps = Math.floor(track.lapLength);
  for (let s = 0; s < steps; s++) if (track.surfaceAt('main', s) === 'dirt') dirt++;
  const jumps = def.jumps.length;
  return `${Math.round(track.lapLength)} m lap · ${Math.round((dirt / steps) * 100)}% gravel · ${jumps} jump${jumps === 1 ? '' : 's'}`;
}

/** Edits `calls` in place as the player clicks. */
export function callsCards(s: SeasonRecord, race: RacePlan, calls: Record<string, RaceCalls>, on: TrackConditions): HTMLElement {
  return h('div', { class: 'calls' }, Object.entries(calls).map(([id, c]) => {
    const d = seasonDriver(s, id);
    const team = seasonTeam(s, d.team);
    return h('section', { class: 'panel call-card', style: `--team: ${team.colours[0]}` },
      h('header', {}, logo(team, 60), h('span', { class: 'big-no' }, d.number), h('div', {}, h('h3', {}, d.name), h('p', {}, `${d.nationality} · Starts ${ordinal(race.grid!.indexOf(id) + 1)} of ${race.size}`))),
      ratingBars(d.ratings),
      h('div', { class: 'call-grid' },
        choice('Joker lap', JOKER, c.joker, (v) => (c.joker = v)),
        choice('Aggression', AGGRESSION, c.aggression, (v) => (c.aggression = v)),
        choice('Surface setup', BIAS, c.setup.surfaceBias, (v) => (c.setup.surfaceBias = v)),
        choice('Suspension', suspensionOptions(on.weather), c.setup.suspension, (v) => (c.setup.suspension = v)),
        choice('Tyres', tyreOptions(on), c.tyres, (v) => (c.tyres = v)),
        choice('Start', START, c.start, (v) => (c.start = v))));
  }));
}
