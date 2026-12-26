/** A race's starting grid from above: every car in its box, in its own livery. */
import type { TrackDef } from '../../track/trackTypes';
import type { RacePlan } from '../format';
import { playerDrivers, seasonDriver, seasonTeam, type SeasonRecord } from '../season';
import { carPicture } from './carPictures';
import { h, logo } from './dom';

/** `liveries` has the one-offs of the event, by driver id. */
export function startingGrid(s: SeasonRecord, race: RacePlan, track: TrackDef, liveries: Record<string, string> = {}): HTMLElement {
  if (!race.grid) return h('p', { class: 'grid-tbd' }, `${race.size} cars`, h('small', {}, 'Grid to be decided'));
  const mine = new Set(playerDrivers(s));
  const { perRow, poleSide } = track.grid;
  return h('ol', { class: 'start-grid', style: `--per-row: ${perRow}`, 'aria-label': `Starting grid, ${race.name}` }, race.grid.map((id, i) => {
    const d = seasonDriver(s, id);
    const team = seasonTeam(s, d.team);
    const col = i % perRow;
    // Same side for pole and same stagger as on the real grid.
    const place = `grid-area: ${Math.floor(i / perRow) + 1} / ${poleSide === 'right' ? perRow - col : col + 1}; --back: ${col}`;
    return h('li', { class: mine.has(id) ? 'mine' : '', style: place, title: `P${i + 1} · ${d.number} ${d.name} · ${team.name}` },
      h('i', { class: 'box' }), carPicture(d, { view: 'top', oneOff: liveries[id], cars: s.cars }),
      h('span', { class: 'who' }, h('b', { class: 'place' }, i + 1), logo(team, 18), h('span', { class: 'code' }, d.code), h('span', { class: 'full' }, d.name)));
  }));
}
