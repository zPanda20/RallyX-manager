/** What the paddock talks about after each round, and what the player can do about their own drivers. */
import type { MarketDecision } from 'race-manager-3d-engine/market';
import { seatQuestions, withoutSeat, type MidSeason, type SeatQuestion } from '../../midSeason';
import { overall } from '../../money';
import { championshipName, eventName, seasonDriver, seasonTeam, type SeasonRecord } from '../../season';
import { h, logo, ordinal, title } from '../dom';
import { credits } from '../money';
import { regionTabs, seasonOf } from './regions';
import type { SeasonUi } from './ui';

type News = MidSeason['news'][number];
type Text = (string | HTMLElement)[];

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

/** Why a driver's seat is in danger. */
function why(s: SeasonRecord, { drivers, teams, facts }: News): Text {
  const team = seasonTeam(s, teams[0]).name;
  // Back from an injury, and the stand-in did better.
  if (facts.coverPosition) return [`${ordinal(Math.round(Number(facts.position)))} on average, against ${ordinal(Math.round(Number(facts.coverPosition)))} for the stand-in.`];
  if (facts.reason === 'results') return [`${ordinal(Math.round(Number(facts.position)))} on average in the last ${count(Number(facts.races), 'round')}, against ${ordinal(Math.round(Number(facts.matePosition)))} for the best teammate.`];
  if (facts.crashes) return [`${team}’s drivers have run into each other ${facts.crashes} times.`];
  if (facts.backersLeft) return [`${seasonDriver(s, drivers[0]).name}’s backers have pulled out.`];
  return [`${team} are short of money.`];
}

/** No driver is replaced after round 4 of 6, so later on a last chance is only pressure. */
const lastChance = (s: SeasonRecord, n: News): boolean => n.type === 'final-chance' && n.round! < s.calendar.length - 2;

function newsText(s: SeasonRecord, n: News): Text {
  const name = (id: string) => h('b', {}, seasonDriver(s, id).name);
  const [who, other] = n.drivers;
  const [team, from] = n.teams.map((id) => seasonTeam(s, id).name);
  const { facts } = n;
  switch (n.type) {
    case 'rumour':
      if (facts.reason === 'poached') return [`${team} want `, name(who), ` from ${from}.`];
      return [name(who), ` is under pressure at ${team}. `, ...why(s, n)];
    case 'warning':
    case 'final-chance': return !lastChance(s, n) ? [name(who), ` is under pressure at ${team}. `, ...why(s, n)] : ['Last chance for ', name(who), ` at ${team}. `, ...why(s, n)];
    case 'saved-seat': return facts.savedBy ? [`${team} give `, name(who), ' some more time.'] : [name(who), `’s ${ordinal(Number(facts.position))} place takes the pressure off at ${team}.`];
    case 'sacked': return [`${team} drop `, name(who), '. ', ...why(s, n)];
    case 'signed': return [`${team} sign `, name(who), ' for the rest of the season, in place of ', name(String(facts.replaces)), '.'];
    case 'poached': return [name(who), ` leaves ${from} for ${team}, who pay ${credits(Number(facts.buyout))} for it.`];
    case 'injured': return [name(who), ` is ruled out for ${count(Number(facts.rounds), 'round')} after a hard crash. `, name(other), ` stands in at ${team}.`];
    case 'returned': return [name(who), ` is back at ${team}.`];
    default: return [name(who), ` · ${team}`];
  }
}

const about = (s: SeasonRecord, n: News): boolean => s.teamId !== null && n.teams.includes(s.teamId);

/** The player's team first, then the biggest stories. */
const sorted = (s: SeasonRecord, news: News[]): News[] => [...news].sort((a, b) => Number(about(s, b)) - Number(about(s, a)) || b.importance - a.importance);

const newsList = (s: SeasonRecord, news: News[]): HTMLElement =>
  h('ul', { class: 'stories' }, news.map((n) => h('li', { class: about(s, n) ? 'mine' : '' }, logo(seasonTeam(s, n.teams[0]), 32), h('span', {}, ...newsText(s, n)))));

