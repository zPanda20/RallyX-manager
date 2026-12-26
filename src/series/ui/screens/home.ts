/** The team's office: what's next, how the team stands and the news from the other regions. */
import { isComplete, yearOf } from '../../career';
import { trackDef, trackName } from '../../../track/tracks';
import { roundUnderWay } from '../../others';
import { championshipName, entryChoice, eventName, seasonDriver, seasonState, seasonTeam, type SeasonRecord } from '../../season';
import { driverSeason } from '../../stats';
import { placesPerRegion, qualifiers } from '../../world';
import { carPicture } from '../carPictures';
import { button, h, logo, ordinal, title, weatherChip } from '../dom';
import { driverCell, placedDriver } from '../tables';
import { trackFacts, trackOutline, trackPicture } from '../trackArt';
import { newsPanel, seatsPanel } from './news';
import { transfersPanel } from './offSeason';
import { pastPanel } from './review';
import type { SeasonUi } from './ui';

export function homeScreen(ui: SeasonUi): HTMLElement {
  return h('main', {}, hero(ui), worldPanel(ui), seatsPanel(ui), entryPanel(ui),
    h('div', { class: 'home-columns' }, ui.season.teamId === null ? null : teamPanel(ui), topPanel(ui), lastRound(ui)),
    newsPanel(ui), transfersPanel(ui), othersPanel(ui), pastPanel(ui.saved));
}

/** " · Season 2". A first season doesn't say it. */
const seasonNo = (s: SeasonRecord): string => (yearOf(s) > 1 ? ` · Season ${yearOf(s)}` : '');

function hero(ui: SeasonUi): HTMLElement {
  const { season, st, mine } = ui;
  const index = st.current ?? season.events.length - 1;
  const { trackId, weather } = season.calendar[index];
  const def = trackDef(trackId);
  const e = st.events[index];
  const next = e.nextRace;
  const open = () => { ui.showEvent(index); };
  const picture = trackPicture(def);
  const over = st.current === null;
  const champion = seasonDriver(season, st.drivers[0].id);
  return h('section', { class: 'hero', style: picture ? `--picture: url("${picture}")` : undefined },
    h('div', { class: 'hero-text' },
      h('p', { class: 'kicker' }, over ? `${championshipName(season) ?? 'Season'}${seasonNo(ui.saved)} · final result` : `${season.calendar.length > 1 ? `Round ${index + 1} of ${season.calendar.length} · ` : ''}${championshipName(season) ?? 'Next event'}${seasonNo(ui.saved)}`),
      title(over ? `${champion.name} is champion` : trackName(def)),
      over ? h('p', {}, `Teams’ champion: ${seasonTeam(season, st.teams[0].id).name}.`)
        : [h('p', { class: 'conditions' }, weatherChip(weather), trackFacts(def)),
          next ? h('p', {}, h('b', {}, `Next: ${next.name}`), ui.isMine(next) ? ` with ${next.grid!.filter((id) => mine.has(id)).map((id) => seasonDriver(season, id).name).join(' and ')}` : ` · ${next.size} cars`) : null],
      h('div', { class: 'hero-actions' },
        next && ui.isMine(next) ? button('Set calls and race', () => ui.openCalls(next), 'primary') : null,
        button(over ? 'Look back at the last round' : 'Go to the race weekend', open, next && ui.isMine(next) ? '' : 'primary'))),
    h('div', { class: 'hero-track' }, over ? carPicture(champion, { cars: season.cars }) : trackOutline(def)),
    over ? null : h('ol', { class: 'steps', 'aria-label': 'Stages of this round' }, e.stages.map((x) =>
      h('li', { class: x.done ? 'done' : x.races.some((r) => r.id === next?.id) ? 'now' : '' }, x.name))));
}

