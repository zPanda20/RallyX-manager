/** Picking a one-off livery for one of the player's cars, for the round under way. */
import { eventName, liveryChoice, seasonDriver, type SeasonRecord } from '../season';
import { carPicture } from './carPictures';
import { h } from './dom';

/** "monster-energy-zero-sugar" is "Zero Sugar". */
function liveryName(id: string, team: string): string {
  return id.slice(team.length + 1).split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

/** Null when the team has no one-offs or the season is over. `pick` gets null for the usual livery. */
export function liveryPicker(s: SeasonRecord, driverId: string, pick: (livery: string | null) => void): HTMLElement | null {
  const choice = liveryChoice(s);
  if (!choice) return null;
  const round = s.events.length - 1;
  if (!choice.drivers.includes(driverId)) return h('p', { class: 'muted' }, 'Not entered this round, so there is no livery to pick.');
  const d = seasonDriver(s, driverId);
  const now = s.events[round].liveries?.[driverId] ?? null;
  const options = [null, ...choice.liveries].map((id) => {
    const name = id ? liveryName(id, d.team) : 'Usual';
    const b = h('button', { type: 'button', 'aria-pressed': String(id === now), onclick: () => {
      options.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      pick(id);
    } }, carPicture(d, { oneOff: id ?? undefined, cars: s.cars }), h('span', {}, name));
    return b;
  });
  return h('div', { class: 'call livery-pick' }, h('h4', {}, 'Livery'),
    h('div', { class: 'livery-options', role: 'group', 'aria-label': `Livery for ${d.name}` }, options),
    h('p', { class: 'hint' }, `Just for ${eventName(s, round)}. It doesn’t change the racing.`));
}