/** The news of the last round. */
export function newsPanel({ season: s, st }: SeasonUi): HTMLElement | null {
  const round = st.events.filter((e) => e.classification).length;
  const news = sorted(s, s.midSeason?.news.filter((n) => n.round === round) ?? []);
  if (!news.length) return null;
  return h('section', { class: 'panel' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Paddock news'), h('p', {}, `After ${eventName(s, round - 1)}`)), h('a', { class: 'btn small', href: '#news' }, 'All news')),
    newsList(s, news.slice(0, 6)));
}

/** #news, or #news/europe: the news of every round. */
export function newsScreen(ui: SeasonUi, region?: string): HTMLElement {
  const s = seasonOf(ui, region);
  const news = s.midSeason?.news ?? [];
  const rounds = [...new Set(news.map((n) => n.round!))].reverse();
  return h('main', {},
    h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, championshipName(s) ?? 'Season'), title('Paddock news'), h('p', {}, 'What the teams make of each round.'))),
    regionTabs(ui, 'news', s),
    rounds.length ? rounds.map((round) => h('section', { class: 'panel' }, h('header', { class: 'panel-head' }, h('h2', {}, `After ${eventName(s, round - 1)}`)), newsList(s, sorted(s, news.filter((n) => n.round === round)))))
      : h('p', { class: 'empty' }, 'No news yet. The first stories come after the first round.'));
}

// --- The player's own seats ------------------------------------------------------------------------

/** What the player can decide before the next round starts. */
export function seatsPanel(ui: SeasonUi): HTMLElement | null {
  const { season: s } = ui;
  const questions = seatQuestions(s);
  if (!questions.length) return null;
  return h('section', { class: 'panel seats' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Your seats'), h('p', {}, 'Decide before the next round starts. If you do nothing, your drivers keep their seats.'))),
    h('ul', { class: 'stories' }, questions.map((q) => seat(ui, q))));
}

function seat(ui: SeasonUi, q: SeatQuestion): HTMLElement {
  const { season: s } = ui;
  const free = new Map(withoutSeat(s).map((d) => [d.id, d]));
  const label = (id: string) => `${seasonDriverOr(s, free, id).name} · rating ${Math.round(overall(seasonDriverOr(s, free, id)))}`;
  const standIn = q.kind === 'injury' ? String(q.news.facts.cover) : null;
  const options = q.candidates.filter((id) => id !== standIn).sort((a, b) => overall(seasonDriverOr(s, free, b)) - overall(seasonDriverOr(s, free, a)));
  const select = h('select', {
    'aria-label': q.kind === 'injury' ? `Who stands in for ${seasonDriver(s, q.driver).name}` : `What to do with ${seasonDriver(s, q.driver).name}`,
    onchange: () => {
      const driver = select.value;
      ui.decideSeat(q.seat, driver ? ({ type: q.kind === 'injury' ? 'cover' : 'replace', seat: q.seat, driver } as MarketDecision) : null);
    },
  },
  h('option', { value: '', selected: q.chosen === null }, standIn ? `${label(standIn)} (the team’s pick)` : `Keep ${seasonDriver(s, q.driver).name}`),
  options.map((id) => h('option', { value: id, selected: q.chosen === id }, `${standIn ? '' : 'Sign '}${label(id)}`)));
  const { news } = q;
  return h('li', {}, h('span', { class: 'two-lines' },
    h('b', {}, standIn ? `${seasonDriver(s, q.driver).name} is out for ${count(Number(news.facts.rounds), 'round')}` : `${seasonDriver(s, q.driver).name} is ${lastChance(s, news) ? 'on a last chance' : 'under pressure'}`),
    h('small', {}, ...(standIn ? ['Somebody has to stand in.'] : why(s, news)))),
  h('span', { class: 'spacer' }),
  options.length ? select : h('span', { class: 'muted' }, q.closed ? 'Drivers can only be replaced after rounds 2 to 4, and only a few in a region.' : 'No free agent wants the seat.'));
}

const seasonDriverOr = (s: SeasonRecord, free: Map<string, ReturnType<typeof withoutSeat>[number]>, id: string) => free.get(id) ?? seasonDriver(s, id);
