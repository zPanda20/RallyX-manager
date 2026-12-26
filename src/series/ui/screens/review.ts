/** The season review: who won, what the winter brings, and the way to the next season. */
import { summary, yearOf } from '../../career';
import { regionById, regionOfTeam, REGIONS } from '../../regions';
import { playerDrivers, seasonTeam, type PastSeason, type SeasonRecord } from '../../season';
import { everyone, winterAfter } from '../../winter';
import type { DriverDef, DriverRatings, FreeAgentDef } from '../../../sim/types';
import type { Accounts } from '../../money';
import { button, h, logo, ordinal, title } from '../dom';
import { amount, credits } from '../money';
import { table } from '../tables';
import type { SeasonUi } from './ui';

const RATING_NAMES: Record<keyof DriverRatings, string> = {
  pace: 'Pace', racecraft: 'Racecraft', aggression: 'Aggression', consistency: 'Consistency', starts: 'Starts', gravel: 'Gravel', tarmac: 'Tarmac', jumps: 'Jumps',
};
const byPace = (a: { ratings: DriverRatings }, b: { ratings: DriverRatings }) => b.ratings.pace - a.ratings.pace;

export function reviewScreen(ui: SeasonUi): HTMLElement {
  const { saved: s } = ui;
  const year = yearOf(s);
  const past = summary(s);
  const winter = winterAfter(s);
  const before = new Map(everyone(s).map((d) => [d.id, d]));
  const nextDrivers = new Map(winter.drivers.map((d) => [d.id, d]));
  const team = s.teamId === null ? null : seasonTeam(s, s.teamId);
  const region = regionById(s.region!);
  const pool = new Map(winter.freeAgents.map((d) => [d.id, d]));

  const seat = (d: DriverDef) => h('span', { class: 'driver' }, logo(seasonTeam(s, d.team), 24), h('span', { class: 'no' }, d.number), h('span', { class: 'name' }, d.name));
  const leaving = winter.retired.filter((d): d is DriverDef => 'team' in d && regionOfTeam(d.team).id === region.id).sort(byPace);
  const arriving = winter.newcomers.map((id) => pool.get(id)!).filter((d) => d.region === region.id).sort(byPace);
  const elsewhere = winter.retired.length - winter.retired.filter((d) => ('team' in d ? regionOfTeam(d.team).id : d.region) === region.id).length;

  return h('main', {},
    h('div', { class: 'bar' }, h('div', {}, h('p', { class: 'kicker' }, `Season ${year}`), title('Season review'),
      h('p', {}, past.mine ? `${team!.name} finished ${ordinal(past.mine.position)} of ${region.teams.length} teams in ${region.name}, with ${past.mine.points} points.` : 'The champions, and what changes before the next season.'))),
    h('section', { class: 'panel entry needs' },
      h('div', {}, h('h2', {}, `Season ${year + 1}`), h('p', {}, 'The same drivers and teams carry on, one year older. The champions of this season are kept, but not its races.')),
      h('div', { class: 'add' },
        team ? h('a', { class: 'btn', href: `./new-season.html?slot=${ui.slot}` }, 'Take over another team') : null,
        button(team ? `Carry on with ${team.name}` : `Start season ${year + 1}`, ui.beginNext, 'primary'))),
    h('div', { class: 'home-columns' },
      h('section', { class: 'panel' }, h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Champions'))), championsList(s, past)),
      team ? h('div', { class: 'stack' }, ownPanel(s, before, nextDrivers, winter.signed), accountsPanel(winter.accounts[team.id])) : null),
    h('section', { class: 'panel scroll' },
      h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, `Retiring in ${region.name}`), h('p', {}, 'The best free agents take their seats.'))),
      leaving.length ? table([{ label: 'Driver' }, { label: 'Age', cls: 'num' }, { label: 'Replaced by' }, { label: 'Age', cls: 'num' }, { label: 'Pace', cls: 'num' }], leaving.map((d) => {
        const by = nextDrivers.get(winter.signed.find((x) => x.replaces === d.id)!.driver)!;
        return { mine: d.team === s.teamId, cells: [seat(d), d.age ?? '–', h('span', { class: 'two-lines' }, h('b', {}, by.name), h('small', {}, by.nationality)), by.age!, by.ratings.pace] };
      })) : h('p', { class: 'empty' }, 'Nobody with a seat is retiring this year.')),
    h('section', { class: 'panel scroll' },
      h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'New faces'), h('p', {}, 'Young drivers who join the free agents and wait for a seat.'))),
      arriving.length ? table([{ label: 'Driver' }, { label: 'From' }, { label: 'Age', cls: 'num' }, { label: 'Pace', cls: 'num' }, { label: 'Best at' }], arriving.map((d) => ({
        cells: [h('span', { class: 'driver' }, h('span', { class: 'no' }, d.number), h('span', { class: 'name' }, d.name)), d.nationality, d.age!, d.ratings.pace, strongest(d)],
      }))) : h('p', { class: 'empty' }, 'No newcomers in this region this year.'),
      elsewhere ? h('p', { class: 'muted note' }, `In the other two regions, ${elsewhere} driver${elsewhere === 1 ? ' retires' : 's retire'} too.`) : null));
}

