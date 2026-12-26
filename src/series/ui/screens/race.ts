/** One race: the calls before it, and its result. */
import { trackDef } from '../../../track/tracks';
import { conditionsAt } from '../../conditions';
import { eventName, findRace } from '../../season';
import { callsCards } from '../callsView';
import { button, h, title, WEATHER_NOTE, weatherChip } from '../dom';
import { startingGrid } from '../startingGrid';
import { raceResultTable } from '../tables';
import { trackFacts } from '../trackArt';
import type { SeasonUi } from './ui';

export function callsScreen(ui: SeasonUi, raceId: string): HTMLElement {
  const { season } = ui;
  const { race, event } = findRace(season, raceId)!;
  const { trackId, weather } = season.calendar[event];
  const def = trackDef(trackId);
  const { liveries } = season.events[event];
  let grid = startingGrid(season, race, def, liveries);
  return h('main', {},
    h('div', { class: 'bar' },
      h('div', {}, h('p', { class: 'kicker' }, `${eventName(season, event)} · Pre-race calls`), title(race.name),
        h('p', {}, `${race.laps} laps · ${race.size} cars · ${trackFacts(def)}`), h('p', { class: 'conditions' }, weatherChip(weather), WEATHER_NOTE[weather])),
      h('span', { class: 'spacer' }),
      h('div', { class: 'bar-buttons' }, button('Back', () => ui.go('weekend')),
        button('Skip to result', () => ui.start(race, 'skip')),
        button('Watch race', () => ui.start(race, 'watch'), 'primary'))),
    h('div', { class: 'calls-columns' },
      h('section', { class: 'panel race' }, h('header', {}, h('h3', {}, 'Starting grid')), grid),
      callsCards(season, race, ui.calls, conditionsAt(trackId, weather), liveries, (id, livery) => {
        ui.setLivery(id, livery);
        const before = grid;
        grid = startingGrid(season, race, def, season.events[event].liveries);
        before.replaceWith(grid);
      })));
}

export function resultScreen(ui: SeasonUi, raceId: string): HTMLElement {
  const { season, st } = ui;
  const { race, event } = findRace(season, raceId)!;
  const next = st.events[event].nextRace;
  return h('main', {},
    h('div', { class: 'bar' },
      h('div', {}, h('p', { class: 'kicker' }, `${eventName(season, event)} · Result`), title(race.name)),
      h('span', { class: 'spacer' }),
      h('div', { class: 'bar-buttons' }, button(next ? 'Back to the event' : 'Event result', () => ui.showEvent(event), next ? '' : 'primary'),
        next ? button(ui.isMine(next) ? `Set calls: ${next.name}` : `Watch ${next.name}`, () => ui.start(next, 'watch'), 'primary') : null)),
    h('section', { class: 'panel scroll' }, raceResultTable(season, st.events[event], race, season.events[event].liveries)));
}
