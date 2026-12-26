/** Result and standings tables, with cut lines. */
import { everyRaceScores, pointsFor, type PointsTable } from '../config';
import type { Classified, EventState, Knockout, RacePlan, RaceRow, Reached } from '../format';
import { playerDrivers, seasonDriver, seasonTeam, type SeasonRecord, type SeasonState, type Standing } from '../season';
import { placesPerRegion } from '../world';
import { badgeUrl } from './badges';
import { carPicture } from './carPictures';
import { h, logo, seconds } from './dom';
import { CARS_THAT_COUNT, makerStandings, makeOf, type MakerStanding } from '../manufacturers';

type Cell = Node | string | number;
interface Column { label: string; cls?: string }
interface Row { cells: Cell[]; mine?: boolean; cls?: string; /** Drawn above this row. */ cut?: string }

export function table(columns: Column[], rows: Row[]): HTMLTableElement {
  return h('table', {},
    h('thead', {}, h('tr', {}, columns.map((c) => h('th', { class: c.cls, scope: 'col' }, c.label)))),
    h('tbody', {}, rows.flatMap((r) => [
      r.cut ? h('tr', { class: 'cut' }, h('td', { colspan: columns.length }, h('span', {}, r.cut))) : null,
      h('tr', { class: `${r.mine ? 'mine ' : ''}${r.cls ?? ''}` }, r.cells.map((c, i) => h('td', { class: columns[i].cls }, c))),
    ]).filter((r) => r !== null)));
}

const NUM = 'num';
const POS: Column = { label: 'Pos', cls: 'pos' };
const MAKE: Column = { label: 'Manufacturer', cls: 'maker' };

/** Logo, number and name. The top 3 of a table also show their car. */
export function driverCell(s: SeasonRecord, id: string, full = true): HTMLElement {
  const d = seasonDriver(s, id);
  return h('span', { class: 'driver' }, logo(seasonTeam(s, d.team), 24), h('span', { class: 'no' }, d.number), full ? h('span', { class: 'name' }, d.name) : d.code);
}

/** How many at the top of a table show their car. */
const WITH_CAR = 3;

/** For a table: the logo with the car next to it for the top 3, and the usual line for everyone else. */
export function placedDriver(s: SeasonRecord, id: string, position: number, oneOff?: string): HTMLElement {
  if (position > WITH_CAR) return driverCell(s, id);
  const d = seasonDriver(s, id);
  const team = seasonTeam(s, d.team);
  return h('span', { class: 'driver big' }, logo(team, 48), carPicture(d, { oneOff, cars: s.cars }), h('span', { class: 'two-lines' }, h('span', { class: 'name' }, d.name), h('small', {}, `${d.number} · ${team.name}`)));
}

function placedTeam(s: SeasonRecord, st: SeasonState, id: string, position: number): HTMLElement {
  const t = seasonTeam(s, id);
  if (position > WITH_CAR) return teamCell(s, id);
  // The car of their best driver.
  const best = seasonDriver(s, st.drivers.find((d) => seasonDriver(s, d.id).team === id)!.id);
  return h('a', { class: 'driver big', href: `#team/${id}` }, logo(t, 48), carPicture(best, { cars: s.cars }), h('span', { class: 'two-lines' }, h('span', { class: 'name' }, t.name), h('small', {}, `Best: ${best.name}`)));
}

export function teamCell(s: SeasonRecord, id: string): HTMLElement {
  const t = seasonTeam(s, id);
  return h('a', { class: 'driver', href: `#team/${id}` }, logo(t, 28), h('span', { class: 'name' }, t.name));
}

/** The badge of a make, with its name. */
export function makeCell(make: string, size = 22): HTMLElement {
  return h('span', { class: 'make' }, badge(make, size), make);
}

function badge(make: string, size: number): HTMLElement | null {
  const url = badgeUrl(make);
  return url ? h('img', { class: 'badge', src: url, alt: '', style: `width: ${size * 1.3}px; height: ${size}px` }) : null;
}

/** The first row below position `after` gets the line, if there is one. */
const cutAfter = (after: number, position: number, label: string) => (position === after + 1 ? label : undefined);

const KNOCKOUTS: [Knockout, string][] = [['quarter', 'QF'], ['semi', 'SF'], ['lcq', 'LC'], ['final', 'F']];

