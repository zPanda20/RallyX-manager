/** The pre-race calls screen: one card per driver, each call with its trade-off. */
import type { RaceCalls } from '../../sim/types';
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
const TYRES: Option<RaceCalls['tyres']>[] = [
  { value: 'dry', label: 'Dry', hint: 'The right choice for now: every race still runs on a dry track.' },
  { value: 'wet', label: 'Wet', hint: 'About 1.5% slower for now, because rain does not change the grip yet.' },
];
const BIAS: Option<number>[] = [
  { value: -1, label: 'Gravel', hint: 'Fastest on the gravel, slowest on the tarmac.' },
  { value: -0.5, label: '–', hint: 'Leans to gravel: a little quicker there, a little slower on tarmac.' },
  { value: 0, label: 'Even', hint: 'The same on both surfaces.' },
  { value: 0.5, label: '–', hint: 'Leans to tarmac: a little quicker there, a little slower on gravel.' },
  { value: 1, label: 'Tarmac', hint: 'Fastest on the tarmac, slowest on the gravel.' },
];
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
export function callsCards(s: SeasonRecord, race: RacePlan, calls: Record<string, RaceCalls>): HTMLElement {
  return h('div', { class: 'calls' }, Object.entries(calls).map(([id, c]) => {
    const d = seasonDriver(s, id);
    const team = seasonTeam(s, d.team);
    return h('section', { class: 'panel call-card', style: `--team: ${team.colours[0]}` },
      h('header', {}, logo(team, 60), h('span', { class: 'big-no' }, d.number), h('div', {}, h('h3', {}, d.name), h('p', {}, `Starts ${ordinal(race.grid!.indexOf(id) + 1)} of ${race.size}`))),
      ratingBars(d.ratings),
      h('div', { class: 'call-grid' },
        choice('Joker lap', JOKER, c.joker, (v) => (c.joker = v)),
        choice('Aggression', AGGRESSION, c.aggression, (v) => (c.aggression = v)),
        choice('Surface setup', BIAS, c.setup.surfaceBias, (v) => (c.setup.surfaceBias = v)),
        choice('Suspension', SUSPENSION, c.setup.suspension, (v) => (c.setup.suspension = v)),
        choice('Tyres', TYRES, c.tyres, (v) => (c.tyres = v)),
        choice('Start', START, c.start, (v) => (c.start = v))));
  }));
}
