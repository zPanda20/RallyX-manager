/** new-season.html: pick a team and start. */
import './series.css';
import { badgeUrl } from '../../car/carModels';
import { carLabel, carOf } from '../../sim/cars';
import { DRIVERS, TEAMS } from '../../sim/field';
import type { TeamDef } from '../../sim/types';
import { listSlots, writeSlot } from '../saves';
import { createSeason } from '../season';
import { ratingBars } from './callsView';
import type { CarView } from './carView';
import { button, h, logo } from './dom';

const root = document.getElementById('app')!;
const driversOf = (t: TeamDef) => DRIVERS.filter((d) => d.team === t.id);
const teams = TEAMS.filter((t) => driversOf(t).length > 0);
const pace = (t: TeamDef) => Math.round(driversOf(t).reduce((a, d) => a + d.ratings.pace, 0) / driversOf(t).length);

let team = teams[0];
let shownDriver = 0;
let car: CarView | null = null;

const canvas = h('canvas', { class: 'car', 'aria-label': 'The selected car' });
const detail = h('div');
const cards = teams.map((t) =>
  h('button', { type: 'button', class: 'team-card', style: `--a: ${t.colours[0]}; --b: ${t.colours[1]}`, onclick: () => pick(t) },
    h('span', { class: 'who' }, logo(t, 48), h('span', {}, h('b', {}, t.name), h('span', { class: 'pace' }, `Pace ${pace(t)}`))),
    h('span', {}, driversOf(t).map((d) => d.name).join(' · '))));

function pick(t: TeamDef, driver = 0) {
  team = t;
  shownDriver = driver;
  teams.forEach((x, i) => cards[i].setAttribute('aria-pressed', String(x === t)));
  const badge = badgeUrl(carOf(t).id);
  const free = listSlots().find((s) => s.status === 'empty');
  detail.replaceChildren(
    h('h2', { class: 'team-name' }, logo(t, 72), t.name),
    h('p', { class: 'team-car' }, ...(badge ? [h('img', { src: badge, alt: '' })] : []), `Runs the ${carLabel(carOf(t))}`),
    h('div', { class: 'driver-tabs' }, driversOf(t).map((d, i) =>
      button(`${d.number} ${d.name}`, () => pick(t, i), 'tab', { 'aria-pressed': String(i === shownDriver) }))),
    h('p', { class: 'nationality' }, driversOf(t)[shownDriver].nationality),
    ratingBars(driversOf(t)[shownDriver].ratings),
    free ? button('Start season', begin, 'primary wide-btn')
      : h('p', { class: 'problem' }, 'All save slots are in use. ', h('a', { href: './index.html' }, 'Delete one on the main menu'), ' first.'));
  void car?.show(driversOf(t)[shownDriver], t);
}

function begin() {
  const free = listSlots().find((s) => s.status === 'empty');
  if (!free) return pick(team, shownDriver);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  try {
    writeSlot(free.slot, createSeason({ seed, teamId: team.id }));
  } catch {
    detail.append(h('p', { class: 'problem' }, 'The browser would not save the season. Check that this site may store data.'));
    return;
  }
  location.href = `./season.html?slot=${free.slot}`;
}

root.append(
  h('header', { class: 'topbar' }, h('a', { class: 'brand', href: './index.html' }, 'Rallycross Manager'), h('div', { class: 'event-name' }, 'New season'), h('span', { class: 'spacer' }), h('a', { class: 'btn', href: './index.html' }, 'Menu')),
  h('main', {}, h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, 'New season'), h('h1', {}, 'Pick your team'), h('p', {}, 'The cars look and sound different but drive the same. The drivers and your calls make the difference.'))),
    h('div', { class: 'picker' }, h('div', { class: 'team-grid' }, cards), h('aside', { class: 'panel team-detail' }, canvas, detail))));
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