function strongest(d: FreeAgentDef): string {
  const [key, value] = (Object.entries(d.ratings) as [keyof DriverRatings, number][]).filter(([k]) => k !== 'pace' && k !== 'aggression').sort((a, b) => b[1] - a[1])[0];
  return `${RATING_NAMES[key]} ${value}`;
}

/** What the winter does to the player's own drivers. */
function ownPanel(s: SeasonRecord, before: Map<string, DriverDef>, next: Map<string, DriverDef>, signed: { driver: string; replaces: string }[]): HTMLElement {
  return h('section', { class: 'panel' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Your drivers over the winter'), h('p', {}, 'Young drivers tend to learn, and older ones slowly fade.'))),
    h('ul', { class: 'winter' }, playerDrivers(s).map((id) => {
      const old = before.get(id)!;
      const now = next.get(id);
      const by = now ? null : next.get(signed.find((x) => x.replaces === id)!.driver)!;
      return h('li', {}, h('b', {}, old.name),
        now ? h('span', { class: 'changes' }, changes(old.ratings, now.ratings))
          : h('span', {}, `Retires at ${old.age}. ${by!.name} (${by!.nationality}, ${by!.age}) takes the seat.`));
    })));
}

/** Where the player's money comes from and goes to. */
function accountsPanel(a: Accounts): HTMLElement {
  const line = (label: string, value: number, cls = '') => h('li', { class: cls }, h('span', {}, label), h('b', { class: 'sum' }, amount(value)));
  return h('section', { class: 'panel money' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Your money'), h('p', {}, a.after < 0 ? `You start next season ${credits(-a.after)} short.` : `You start next season with ${credits(a.after)}.`))),
    h('ul', {}, line('In the bank', a.before), line('Prize money', a.prize), a.world ? line('For drivers in the World Championship', a.world) : null,
      line('Cars for next season', -a.car), line('Drivers for next season', -a.salaries), line('Left', a.after, 'total')));
}

function changes(old: DriverRatings, now: DriverRatings): HTMLElement[] | string {
  const moved = (Object.keys(RATING_NAMES) as (keyof DriverRatings)[]).filter((k) => now[k] !== old[k]);
  if (!moved.length) return 'No change';
  return moved.map((k) => {
    const by = now[k] - old[k];
    // More aggression isn't better or worse.
    return h('span', { class: `chip ${k === 'aggression' ? '' : by > 0 ? 'up' : 'down'}` }, `${RATING_NAMES[k]} ${by > 0 ? '+' : '−'}${Math.abs(by)}`);
  });
}

function championsList(s: SeasonRecord, past: PastSeason): HTMLElement {
  const row = (label: string, who: string, teamId: string) =>
    h('li', {}, logo(seasonTeam(s, teamId), 32), h('span', { class: 'two-lines' }, h('b', {}, who), h('small', {}, label)));
  return h('ul', { class: 'champions' },
    row('World champion', past.world.driver, past.world.team),
    past.regions.flatMap((r) => [row(`${regionById(r.region).name}, drivers`, r.driver, r.team), row(`${regionById(r.region).name}, teams`, seasonTeam(s, r.teams).name, r.teams)]));
}

/** The seasons before this one, the latest first. */
export function pastPanel(s: SeasonRecord): HTMLElement | null {
  if (!s.past?.length) return null;
  const who = (c: { driver: string; team: string }) => h('span', { class: 'driver' }, logo(seasonTeam(s, c.team), 24), h('span', { class: 'name' }, c.driver));
  const mine = s.past.some((p) => p.mine);
  return h('section', { class: 'panel scroll' },
    h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, 'Earlier seasons'))),
    table([{ label: 'Season', cls: 'pos' }, { label: 'World champion' }, ...REGIONS.map((r) => ({ label: r.name })), ...(mine ? [{ label: 'Your team' }] : [])],
      [...s.past].reverse().map((p) => ({
        cells: [p.year, who(p.world), ...REGIONS.map((r) => who(p.regions.find((x) => x.region === r.id)!)),
          ...(mine ? [p.mine ? h('span', { class: 'driver' }, logo(seasonTeam(s, p.mine.team), 24), h('span', { class: 'name' }, `${ordinal(p.mine.position)} in ${regionById(p.mine.region).name}`)) : '–'] : [])],
      }))));
}
