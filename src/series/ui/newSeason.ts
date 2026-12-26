/** new-season.html: pick a team and start. With ?slot=1 it picks the team for the off-season after the season in that slot. */
import './series.css';
import { badgeUrl } from './badges';
import { carLabel, carOf } from '../../sim/cars';
import { DRIVERS, TEAMS } from '../../sim/field';
import type { TeamDef } from '../../sim/types';
import { trackDef, trackName } from '../../track/tracks';
import { REGIONS, regionOfTeam, roundsIn } from '../regions';
import { seasonTeam } from '../season';
import { isComplete, yearOf } from '../career';
import { startsAs, type Wealth } from '../money';
import { listSlots, readSlot, startSeason, writeSlot } from '../saves';
import { winterAfter } from '../winter';
import { ratingBars } from './callsView';
import type { CarView } from './carView';
import { carPicture } from './carPictures';
import { backdrop, button, h, logo, plainTopbar, title } from './dom';
import { credits } from './money';
import { applyTheme } from './theme';

const root = document.getElementById('app')!;

const slot = Number(new URLSearchParams(location.search).get('slot'));
const found = slot ? readSlot(slot) : null;
/** The season that has just ended, if this page is for the one after it. Once its off-season has started, the team stays. */
const before = found?.status === 'ok' && isComplete(found.season) && !found.season.offSeason?.steps.length ? found.season : null;
const winter = before ? winterAfter(before) : null;
const field = winter?.drivers ?? DRIVERS;
const START: Record<Wealth, string> = { rich: 'Big budget', middle: 'Medium budget', poor: 'Small budget' };
const moneyOf = (t: TeamDef) => (winter ? credits([before!, ...before!.others!].find((r) => r.money![t.id] !== undefined)!.money![t.id]) : START[startsAs(t.id)]);
const driversOf = (t: TeamDef) => field.filter((d) => d.team === t.id);
const seasons = before ? [before, ...before.others!] : [];
const teams = TEAMS.filter((t) => driversOf(t).length > 0).map((t) => {
  const s = seasons.find((r) => r.teams.some((x) => x.id === t.id));
  return s ? seasonTeam(s, t.id) : t;
});
const pace = (t: TeamDef) => Math.round(driversOf(t).reduce((a, d) => a + d.ratings.pace, 0) / driversOf(t).length);

let team = teams.find((t) => t.id === before?.teamId) ?? teams.find((t) => REGIONS[0].teams.includes(t.id))!;
let shownDriver = 0;
let car: CarView | null = null;

const canvas = h('canvas', { class: 'car', 'aria-label': 'The selected car' });
const detail = h('div');
const cards = new Map(teams.map((t) => [t.id,
  h('button', { type: 'button', class: 'card team-card', onclick: () => pick(t) },
    h('span', { class: 'card-top' }, logo(t, 52), h('span', { class: 'two-lines' }, h('b', {}, t.name), h('small', {}, `Pace ${pace(t)} · ${moneyOf(t)}`)), carPicture(driversOf(t)[0], { cars: { [t.id]: t.car } })),
    h('span', { class: 'names' }, driversOf(t).map((d) => d.name).join(' · ')))]));
const tabs = REGIONS.map((r) => button(r.name, () => pick(teams.find((t) => r.teams.includes(t.id))!), 'tab'));
const regionInfo = h('p', { class: 'region-tracks' });
const grid = h('div', { class: 'team-grid' });

function pick(t: TeamDef, driver = 0) {
  team = t;
  shownDriver = driver;
  applyTheme(t);
  const region = regionOfTeam(t.id);
  if (regionInfo.dataset.region !== region.id) {
    regionInfo.dataset.region = region.id;
    REGIONS.forEach((r, i) => tabs[i].setAttribute('aria-pressed', String(r === region)));
    const rounds = roundsIn(region);
    regionInfo.replaceChildren(h('b', {}, `${region.teams.length} teams, ${rounds} rounds${rounds < region.tracks.length ? ` from these ${region.tracks.length} tracks` : ''}: `), region.tracks.map((id) => trackName(trackDef(id))).join(', '));
    grid.replaceChildren(...teams.filter((x) => region.teams.includes(x.id)).map((x) => cards.get(x.id)!));
  }
  teams.forEach((x) => cards.get(x.id)!.setAttribute('aria-pressed', String(x === t)));
  const badge = badgeUrl(carOf(t).make);
  const free = before !== null || listSlots().some((s) => s.status === 'empty');
  detail.replaceChildren(
    h('h2', { class: 'team-name' }, logo(t, 72), t.name),
    h('p', { class: 'team-car' }, ...(badge ? [h('img', { src: badge, alt: '' })] : []), `Runs the ${carLabel(carOf(t))}`),
    h('div', { class: 'driver-tabs' }, driversOf(t).map((d, i) =>
      button(`${d.number} ${d.name}`, () => pick(t, i), 'tab', { 'aria-pressed': String(i === shownDriver) }))),
    h('p', { class: 'nationality' }, [driversOf(t)[shownDriver].nationality, driversOf(t)[shownDriver].age ? `${driversOf(t)[shownDriver].age} years` : null].filter(Boolean).join(' · ')),
    ratingBars(driversOf(t)[shownDriver].ratings),
    free ? button(before ? 'Start the off-season' : 'Start season', begin, 'primary wide-btn')
      : h('p', { class: 'problem' }, 'All save slots are in use. ', h('a', { href: './index.html' }, 'Delete one on the main menu'), ' first.'));
  void car?.show(driversOf(t)[shownDriver], t);
}

function begin() {
  if (before) {
    try {
      writeSlot(slot, { ...before, offSeason: { team: team.id, steps: [] } });
    } catch (err) {
      console.error(err);
      detail.append(h('p', { class: 'problem' }, 'The off-season could not be saved. Free some storage or delete an old save, then try again.'));
      return;
    }
    location.href = `./season.html?slot=${slot}#offseason`;
    return;
  }
  const free = listSlots().find((s) => s.status === 'empty');
  if (!free) return pick(team, shownDriver);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  try {
    startSeason(free.slot, { seed, teamId: team.id, region: regionOfTeam(team.id).id });
  } catch {
    detail.append(h('p', { class: 'problem' }, 'The browser would not save the season. Check that this site may store data.'));
    return;
  }
  location.href = `./season.html?slot=${free.slot}`;
}

document.body.prepend(backdrop());
root.append(
  plainTopbar(before ? `Season ${yearOf(before) + 1}` : 'New season'),
  h('main', {}, h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, before ? `Season ${yearOf(before) + 1}` : 'New season'), title('Pick your team'), h('p', {}, 'Each team races in its own region’s championship. The cars look and sound different but drive the same. The drivers and your calls make the difference.'))),
    h('div', { class: 'picker' }, h('div', {}, h('div', { class: 'tabs', role: 'group', 'aria-label': 'Region' }, tabs), regionInfo, grid), h('aside', { class: 'panel team-detail' }, canvas, detail))));
pick(team);

// three.js is big, so the page is usable before the car arrives.
void import('./carView').then(async ({ createCarView }) => {
  car = await createCarView(canvas);
  if (car) await car.show(driversOf(team)[shownDriver], team);
  else canvas.remove();
}).catch((err) => {
  console.warn('no car preview', err);
  canvas.remove();
});