/** Event points: heat by heat until the quarter-finals start, then stage by stage. */
export function eventPointsTable(s: SeasonRecord, e: EventState, liveries?: Record<string, string>): HTMLElement {
  const started = e.heatRanking[0].points > 0;
  const mine = new Set(playerDrivers(s));
  if (e.eventRanking?.some((r) => r.knockouts.quarter !== undefined)) {
    return table(
      [POS, { label: 'Driver' }, MAKE, { label: 'Heats', cls: NUM }, ...KNOCKOUTS.map(([, label]) => ({ label, cls: NUM })), { label: 'Pts', cls: NUM }],
      e.eventRanking.map((r) => ({
        mine: mine.has(r.driverId),
        cells: [r.rank, placedDriver(s, r.driverId, r.rank, liveries?.[r.driverId]), makeCell(makeOf(s, seasonDriver(s, r.driverId).team)), r.heats, ...KNOCKOUTS.map(([key]) => r.knockouts[key] ?? '–'), h('b', {}, r.points)],
      })),
    );
  }
  return table(
    [POS, { label: 'Driver' }, MAKE, ...e.stages.filter((x) => x.round === 'heat').map((x) => ({ label: x.name.replace('Heat ', 'H'), cls: NUM })), { label: 'Pts', cls: NUM }],
    e.heatRanking.map((r) => ({
      mine: mine.has(r.driverId),
      cut: r.rank === 1 ? 'To the quarter-finals' : cutAfter(e.shape.quarterCars, r.rank, 'Out'),
      cells: [r.rank, started ? placedDriver(s, r.driverId, r.rank, liveries?.[r.driverId]) : driverCell(s, r.driverId), makeCell(makeOf(s, seasonDriver(s, r.driverId).team)), ...r.rounds.map((x) => (x === null ? '–' : x.dnf ? 'DNF' : `P${x.position}`)), h('b', {}, r.points)],
    })),
  );
}

const REACHED: Record<Reached, string> = { final: 'Final', lcq: 'Last Chance', semi: 'Semi-final', quarter: 'Quarter-final', heats: 'Heats' };

export function classificationTable(s: SeasonRecord, rows: Classified[], liveries?: Record<string, string>): HTMLElement {
  const mine = new Set(playerDrivers(s));
  const total = rows[0].eventPoints !== undefined;
  return table([POS, { label: 'Driver' }, MAKE, { label: 'Reached' }, ...(total ? [{ label: 'Event', cls: NUM }] : []), { label: total ? 'Champ' : 'Pts', cls: NUM }], rows.map((c) => ({
    mine: mine.has(c.driverId),
    cells: [c.position, placedDriver(s, c.driverId, c.position, liveries?.[c.driverId]), makeCell(makeOf(s, seasonDriver(s, c.driverId).team)), REACHED[c.reached], ...(total ? [c.eventPoints!] : []), h('b', {}, c.points || '–')],
  })));
}

export type StandingsKind = 'drivers' | 'teams' | 'makers';

/** A championship table, with the points of every round so far. */
export function standingsTable(s: SeasonRecord, st: SeasonState, kind: StandingsKind): HTMLElement {
  const mine = new Set(kind === 'drivers' ? playerDrivers(s) : s.teamId === null ? [] : [kind === 'teams' ? s.teamId : makeOf(s, s.teamId)]);
  const rows: Standing[] = kind === 'makers' ? makerStandings(s, st) : st[kind];
  const lead = rows[0].points;
  // Who would go through to the World Championship as things stand.
  const places = kind === 'drivers' && s.region !== undefined && lead > 0 ? placesPerRegion(s) : null;
  const rounds = rows[0].events.map((_, i): Column => ({ label: `R${i + 1}`, cls: 'num round' }));
  // Before the first points the order is only a draw, so nobody has earned a picture.
  const placed = (x: Standing) => (lead > 0 ? x.position : Infinity);
  const about: Column[] = kind === 'drivers' ? [{ label: 'Driver' }, { label: 'Team', cls: 'wide' }, MAKE] : kind === 'teams' ? [{ label: 'Team' }, MAKE] : [{ label: 'Manufacturer' }, { label: 'Best driver', cls: 'wide' }];
  const cells = (x: Standing): Cell[] => {
    if (kind === 'makers') return [placedMake(s, x.id, (x as MakerStanding).driver, placed(x)), driverCell(s, (x as MakerStanding).driver)];
    if (kind === 'teams') return [placedTeam(s, st, x.id, placed(x)), makeCell(makeOf(s, x.id))];
    const { team } = seasonDriver(s, x.id);
    return [placedDriver(s, x.id, placed(x)), h('a', { href: `#team/${team}` }, seasonTeam(s, team).name), makeCell(makeOf(s, team))];
  };
  return table([POS, ...about, ...rounds, { label: 'Wins', cls: NUM }, { label: 'Gap', cls: NUM }, { label: 'Pts', cls: NUM }], rows.map((x) => ({
    mine: mine.has(x.id),
    cut: places === null ? undefined : x.position === 1 ? 'To the World Championship' : cutAfter(places, x.position, 'Out'),
    cells: [x.position, ...cells(x), ...x.events.map((p) => p || '–'), x.wins || '–', x.points === lead ? '–' : `-${lead - x.points}`, h('b', {}, x.points)],
  })));
}

