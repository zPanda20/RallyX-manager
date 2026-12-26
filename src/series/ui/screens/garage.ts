/** A team's garage: its cars in 3D, its drivers and how their season is going. The player's own team, or any other. */
import { carLabel, carOf } from '../../../sim/cars';
import { regionById } from '../../regions';
import type { TeamDef } from '../../../sim/types';
import { championshipName, eventName, racing, seasonDriver, seasonState, seasonTeam, seated, type SeasonRecord } from '../../season';
import { carPrice, isFactory, oilPartner, oilPays, prizeFor, richPlace } from '../../money';
import { paidBy } from '../../offSeason';
import { driverSeason } from '../../stats';
import { ratingBars } from '../callsView';
import { carPicture } from '../carPictures';
import type { GarageView } from '../garageView';
import { liveryPicker } from '../liveryPicker';
import { badgeUrl } from '../badges';
import { button, h, logo, ordinal, title } from '../dom';
import { amount, contractLine, OIL_NAMES, until } from '../money';
import { teamTheme } from '../theme';
import type { SeasonUi } from './ui';

/** The 3D garage that is open, so leaving the screen can close it. */
let open: { view: Promise<GarageView | null> } | null = null;
export function closeGarage() {
  void open?.view.then((v) => v?.dispose());
  open = null;
}

export function garageScreen(ui: SeasonUi, teamId: string | null): HTMLElement {
  closeGarage();
  const all = [ui.season, ...(ui.season.others ?? [])];
  const s = all.find((x) => x.drivers.some((d) => d.team === teamId)) ?? all.find((x) => x.teams.some((t) => t.id === teamId));
  if (!s || teamId === null) return h('main', {}, h('div', { class: 'bar' }, title('No such team')));
  const st = s === ui.season ? ui.st : seasonState(s);
  const team = seasonTeam(s, teamId);
  // In the World Championship only the drivers who qualified are in the season, but the garage has all four cars.
  const home = [ui.saved, ...(ui.saved.others ?? [])].find((x) => x.drivers.some((d) => d.team === teamId)) ?? s;
  const drivers = racing(home).filter((d) => d.team === teamId).map((d) => seasonDriver(home, d.id)).sort((a, b) => a.seat - b.seat);
  const inSeason = drivers.filter((d) => s.drivers.some((x) => x.id === d.id));
  const event = s.events[s.events.length - 1];
  const place = st.teams.find((t) => t.id === teamId);
  const own = teamId === ui.season.teamId;
  const badge = badgeUrl(carOf(team).make);
  const stats = inSeason.map((d) => driverSeason(st, d.id));
  const sum = (f: (x: (typeof stats)[number]) => number) => stats.reduce((a, x) => a + f(x), 0);
  const tile = (value: string | number, label: string) => h('div', { class: 'tile' }, h('b', {}, value), h('span', {}, label));

  const canvas = h('canvas', { 'aria-label': `The cars of ${team.name}` });
  const stage = h('div', { class: 'garage-stage' }, canvas, h('p', { class: 'garage-hint' }, 'Loading the cars…'));
  const cards = drivers.map((d, i) => driverCard(d.id, i));
  let focused: number | null = null;
  const focus = (i: number | null) => {
    focused = i;
    cards.forEach((c, k) => c.querySelector('.look')!.setAttribute('aria-pressed', String(k === i)));
    void view.then((v) => v?.focus(i));
  };
  const view = import('../garageView').then(async ({ createGarageView }) => {
    const v = await createGarageView(canvas, team, drivers.map((driver) => ({ driver, livery: event.liveries?.[driver.id] })), teamTheme(team), (i) => focus(i === focused ? null : i));
    stage.querySelector('.garage-hint')!.textContent = v ? 'Click a car for a closer look' : '';
    if (!v) stage.classList.add('flat');
    return v;
  }).catch((err) => {
    console.warn('no garage view', err);
    stage.classList.add('flat');
    return null;
  });
  open = { view };

  function driverCard(id: string, i: number): HTMLElement {
    const d = drivers[i];
    const x = s!.drivers.some((y) => y.id === id) ? driverSeason(st, id) : null;
    const oneOff = event.liveries?.[id];
    const injured = Object.entries(home.midSeason?.covers ?? {}).find(([, standIn]) => standIn === id)?.[0];
    const picture = h('span', {}, carPicture(d, { oneOff, cars: home.cars }));
    const picker = own && s === ui.season ? liveryPicker(s, id, (livery) => {
      picture.replaceChildren(carPicture(d, { oneOff: livery ?? undefined, cars: home.cars }));
      void view.then((v) => v?.wear(i, livery ?? undefined));
      if (focused !== i) focus(i);
      ui.setLivery(id, livery);
    }) : null;
    return h('article', { class: 'panel driver-card' },
      h('button', { type: 'button', class: 'look', onclick: () => focus(focused === i ? null : i), 'aria-pressed': 'false', 'aria-label': `Look at ${d.name}’s car` }, picture, h('span', { class: 'big-no' }, d.number)),
      h('h3', {}, d.name),
      h('p', { class: 'muted' }, [d.nationality, d.age ? `${d.age} years` : null].filter(Boolean).join(' · ')),
      oneOff && !picker ? h('p', { class: 'tag' }, 'One-off livery this round') : null,
      home.contracts?.[id] ? contractLine(ui.saved, home.contracts[id]) : null,
      injured ? h('p', { class: 'contract' }, `Stands in for ${seasonDriver(home, injured).name}, who is out injured`) : null,
      x ? h('div', { class: 'mini' }, tile(x.points ? ordinal(x.position) : '–', 'Place'), tile(x.points, 'Points'), tile(x.finals, 'Finals'), tile(x.best ? ordinal(x.best) : '–', 'Best'))
        : h('p', { class: 'muted' }, 'Did not qualify for this championship.'),
      x?.rounds.length ? h('ol', { class: 'form', 'aria-label': 'Results by round' }, x.rounds.map((r, k) =>
        h('li', { class: r?.reached === 'final' ? 'good' : '', title: `${eventName(s!, k)}: ${r ? ordinal(r.position) : 'not entered'}` }, h('small', {}, `R${k + 1}`), r ? r.position : '–'))) : null,
      picker,
      ratingBars(d.ratings));
  }

  return h('main', { class: 'garage' },
    h('div', { class: 'bar' }, logo(team, 104),
      h('div', {}, h('p', { class: 'kicker' }, own ? 'Team garage' : championshipName(s) ?? 'Paddock'), title(team.name),
        h('p', { class: 'team-car' }, badge ? h('img', { src: badge, alt: '' }) : null, `Runs the ${carLabel(carOf(team))}`)),
      h('span', { class: 'spacer' }),
      own ? null : button('Back to the paddock', () => ui.go(paddockOf(ui, s)))),
    stage,
    h('div', { class: 'tiles' },
      tile(place?.points ? ordinal(place.position) : '–', 'Teams’ championship'), tile(place?.points ?? 0, 'Points'), tile(place?.wins ?? 0, 'Wins'), tile(sum((x) => x.finals), 'Finals reached'), tile(sum((x) => x.starts), 'Starts')),
    home.money ? moneyPanel(ui.saved, home, team) : null,
    h('div', { class: 'driver-cards' }, cards));
}

