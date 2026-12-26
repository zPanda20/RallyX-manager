/** How the manager screens write money and contracts. */
import { yearOf } from '../career';
import type { Contract } from '../money';
import type { SeasonRecord } from '../season';
import { h } from './dom';

/** Without needless decimals: "8", "8.3", "−12". */
export const amount = (v: number): string => `${v < 0 ? '−' : ''}${Math.abs(v)}`;

export const credits = (v: number): string => `${amount(v)} credit${Math.abs(v) === 1 ? '' : 's'}`;

/** A contract in one line. `s` is the career's season, not its World Championship. */
export function contractLine(s: SeasonRecord, c: Contract): HTMLElement {
  const ends = c.until === yearOf(s);
  return h('p', { class: `contract ${ends ? 'ends' : ''}` }, h('span', {}, ends ? 'Contract ends this year' : `Contract until season ${c.until}`), h('b', {}, `${amount(c.salary)} a year`));
}
