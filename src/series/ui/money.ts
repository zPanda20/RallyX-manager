/** How the manager screens write money and contracts. */
import { type OilType } from 'race-manager-3d-engine/market';
import { yearOf } from '../career';
import type { Accounts, Contract } from '../money';
import type { SeasonRecord } from '../season';
import { h } from './dom';

/** Without needless decimals: "8", "8.3", "−12". */
export const amount = (v: number): string => `${v < 0 ? '−' : ''}${Math.round(Math.abs(v) * 10) / 10}`;

export const credits = (v: number): string => `${amount(v)} credit${Math.abs(v) === 1 ? '' : 's'}`;

/** What each type of oil partner is good for. RallyX has only these two. */
export const OIL_NAMES: Partial<Record<OilType, string>> = {
  endurance: 'Engines and cars fail less often',
  budget: 'Pays the most',
};

/** "this year", or "season 4". */
export const until = (s: SeasonRecord, year: number): string => (year === yearOf(s) ? 'the end of this year' : `season ${year}`);

/** A contract in one line. `s` is the career's season, not its World Championship. */
export function contractLine(s: SeasonRecord, c: Contract): HTMLElement {
  const ends = c.until === yearOf(s);
  const status = c.status === 'lead' ? ', as lead driver' : c.status === 'support' ? ', in support' : '';
  return h('p', { class: `contract ${ends ? 'ends' : ''}` }, h('span', {}, `${ends ? 'Contract ends this year' : `Contract until season ${c.until}`}${status}`), h('b', {}, c.maker ? `Paid by ${c.maker}` : `${amount(c.salary)} a year`));
}

/** A winter's money: where it comes from and goes to. */
export function accountsList(a: Accounts): HTMLElement {
  const line = (label: string, value: number, cls = '') => h('li', { class: cls }, h('span', {}, label), h('b', { class: 'sum' }, amount(value)));
  const some = (label: string, value: number) => (value ? line(label, value) : null);
  return h('ul', {}, line('In the bank before', a.before), line('Prize money', a.prize), some('For drivers in the World Championship', a.world), line('Oil partner', a.oil), some('Brought by drivers', a.backing),
    line('Cars', -a.car), line('Drivers', -a.salaries), line('Left', a.after, 'total'));
}
