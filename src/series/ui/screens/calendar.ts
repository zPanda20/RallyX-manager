/** The season's rounds, each with its track, weather and winner. */
import { TRACKS, trackDef, trackName } from '../../../track/tracks';
import { roundUnderWay } from '../../others';
import { regionById } from '../../regions';
import { championshipName, seasonState, type SeasonRecord } from '../../season';
import { button, h, title, weatherChip } from '../dom';
import { placedDriver } from '../tables';
import { trackFacts, trackOutline, trackPicture } from '../trackArt';
import { regionTabs, seasonOf } from './regions';
import type { SeasonUi } from './ui';

export function calendarScreen(ui: SeasonUi, region?: string): HTMLElement {
  const s = seasonOf(ui, region);
  const st = s === ui.season ? ui.st : seasonState(s);
  const own = s === ui.season;
  const racing = own ? st.current : (roundUnderWay(ui.season, s)?.index ?? null);
  return h('main', {},
    h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, championshipName(s) ?? 'Season'), title('Calendar'), h('p', {}, `${s.calendar.length} rounds. The weather is known in advance.`))),
    regionTabs(ui, 'calendar', s),
    h('ol', { class: 'rounds' }, s.calendar.map((c, i) => {
      const def = trackDef(c.trackId);
      const winner = st.events[i]?.classification?.[0];
      const picture = trackPicture(def);
      return h('li', { class: `round-card ${i === racing ? 'now' : ''} ${winner ? 'done' : ''}`, style: picture ? `--picture: url("${picture}")` : undefined },
        h('div', { class: 'round-top' }, h('span', { class: 'kicker' }, `Round ${i + 1}`), h('span', { class: 'chip' }, winner ? 'Finished' : i === racing ? 'Under way' : 'To come')),
        trackOutline(def),
        h('div', { class: 'round-text' }, h('h2', {}, trackName(def)), h('p', { class: 'conditions' }, weatherChip(c.weather), trackFacts(def)),
          winner ? placedDriver(s, winner.driverId, 1, s.events[i].liveries?.[winner.driverId]) : null),
        own && i < s.events.length ? button(winner ? 'Results' : 'Go to the race weekend', () => ui.showEvent(i), winner ? 'small' : 'small primary') : null);
    })),
    sittingOut(s));
}

function sittingOut(s: SeasonRecord): HTMLElement | null {
  if (s.region === undefined || s.level === 'world') return null;
  const out = regionById(s.region).tracks.filter((id) => !s.calendar.some((c) => c.trackId === id) && TRACKS.some((t) => t.id === id));
  return out.length ? h('p', { class: 'muted note' }, `Sitting out this season: ${out.map((id) => trackName(trackDef(id))).join(' and ')}. They are back next season.`) : null;
}