function placedMake(s: SeasonRecord, make: string, driver: string, position: number): HTMLElement {
  if (position > WITH_CAR) return makeCell(make);
  const cars = new Set(s.drivers.filter((d) => makeOf(s, d.team) === make).map((d) => d.team)).size;
  return h('span', { class: 'driver big' }, badge(make, 44), carPicture(seasonDriver(s, driver), { cars: s.cars }), h('span', { class: 'two-lines' }, h('span', { class: 'name' }, make), h('small', {}, `${cars} team${cars === 1 ? '' : 's'}`)));
}

export const MAKERS_NOTE = `The best ${CARS_THAT_COUNT} cars of each manufacturer count at every round.`;

/** Where each finishing position leads: the label drawn above that position. */
export function cutLines(s: SeasonRecord, race: RacePlan, e: EventState): Record<number, string> {
  const { quarterAdvance, semiAdvance, lcqFromEachSemi, lcqAdvance } = e.shape;
  if (race.round === 'quarter') return { 1: 'Through to the semi-finals', [quarterAdvance + 1]: 'Out, unless their heat points earn a Last Chance place' };
  if (race.round === 'semi') {
    return {
      1: 'Through to the final',
      [semiAdvance + 1]: 'To the Last Chance Qualifier',
      [semiAdvance + lcqFromEachSemi + 1]: 'Out, unless their heat points earn a Last Chance place',
    };
  }
  if (race.round === 'lcr') return { 1: 'Through to the final', [lcqAdvance + 1]: 'Out' };
  if (race.round === 'final' && everyRaceScores(s.points)) return { [s.points.championship.fromFinal + 1]: 'Placed on event points' };
  return {};
}

type RowPoints = (r: RaceRow) => number;

/** What a race pays: event points, championship points, both (the final) or neither. */
function racePoints(s: SeasonRecord, e: EventState, race: RacePlan): { event: RowPoints | null; champ: RowPoints | null } {
  const from = (t: PointsTable): RowPoints => (r) => pointsFor(t, r.position, r.dnf);
  const { points } = s;
  if (race.round === 'heat') return { event: from(points.heat), champ: null };
  if (everyRaceScores(points)) {
    const event = from({ quarter: points.quarter, semi: points.semi, lcr: points.lastChance, final: points.final }[race.round]);
    const placed = new Map(race.round === 'final' ? e.classification?.map((c) => [c.driverId, c.points]) : []);
    return { event, champ: placed.size ? (r) => placed.get(r.driverId)! : null };
  }
  return { event: null, champ: race.round === 'semi' ? from(points.championship.semi) : race.round === 'final' ? from(points.championship.final) : null };
}

export function raceResultTable(s: SeasonRecord, e: EventState, race: RacePlan, liveries?: Record<string, string>): HTMLElement {
  const mine = new Set(playerDrivers(s));
  const cuts = cutLines(s, race, e);
  const { event, champ } = racePoints(s, e, race);
  const win = race.result![0].time;
  const gap = (r: RaceRow) => (r.dnf ? 'DNF' : r.position === 1 || win === null ? seconds(r.time) : `+${(r.time! - win).toFixed(3)}`);
  const gained = (r: RaceRow) => {
    const d = race.grid!.indexOf(r.driverId) + 1 - r.position;
    return h('span', { class: d > 0 ? 'up' : d < 0 ? 'down' : 'same' }, d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–');
  };
  return table(
    [POS, { label: 'Driver' }, { label: 'Team', cls: 'wide' }, MAKE, { label: 'From grid', cls: NUM }, { label: 'Best lap', cls: NUM }, { label: 'Joker', cls: NUM }, { label: 'Time', cls: NUM },
      ...(event ? [{ label: 'Event pts', cls: NUM }] : []), ...(champ ? [{ label: 'Champ pts', cls: NUM }] : [])],
    race.result!.map((r) => ({
      mine: mine.has(r.driverId),
      cut: cuts[r.position],
      cells: [
        r.position, placedDriver(s, r.driverId, r.position, liveries?.[r.driverId]), teamCell(s, seasonDriver(s, r.driverId).team), makeCell(makeOf(s, seasonDriver(s, r.driverId).team)), gained(r), seconds(r.bestLap),
        r.jokerLap === null ? '–' : `Lap ${r.jokerLap}`,
        h('span', {}, r.penalty ? h('span', { class: 'pen', title: 'Time penalty, included' }, `${r.penalty}s pen `) : null, gap(r)),
        ...[event, champ].filter((points) => points !== null).map((points) => h('b', {}, points(r) || '–')),
      ],
    })),
  );
}
