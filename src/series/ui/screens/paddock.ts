/** Every team of a championship. Each opens its own page. */
import { carLabel, carOf } from '../../../sim/cars';
import { championshipName, racing, seasonDriver, seasonState, seasonTeam } from '../../season';
import { carPicture } from '../carPictures';
import { h, logo, ordinal, title } from '../dom';
import { credits } from '../money';
import { regionTabs, seasonOf } from './regions';
import type { SeasonUi } from './ui';

export function paddockScreen(ui: SeasonUi, region?: string): HTMLElement {
  const s = seasonOf(ui, region);
  const st = s === ui.season ? ui.st : seasonState(s);
  return h('main', {},
    h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, championshipName(s) ?? 'Season'), title('Paddock'), h('p', {}, `${st.teams.length} teams in the order of the championship. Pick one to see its garage and drivers.`))),
    regionTabs(ui, 'paddock', s),
    h('div', { class: 'paddock' }, st.teams.map((x) => {
      const team = seasonTeam(s, x.id);
      const drivers = racing(s).filter((d) => d.team === x.id).map((d) => seasonDriver(s, d.id)).sort((a, b) => a.seat - b.seat);
      return h('a', { class: `card ${x.id === s.teamId ? 'mine' : ''}`, href: x.id === s.teamId ? '#garage' : `#team/${x.id}` },
        h('span', { class: 'card-top' }, logo(team, 56), h('span', { class: 'two-lines' }, h('b', {}, team.name), h('small', {}, carLabel(carOf(team)))), carPicture(drivers[0], { cars: s.cars })),
        h('span', { class: 'names' }, drivers.map((d) => d.name).join(' · ')),
        h('span', { class: 'tags' },
          h('span', { class: 'tag' }, x.points ? `${ordinal(x.position)} · ${x.points} points` : 'No points yet'),
          s.money ? h('span', { class: 'tag quiet' }, `${credits(s.money[x.id])} in the bank`) : null));
    })));
}