function teamPanel(ui: SeasonUi): HTMLElement {
  const { season, st, mine } = ui;
  const team = seasonTeam(season, season.teamId!);
  const place = st.teams.find((t) => t.id === team.id);
  const entered = new Set(season.events[season.events.length - 1].seeding);
  return h('section', { class: 'panel' },
    h('header', { class: 'panel-head' }, logo(team, 52), h('div', {}, h('h2', {}, team.name),
      h('p', {}, !place ? 'Not in this championship' : place.points ? `${ordinal(place.position)} of ${st.teams.length} teams · ${place.points} points` : 'No points yet')),
      h('a', { class: 'btn small', href: '#garage' }, 'Garage')),
    h('div', { class: 'my-drivers' }, [...mine].map((id) => {
      const d = seasonDriver(season, id);
      const x = driverSeason(st, id);
      return h('div', {}, carPicture(d, { oneOff: season.events[season.events.length - 1].liveries?.[id], cars: season.cars }),
        h('div', {}, h('b', {}, d.name), h('small', {}, x.points ? `${ordinal(x.position)} · ${x.points} points` : 'No points yet')),
        st.current === null ? null : h('span', { class: `chip ${entered.has(id) ? 'on' : ''}` }, entered.has(id) ? 'Racing' : 'Not entered'));
    })),
    mine.size ? null : h('p', { class: 'empty' }, 'None of your drivers qualified for this championship.'));
}

function topPanel(ui: SeasonUi): HTMLElement {
  const { season, st } = ui;
  const scored = st.drivers.filter((d) => d.points > 0).slice(0, 6);
  return h('section', { class: 'panel' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, season.calendar.length > 1 ? 'Championship' : 'Points'), h('p', {}, `After ${st.events.filter((e) => e.classification).length} of ${season.calendar.length} round${season.calendar.length === 1 ? '' : 's'}`)),
      h('a', { class: 'btn small', href: '#standings' }, 'Standings')),
    scored.length ? h('ol', { class: 'top-list' }, scored.map((d) => h('li', { class: ui.mine.has(d.id) ? 'mine' : '' }, h('b', {}, d.position), placedDriver(season, d.id, d.position), h('b', {}, d.points))))
      : h('p', { class: 'empty' }, 'Nobody has points yet. The top 25 of every round score.'));
}

function lastRound(ui: SeasonUi): HTMLElement | null {
  const { season, st } = ui;
  const last = st.events.filter((e) => e.classification).length - 1;
  const next = season.calendar.slice(season.events.length);
  if (last < 0 && !next.length) return null;
  return h('section', { class: 'panel' },
    ...(last >= 0 ? [
      h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Last round'), h('p', {}, eventName(season, last))), button('Result', () => ui.showEvent(last), 'small')),
      h('ol', { class: 'top-list' }, st.events[last].classification!.slice(0, 3).map((c) =>
        h('li', { class: ui.mine.has(c.driverId) ? 'mine' : '' }, h('b', {}, c.position), placedDriver(season, c.driverId, c.position, season.events[last].liveries?.[c.driverId]), h('b', {}, `+${c.points}`)))),
    ] : []),
    ...(next.length ? [
      h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Coming up')), h('a', { class: 'btn small', href: '#calendar' }, 'Calendar')),
      h('ol', { class: 'coming' }, next.slice(0, last >= 0 ? 2 : 5).map((c, i) => h('li', {}, trackOutline(trackDef(c.trackId)), h('span', {}, h('b', {}, trackName(trackDef(c.trackId))), h('small', {}, `Round ${season.events.length + i + 1}`)), weatherChip(c.weather)))),
    ] : []));
}

/** Before the first race: who of the player's team got in, and the cars they may add. */
export function entryPanel(ui: SeasonUi, shown = ui.st.current ?? -1): HTMLElement | null {
  const { season, st, mine } = ui;
  const e = st.events[shown];
  if (!e || !mine.size || !e.stages.length || e.stages[0].races.some((r) => r.result)) return null;
  const entered = season.events[shown].seeding.filter((id) => mine.has(id));
  const choice = shown === season.events.length - 1 ? entryChoice(season) : null;
  return h('section', { class: `panel entry ${choice?.places ? 'needs' : ''}` },
    h('div', {},
      h('h2', {}, `Your cars in this event: ${entered.length} of ${mine.size}`),
      h('p', {}, choice?.places ? `You can add ${choice.places === 1 ? 'one more car' : `up to ${choice.places} cars`}. Each takes a place from the random draw.` : `${season.events[shown].seeding.length} cars are entered.`),
      entered.length ? h('div', { class: 'names' }, entered.map((id) => driverCell(season, id))) : null),
    choice?.places ? h('div', { class: 'add' }, choice.canAdd.map((id) => button(`Add ${seasonDriver(season, id).name}`, () => ui.addCar(id)))) : null);
}

