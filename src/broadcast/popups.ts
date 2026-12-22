/** Event pop-ups under the top of the picture: JOKER, CONTACT, LEAD CHANGE and so on, one at a time. */
import { teamOf } from '../sim/field';
import type { Entry, RaceEvent, RaceTimeline } from '../sim/types';
import { $, esc } from './dom';
import { teamMark } from './teamMark';

/** How long one stays up (s the viewer sees). */
const SHOW = 2.8;
/** Contacts softer than this (closing speed, m/s) don't get one. */
const HARD_CONTACT = 2.5;

type Tone = 'info' | 'joker' | 'alert' | 'good';
interface Popup {
  t: number;
  /** When several are up at once, the highest shows. */
  rank: number;
  tone: Tone;
  label: string;
  /** Words beside the label, one for each car named (the first belongs to `cars[0]`, and so on). */
  text: string[];
  cars: number[];
}

function popupFor(e: RaceEvent, tl: RaceTimeline, entries: Entry[]): Omit<Popup, 't' | 'cars'> | null {
  const name = (k: number) => entries[e.cars[k]].driver.name;
  switch (e.type) {
    case 'lights-out':
      return { rank: 9, tone: 'good', label: 'Lights out', text: [] };
    case 'finish':
      return e.value === 1 ? { rank: 9, tone: 'good', label: 'Winner', text: [name(0)] } : null;
    case 'lead':
      return { rank: 8, tone: 'info', label: 'Lead change', text: [name(0) + (e.note === 'joker' ? ' via the joker' : '')] };
    case 'spin':
      return { rank: 7, tone: 'alert', label: 'Spin', text: [name(0)] };
    case 'failure':
      return { rank: 7, tone: 'alert', label: e.note === 'puncture' ? 'Puncture' : e.note === 'engine' ? 'Engine trouble' : 'Retired', text: [name(0)] };
    case 'jump-start':
      return { rank: 6, tone: 'alert', label: 'Jump start', text: [`${name(0)}, +${e.value} s`] };
    case 'lap':
      return e.value === tl.laps && tl.laps > 1 ? { rank: 6, tone: 'info', label: 'Final lap', text: [] } : null;
    case 'stall':
      return { rank: 5, tone: 'alert', label: 'Stall', text: [name(0)] };
    case 'contact':
      return (e.value ?? 0) > HARD_CONTACT ? { rank: 5, tone: 'alert', label: 'Contact', text: e.cars.map((c) => entries[c].driver.code) } : null;
    case 'fastest-lap':
      return { rank: 4, tone: 'good', label: 'Fastest lap', text: [`${name(0)} ${e.value?.toFixed(3) ?? ''}`] };
    case 'joker-in':
      return { rank: 3, tone: 'joker', label: 'Joker', text: [name(0)] };
    default:
      return null;
  }
}

export class Popups {
  private list: Popup[] = [];
  private entries: Entry[] = [];
  private shown: Popup | null = null;

  setRace(tl: RaceTimeline, entries: Entry[]) {
    this.entries = entries;
    this.shown = null;
    $('popup').className = '';
    this.list = tl.events.flatMap((e) => {
      const p = popupFor(e, tl, entries);
      return p ? [{ ...p, t: e.t, cars: e.cars }] : [];
    });
  }

  update(t: number, speed: number) {
    let best: Popup | null = null;
    for (const p of this.list) if (p.t <= t && t - p.t < SHOW * speed && (!best || p.rank >= best.rank)) best = p;
    if (best === this.shown) return;
    this.shown = best;
    const el = $('popup');
    if (!best) {
      // Keep the words while it slides away.
      el.classList.remove('show');
      return;
    }
    const { cars, text } = best;
    const words = text.map((w, k) => `${teamMark(teamOf(this.entries[cars[k]].driver))}${esc(w)}`).join('<em>/</em>');
    el.innerHTML = `<b>${esc(best.label)}</b>${words && `<span>${words}</span>`}`;
    el.className = `show ${best.tone}`;
  }
}
