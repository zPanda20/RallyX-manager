/** Result and standings tables, with cut lines. */
import { everyRaceScores, pointsFor, type PointsTable } from '../config';
import type { Classified, EventState, Knockout, RacePlan, RaceRow, Reached } from '../format';
import { playerDrivers, seasonDriver, seasonTeam, type SeasonRecord, type SeasonState, type Standing } from '../season';
import { placesPerRegion } from '../world';
import { flag, h, logo, seconds } from './dom';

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

export function driverCell(s: SeasonRecord, id: string, full = true): HTMLElement {
  const d = seasonDriver(s, id);
  return h('span', { class: 'driver' }, flag(seasonTeam(s, d.team)), h('span', { class: 'no' }, d.number), full ? d.name : d.code);
}

function teamCell(s: SeasonRecord, id: string): HTMLElement {
  const t = seasonTeam(s, id);
  return h('span', { class: 'driver' }, logo(t, 28), t.name);
}

/** The first row below position `after` gets the line, if there is one. */
const cutAfter = (after: number, position: number, label: string) => (position === after + 1 ? label : undefined);

const KNOCKOUTS: [Knockout, string][] = [['quarter', 'QF'], ['semi', 'SF'], ['lcq', 'LC'], ['final', 'F']];

/** Event points: heat by heat until the quarter-finals start, then stage by stage. */
export function eventPointsTable(s: SeasonRecord, e: EventState): HTMLElement {
  const mine = new Set(playerDrivers(s));
  if (e.eventRanking?.some((r) => r.knockouts.quarter !== undefined)) {
    return table(
      [POS, { label: 'Driver' }, { label: 'Heats', cls: NUM }, ...KNOCKOUTS.map(([, label]) => ({ label, cls: NUM })), { label: 'Pts', cls: NUM }],
      e.eventRanking.map((r) => ({
        mine: mine.has(r.driverId),
        cells: [r.rank, driverCell(s, r.driverId), r.heats, ...KNOCKOUTS.map(([key]) => r.knockouts[key] ?? '–'), h('b', {}, r.points)],
      })),
    );
  }
  return table(
    [POS, { label: 'Driver' }, ...e.stages.filter((x) => x.round === 'heat').map((x) => ({ label: x.name.replace('Heat ', 'H'), cls: NUM })), { label: 'Pts', cls: NUM }],
    e.heatRanking.map((r) => ({
      mine: mine.has(r.driverId),
      cut: r.rank === 1 ? 'To the quarter-finals' : cutAfter(e.shape.quarterCars, r.rank, 'Out'),
      cells: [r.rank, driverCell(s, r.driverId), ...r.rounds.map((x) => (x === null ? '–' : x.dnf ? 'DNF' : `P${x.position}`)), h('b', {}, r.points)],
    })),
  );
}

const REACHED: Record<Reached, string> = { final: 'Final', lcq: 'Last Chance', semi: 'Semi-final', quarter: 'Quarter-final', heats: 'Heats' };

export function classificationTable(s: SeasonRecord, rows: Classified[]): HTMLElement {
  const mine = new Set(playerDrivers(s));
  const total = rows[0].eventPoints !== undefined;
  return table([POS, { label: 'Driver' }, { label: 'Reached' }, ...(total ? [{ label: 'Event', cls: NUM }] : []), { label: total ? 'Champ' : 'Pts', cls: NUM }], rows.map((c) => ({
    mine: mine.has(c.driverId),
    cells: [c.position, driverCell(s, c.driverId), REACHED[c.reached], ...(total ? [c.eventPoints!] : []), h('b', {}, c.points || '–')],
  })));
}

export function standingsTable(s: SeasonRecord, st: SeasonState, kind: 'drivers' | 'teams'): HTMLElement {
  const mine = new Set(kind === 'drivers' ? playerDrivers(s) : s.teamId === null ? [] : [s.teamId]);
  const name = (x: Standing) => (kind === 'drivers' ? driverCell(s, x.id) : teamCell(s, x.id));
  const lead = st[kind][0].points;
  // Who would go through to the World Championship as things stand.
  const places = kind === 'drivers' && s.region !== undefined && lead > 0 ? placesPerRegion(s) : null;
  return table([POS, { label: kind === 'drivers' ? 'Driver' : 'Team' }, { label: 'Wins', cls: NUM }, { label: 'Gap', cls: NUM }, { label: 'Pts', cls: NUM }], st[kind].map((x) => ({
    mine: mine.has(x.id),
    cut: places === null ? undefined : x.position === 1 ? 'To the World Championship' : cutAfter(places, x.position, 'Out'),
    cells: [x.position, name(x), x.wins || '–', x.points === lead ? '–' : `-${lead - x.points}`, h('b', {}, x.points)],
  })));
}

/** Where each finishing position leads: the label drawn above that position. */
function cutLines(s: SeasonRecord, race: RacePlan, e: EventState): Record<number, string> {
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

export function raceResultTable(s: SeasonRecord, e: EventState, race: RacePlan): HTMLElement {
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
    [POS, { label: 'Driver' }, { label: 'Team', cls: 'wide' }, { label: 'From grid', cls: NUM }, { label: 'Best lap', cls: NUM }, { label: 'Joker', cls: NUM }, { label: 'Time', cls: NUM },
      ...(event ? [{ label: 'Event pts', cls: NUM }] : []), ...(champ ? [{ label: 'Champ pts', cls: NUM }] : [])],
    race.result!.map((r) => ({
      mine: mine.has(r.driverId),
      cut: cuts[r.position],
      cells: [
        r.position, driverCell(s, r.driverId), teamCell(s, seasonDriver(s, r.driverId).team), gained(r), seconds(r.bestLap),
        r.jokerLap === null ? '–' : `Lap ${r.jokerLap}`,
        h('span', {}, r.penalty ? h('span', { class: 'pen', title: 'Time penalty, included' }, `${r.penalty}s pen `) : null, gap(r)),
        ...[event, champ].filter((points) => points !== null).map((points) => h('b', {}, points(r) || '–')),
      ],
    })),
  );
}