/** The way from the regional season to the World Championship, and back. */
export function worldPanel(ui: SeasonUi): HTMLElement | null {
  const { season, saved, st, mine, slot } = ui;
  const card = (heading: string, text: string, ...more: HTMLElement[]) =>
    h('section', { class: 'panel entry', id: 'world' }, h('div', {}, h('h2', {}, heading), h('p', {}, text)), more.length ? h('div', { class: 'add' }, more) : null);
  const review = isComplete(saved) ? [h('a', { class: 'btn primary', href: '#review' }, `Season review and season ${yearOf(saved) + 1}`)] : [];
  if (season.level === 'world') {
    return card(st.current === null ? 'The season is complete' : `The best ${placesPerRegion(saved)} drivers of each region`,
      st.current === null ? 'See who won, who retires and who comes in, then start the next season.' : 'One round in each region. Everyone starts on zero points and races in every round.',
      h('a', { class: 'btn', href: `./season.html?slot=${slot}&show=region` }, `Look back at the ${championshipName(saved)}`), ...review);
  }
  if (season.region === undefined || st.current !== null) return null;
  if (season.world) {
    const now = seasonState(season.world);
    return card('World Championship', now.current === null ? `${seasonDriver(season.world, now.drivers[0].id).name} is world champion.` : `${eventName(season.world, now.current)} is under way.`,
      h('a', { class: review.length ? 'btn' : 'btn primary', href: `./season.html?slot=${slot}` }, 'Go to the World Championship'), ...review);
  }
  const through = qualifiers(season);
  if (!through) return card('World Championship', 'It starts as soon as the other regions finish their last round. Keep this page open.');
  const ours = through.flatMap((q) => q.drivers).filter((id) => mine.has(id));
  const text = !mine.size ? `The top ${placesPerRegion(season)} of each region are through to three more rounds, one per region.`
    : ours.length ? `${ours.length === 1 ? 'One of your drivers is' : `${ours.length} of your drivers are`} through to three more rounds, one per region.`
    : `None of your drivers made the top ${placesPerRegion(season)}, but you can still follow it.`;
  return h('section', { class: 'panel entry needs', id: 'world' },
    h('div', {}, h('h2', {}, 'World Championship'), h('p', {}, text), ours.length ? h('div', { class: 'names' }, ours.map((id) => driverCell(season, id))) : null),
    h('div', { class: 'add' }, button('Sim through it', () => ui.beginWorld(true)), button(ours.length ? 'Race in it' : 'Watch it', () => ui.beginWorld(false), 'primary')));
}

/** What the other regions are up to. */
function othersPanel({ season }: SeasonUi): HTMLElement | null {
  if (!season.others) return null;
  return h('section', { class: 'others', 'aria-label': 'The other regions' }, season.others.map((o) =>
    h('div', { class: 'panel' },
      h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, championshipName(o))), h('a', { class: 'btn small', href: `#standings/${o.region}`, 'aria-label': `${championshipName(o)} standings` }, 'Standings')),
      h('div', { class: 'news', id: `region-${o.region}` }, othersNews(season, o)))));
}

export function othersNews(season: SeasonRecord, o: SeasonRecord): HTMLElement[] {
  const st = seasonState(o);
  const last = st.events.filter((x) => x.classification).length - 1;
  const now = roundUnderWay(season, o);
  const over = st.current === null;
  return [
    ...(last >= 0 ? [
      h('p', {}, driverCell(o, st.events[last].classification![0].driverId), ` won ${eventName(o, last)}`),
      h('p', {}, driverCell(o, st.drivers[0].id), over ? ` is champion with ${st.drivers[0].points} points` : ` leads with ${st.drivers[0].points} points`),
    ] : []),
    ...(now ? [h('p', { class: 'muted' }, `${eventName(o, now.index)} is being raced: ${now.done} of ${now.races} races done`)] : []),
  ];
}
