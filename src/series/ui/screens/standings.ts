/** The championships: drivers, teams and manufacturers. */
import { championshipName, seasonState } from '../../season';
import { button, h, title } from '../dom';
import { MAKERS_NOTE, standingsTable, type StandingsKind } from '../tables';
import { regionTabs, seasonOf } from './regions';
import type { SeasonUi } from './ui';

const KINDS: [StandingsKind, string][] = [['drivers', 'Drivers'], ['teams', 'Teams'], ['makers', 'Manufacturers']];
let kind: StandingsKind = 'drivers';

export function standingsScreen(ui: SeasonUi, region?: string): HTMLElement {
  const s = seasonOf(ui, region);
  const st = s === ui.season ? ui.st : seasonState(s);
  const done = st.events.filter((e) => e.classification).length;
  return h('main', {},
    h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, championshipName(s) ?? 'Season'), title('Standings'),
      h('p', {}, `After ${done} of ${s.calendar.length} rounds. ${kind === 'makers' ? MAKERS_NOTE : ''}`)),
      h('span', { class: 'spacer' }),
      h('div', { class: 'segs', role: 'group', 'aria-label': 'Championship' }, KINDS.map(([k, label]) => button(label, () => { kind = k; ui.render(); }, 'seg', { 'aria-pressed': String(k === kind) })))),
    regionTabs(ui, 'standings', s),
    h('section', { class: 'panel scroll' }, standingsTable(s, st, kind)));
}