/** What the team has, what it pays each season, and what its place in the region would bring in. */
function moneyPanel(saved: SeasonRecord, home: SeasonRecord, team: TeamDef): HTMLElement {
  const money = home.money!;
  const drivers = seated(home).filter((d) => d.team === team.id);
  const salaries = drivers.reduce((sum, d) => sum + paidBy(home.contracts![d.id]), 0);
  const { teams } = seasonState(home);
  const place = teams.find((t) => t.id === team.id)!;
  const { make } = carOf(team);
  const car = carPrice(team);
  const deal = home.oil![team.id];
  const partner = oilPartner(deal.partner);
  const line = (label: string, value: string, note: string) => h('li', {}, h('span', { class: 'two-lines' }, h('b', {}, label), h('small', {}, note)), h('b', { class: 'sum' }, value));
  return h('section', { class: 'panel money' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Money'), h('p', {}, 'In credits. Teams are paid, and pay, once a year in the winter.'))),
    h('ul', {},
      line('In the bank', amount(money[team.id]), `${ordinal(richPlace(money, team.id))} richest of ${teams.length} in ${regionById(home.region!).name}. Richer teams get into more events.`),
      line('Drivers', amount(Math.round(salaries * 10) / 10), 'Their salaries for a season'),
      line('Cars', amount(car), isFactory(team.id) ? `The factory team of ${make}: it pays nothing for its cars` : `What ${make} asks for a season`),
      line(deal.partner, amount(oilPays(partner, drivers.length)), `Oil partner until ${until(saved, deal.until)}. ${OIL_NAMES[partner.type]}`),
      line('Prize money', place.points ? amount(prizeFor(place.position, teams.length, drivers.length)) : '–', place.points ? `For ${ordinal(place.position)} place, if the season ended now` : 'Depends on the place in the teams’ championship')));
}

const paddockOf = (ui: SeasonUi, s: SeasonRecord) => (s === ui.season ? 'paddock' : `paddock/${s.region}`);
