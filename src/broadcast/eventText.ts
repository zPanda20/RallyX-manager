/** Words for race events: the ticker lines and the banners. Unknown event types give null. */
import type { Entry, RaceEvent, RaceEventType } from '../sim/types';

const LABELS: Partial<Record<RaceEventType, string>> = {
  overtake: 'OVERTAKE',
  contact: 'CONTACT',
  mistake: 'MISTAKE',
  'joker-in': 'JOKER',
  'joker-out': 'JOKER',
  'fastest-lap': 'FASTEST LAP',
  finish: 'FINISH',
  penalty: 'PENALTY',
  lap: 'LAP',
  'lights-out': 'START',
  lead: 'LEADER',
  spin: 'SPIN',
  jump: 'JUMP',
  landing: 'LANDING',
  'jump-start': 'JUMP START',
  stall: 'STALL',
};

export function eventLabel(e: RaceEvent): string {
  if (e.type === 'failure') return e.note === 'puncture' ? 'PUNCTURE' : e.note === 'engine' ? 'ENGINE' : 'RETIRED';
  return LABELS[e.type] ?? '';
}

export function tickerText(e: RaceEvent, entries: Entry[]): string | null {
  const code = (k: number) => entries[e.cars[k]].driver.code;
  switch (e.type) {
    case 'overtake':
      return `${code(0)} passes ${code(1)} for P${e.value}`;
    case 'contact':
      return e.note === 'punt' ? `${code(0)} punts ${code(1)}` : `${code(0)} and ${code(1)} touch`;
    case 'mistake':
      return `${code(0)} runs ${e.note?.includes('dirt') ? 'wide on the dirt' : 'wide'}`;
    case 'joker-in':
      return `${code(0)} takes the joker (lap ${e.value})`;
    case 'joker-out':
      return `${code(0)} rejoins P${e.value}`;
    case 'fastest-lap':
      return `${code(0)} ${e.value!.toFixed(3)}`;
    case 'finish':
      return e.value === 1 ? `${entries[e.cars[0]].driver.name} wins!` : `${code(0)} P${e.value}`;
    case 'penalty':
      return `${code(0)} +${e.value} s (${e.note})`;
    case 'lights-out':
      return 'Lights out!';
    case 'lead':
      return `${code(0)} takes the lead${e.note === 'joker' ? ' through the joker' : ''}`;
    case 'spin':
      return e.cars.length > 1 ? `${code(0)} spun round by ${code(1)}` : `${code(0)} spins ${e.note ?? ''}`.trim();
    case 'failure':
      return e.note === 'puncture' ? `${code(0)} has a puncture` : e.note === 'engine' ? `${code(0)} loses power` : `${code(0)} retires`;
    case 'landing':
      return `${code(0)} lands heavily`;
    case 'jump-start':
      return `${code(0)} jumps the start (+${e.value} s)`;
    case 'stall':
      return `${code(0)} stalls on the grid`;
    default:
      return null;
  }
}

export function bannerText(e: RaceEvent, entries: Entry[], laps: number): string | null {
  const code = (k: number) => entries[e.cars[k]].driver.code;
  switch (e.type) {
    case 'lights-out':
      return 'LIGHTS OUT';
    case 'joker-in':
      return `JOKER · ${code(0)}`;
    case 'contact':
      return (e.value ?? 0) > 2.5 ? `CONTACT · ${code(0)} / ${code(1)}` : null;
    case 'spin':
      return `SPIN · ${code(0)}`;
    case 'failure':
      return `${eventLabel(e)} · ${code(0)}`;
    case 'jump-start':
      return `JUMP START · ${code(0)}`;
    case 'stall':
      return `STALL · ${code(0)}`;
    case 'lead':
      return `NEW LEADER · ${code(0)}`;
    case 'fastest-lap':
      return `FASTEST LAP · ${code(0)} ${e.value!.toFixed(3)}`;
    case 'finish':
      return e.value === 1 ? `${entries[e.cars[0]].driver.name.toUpperCase()} WINS` : null;
    case 'lap':
      return e.value === laps ? 'FINAL LAP' : null;
    default:
      return null;
  }
}
