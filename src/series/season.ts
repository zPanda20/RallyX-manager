/**
 * A season: a calendar of events, championship standings, and the player's
 * team and calls. Like an event, the saved record holds only what can't be
 * worked out again (see format.ts). A one-off event is a season of one.
 */
import type { RaceOutcome, RaceSpec, Weather } from '../contracts/raceSpec';
import { defaultCalls, DRIVERS, FREE_AGENTS, TEAMS } from '../sim/field';
import { createRng } from '../sim/rng';
import type { DriverDef, FreeAgentDef, RaceCalls, TeamDef } from '../sim/types';
import { usualTyres } from '../sim/weather';
import { TRACKS, trackDef, trackName } from '../track/tracks';
import { FORMAT, POINTS, type FormatConfig, type SeasonPoints } from './config';
import { conditionsAt } from './conditions';
import { eventState, recordResult, rowsFromResults, type EventRecord, type EventState, type RacePlan } from './format';
import { engineRisks, entryDraw, openingMoney, type Contract, type MakerDeal, type Money, type OilDeal } from './money';
import { newMidSeason, noMoreChanges, noteCrashes, roundOver, type MidSeason } from './midSeason';
import type { OffSeasonRecord, Swap, Transfer } from './offSeason';
import { drawOneOffs, oneOffsOf } from './oneOffs';
import { buildSpec } from './races';
import { regionById, roundsIn, seasonTracks } from './regions';
import { seedFrom, shuffled } from './seeds';

export interface CalendarEntry {
  trackId: string;
  weather: Weather;
}

/** What stays of a finished season (career.ts). The driver's name is kept because drivers retire. */
export interface PastSeason {
  year: number;
  /** Per region: its champion, their team, and the teams' champion. */
  regions: { region: string; driver: string; team: string; teams: string }[];
  /** The world champion and their team. */
  world: { driver: string; team: string };
  /** How the player's team did in its region. Missing for a spectator. */
  mine?: { team: string; region: string; position: number; points: number };
}

export interface SeasonRecord {
  /** Unique per season. Every race id starts with it. */
  id: string;
  seed: number;
  /** The player's team, or null in spectator mode. */
  teamId: string | null;
  /** The region whose championship this is. Missing for a single event and in seasons from before regions. */
  region?: string;
  calendar: CalendarEntry[];
  /** Events started so far. The next one is added when one finishes. */
  events: EventRecord[];
  /** The player's calls, by race id and then driver id. */
  calls: Record<string, Record<string, RaceCalls>>;
  /** Everyone who has raced or had a seat this season, in the seat they had last. racing() and seated() say who has one now. */
  drivers: DriverDef[];
  teams: TeamDef[];
  /** The format and points as the season started, so later changes don't bend a season under way. */
  format: FormatConfig;
  points: SeasonPoints;
  /** What each team has in the bank, with this season's cars and drivers paid for. Only in regional seasons, like `contracts` (money.ts). */
  money?: Record<string, number>;
  /** By driver id. */
  contracts?: Record<string, Contract>;
  /** By team id. */
  oil?: Record<string, OilDeal>;
  /** The teams' deals with their manufacturers, by team id. Factory teams don't need one. */
  makers?: Record<string, MakerDeal>;
  /** Car ids of the teams that no longer race the car in data/teams.json, by team id. */
  cars?: Record<string, string>;
  /** The other regions' seasons, which run alongside this one (others.ts). */
  others?: SeasonRecord[];
  /** The World Championship that follows a regional season, once it has started (world.ts). */
  world?: SeasonRecord;
  /** Set on the World Championship itself. */
  level?: 'world';
  /** Which season of its career this is. Missing in the first. The rest is only in seasons that followed another (career.ts). */
  year?: number;
  /** The region's drivers who haven't raced this season. Only in regional seasons, like the next one. */
  freeAgents?: FreeAgentDef[];
  /** Injuries, news and changes of driver so far (midSeason.ts). */
  midSeason?: MidSeason;
  /** Ids of everybody who has retired. */
  gone?: string[];
  /** The seasons before this one, oldest first. */
  past?: PastSeason[];
  /** Who changed team in the winter before this season. */
  transfers?: Transfer[];
  /** Which teams changed manufacturer that winter. */
  swaps?: Swap[];
  /** The winter after this season, once the player has started it (offSeason.ts). */
  offSeason?: OffSeasonRecord;
}

export interface SeasonOptions {
  seed: number;
  teamId: string | null;
  /** A regional season: only this region's teams and tracks. */
  region?: string;
  /** The tracks of the region's last season. The ones that sat out then are raced now. */
  lastTracks?: string[];
  /** Leave out for a full season drawn from the seed. */
  calendar?: CalendarEntry[];
  drivers?: DriverDef[];
  teams?: TeamDef[];
  format?: FormatConfig;
  points?: SeasonPoints;
  /** What the teams and drivers of all regions bring from the season before. Leave out for a first season. */
  market?: Money;
  /** Everyone without a team, in all regions. Defaults to the game's. */
  freeAgents?: FreeAgentDef[];
}

/** Every track comes up before any is repeated, and never twice running. */
export function drawCalendar(seed: number, format: FormatConfig = FORMAT, trackIds = TRACKS.map((t) => t.id)): CalendarEntry[] {
  const rng = createRng(seedFrom(seed, 'calendar'));
  const tracks: string[] = [];
  while (tracks.length < format.season.events) {
    const round = shuffled(trackIds, rng);
    if (round.length > 1 && round[0] === tracks[tracks.length - 1]) round.push(round.shift()!);
    tracks.push(...round);
  }
  const { desert, weather: usual } = format.season;
  return tracks.slice(0, format.season.events).map((trackId) => {
    const weights = Object.entries(desert?.tracks.includes(trackId) ? desert.weather : usual) as [Weather, number][];
    const total = weights.reduce((a, [, w]) => a + w, 0);
    let x = rng() * total;
    const weather = weights.find(([, w]) => (x -= w) < 0)?.[0] ?? weights[0][0];
    return { trackId, weather };
  });
}

const ofRegion = <T>(byTeam: Record<string, T>, inRegion: (teamId: string) => boolean): Record<string, T> =>
  Object.fromEntries(Object.entries(byTeam).filter(([id]) => inRegion(id)));

export function createSeason(o: SeasonOptions): SeasonRecord {
  const region = o.region === undefined ? null : regionById(o.region);
  const inRegion = (teamId: string) => !region || region.teams.includes(teamId);
  const drivers = (o.drivers ?? DRIVERS).filter((d) => inRegion(d.team));
  const base = o.format ?? FORMAT;
  const entry = base.regional?.entry;
  const format: FormatConfig = !region ? base : {
    ...base,
    entry: entry === undefined ? base.entry : { ...base.entry, min: entry, max: entry },
    season: { ...base.season, events: roundsIn(region, base) },
  };
  const tracks = region ? seasonTracks(region.tracks, format.season.events, o.lastTracks ?? [], createRng(seedFrom(o.seed, 'rotation'))) : undefined;
  const id = `s${(o.seed >>> 0).toString(36)}`;
  const season: SeasonRecord = {
    id,
    seed: o.seed,
    teamId: o.teamId,
    ...(region ? { region: region.id } : {}),
    calendar: o.calendar ?? drawCalendar(o.seed, format, tracks),
    events: [],
    calls: {},
    drivers,
    teams: (o.teams ?? TEAMS).filter((t) => inRegion(t.id)),
    format,
    points: o.points ?? POINTS,
  };
  if (region) {
    const { money, contracts, oil, makers, cars } = o.market ?? openingMoney(season.teams, drivers, [...(o.drivers ?? DRIVERS), ...FREE_AGENTS], o.seed, 1);
    season.money = Object.fromEntries(season.teams.map((t) => [t.id, money[t.id]]));
    season.oil = Object.fromEntries(season.teams.map((t) => [t.id, oil[t.id]]));
    season.makers = ofRegion(makers, inRegion);
    season.cars = ofRegion(cars, inRegion);
    season.contracts = Object.fromEntries(drivers.map((d) => [d.id, contracts[d.id]]));
    season.freeAgents = (o.freeAgents ?? FREE_AGENTS).filter((d) => d.region === region.id);
    season.midSeason = newMidSeason();
  }
  if (o.teamId !== null && !season.teams.some((t) => t.id === o.teamId)) throw new Error(`unknown team "${o.teamId}"`);
  // A deep copy: the record must not share objects with the game's data.
  const copy = JSON.parse(JSON.stringify(season)) as SeasonRecord;
  copy.events.push(enterEvent(copy, []));
  return copy;
}

/**
 * The next event, with its entry list. The top drivers on season points get in
 * automatically and the rest are drawn at random from everyone else, where a rich
 * team's cars have a better chance (entryDraw in money.ts). Seeding is
 * championship order; for the first event it's the draw.
 */
function enterEvent(s: SeasonRecord, standings: string[]): EventRecord {
  const index = s.events.length;
  const id = `${s.id}-e${index + 1}`;
  const { min, max, automatic } = s.format.entry;
  const rng = createRng(seedFrom(s.seed, `${id}/entry`));
  const field = racing(s);
  const canRace = new Set(field.map((d) => d.id));
  const size = Math.min(field.length, min + Math.floor(rng() * (max - min + 1)));
  const entered = new Set(standings.filter((d) => canRace.has(d)).slice(0, automatic));
  const others = s.money ? entryDraw(field, s.money, s.format.entry.richest ?? FORMAT.entry.richest!, rng) : shuffled(field.map((x) => x.id), rng);
  for (const d of others) if (entered.size < size) entered.add(d);
  const order = standings.length ? standings : draw(s);
  const seeding = order.filter((d) => entered.has(d));
  return { id, seeding, scorers: scorers(s, seeding), gridSlots: trackDef(s.calendar[index].trackId).grid.slots, results: {}, liveries: oneOffs(s, id, seeding) };
}

/** How many of these drivers have championship points. They come first in the seeding. */
function scorers(s: SeasonRecord, seeding: string[]): number {
  const scored = new Set(s.events.flatMap((ev) => eventState(ev, s.format, s.points).classification ?? []).filter((c) => c.points > 0).map((c) => c.driverId));
  return seeding.filter((id) => scored.has(id)).length;
}

/** The other teams' one-offs: the player picks their own. Seasons started before one-off liveries use today's chance. */
function oneOffs(s: SeasonRecord, eventId: string, seeding: string[]): Record<string, string> {
  return drawOneOffs(s.seed, eventId, seeding, s.drivers.filter((d) => d.team !== s.teamId), (s.format.oneOffLiveries ?? FORMAT.oneOffLiveries)?.chance ?? 0);
}

/**
 * The player's say over the entry list: which of their drivers could still be
 * added to the current event, and how many. Only before its first race.
 */
export function entryChoice(s: SeasonRecord): { entered: string[]; canAdd: string[]; places: number } {
  const ev = s.events[s.events.length - 1];
  const mine = playerDrivers(s);
  const entered = mine.filter((id) => ev.seeding.includes(id));
  const canAdd = mine.filter((id) => !ev.seeding.includes(id));
  const open = Object.keys(ev.results).length === 0;
  return { entered, canAdd, places: open ? Math.min(canAdd.length, Math.max(0, s.format.entry.playerMinimum - entered.length)) : 0 };
}

/**
 * Enter one of the player's drivers in the current event. They take the place
 * of the lowest-seeded driver who got in through the draw, so the field stays
 * the same size and nobody loses an automatic place.
 */
export function addPlayerCar(s: SeasonRecord, driverId: string): void {
  const { canAdd, places } = entryChoice(s);
  if (!places || !canAdd.includes(driverId)) throw new Error(`${driverId} can't be added to this event`);
  const ev = s.events[s.events.length - 1];
  const order = s.events.length > 1 ? seasonState(s).drivers.map((d) => d.id) : draw(s);
  // The top of the championship comes first in the seeding.
  const automatic = new Set(s.events.length > 1 ? ev.seeding.slice(0, s.format.entry.automatic) : []);
  const out = [...ev.seeding].reverse().find((id) => !automatic.has(id) && s.drivers.find((d) => d.id === id)!.team !== s.teamId);
  const entered = new Set([...ev.seeding.filter((id) => id !== out), driverId]);
  ev.seeding = order.filter((id) => entered.has(id));
  ev.scorers = scorers(s, ev.seeding);
  // The car that made way may have had one. The player's own picks stay.
  const picked = Object.entries(ev.liveries ?? {}).filter(([id]) => playerDrivers(s).includes(id));
  ev.liveries = { ...oneOffs(s, ev.id, ev.seeding), ...Object.fromEntries(picked) };
}

/**
 * The one-off liveries the player can put on their cars, and which of their
 * drivers are in the current event to wear them. Null when there is nothing
 * to choose: no such liveries, or the season is over.
 */
export function liveryChoice(s: SeasonRecord): { liveries: string[]; drivers: string[] } | null {
  const liveries = s.teamId === null ? [] : oneOffsOf(s.teamId);
  if (!liveries.length || seasonState(s).current === null) return null;
  const { seeding } = s.events[s.events.length - 1];
  return { liveries, drivers: playerDrivers(s).filter((id) => seeding.includes(id)) };
}

/** Put a one-off on one of the player's cars from its next race to the end of the event, or null for the usual livery. */
export function wearLivery(s: SeasonRecord, driverId: string, livery: string | null): void {
  const choice = liveryChoice(s);
  if (!choice?.drivers.includes(driverId) || (livery !== null && !choice.liveries.includes(livery))) throw new Error(`${driverId} can't run ${livery ?? 'the usual livery'}`);
  const ev = s.events[s.events.length - 1];
  const { [driverId]: _before, ...rest } = ev.liveries ?? {};
  ev.liveries = livery === null ? rest : { ...rest, [driverId]: livery };
}

/** The draw before the first round, and then whoever joined later. */
function draw(s: SeasonRecord): string[] {
  const joined = new Set(joinedLater(s));
  return [...shuffled(s.drivers.map((d) => d.id).filter((id) => !joined.has(id)), createRng(seedFrom(s.seed, 'draw'))), ...joined];
}

// --- The field ---------------------------------------------------------------------------------

/** Everyone with a seat now, and the ones who are out injured. */
export const seated = (s: SeasonRecord): DriverDef[] => (s.midSeason ? s.drivers.filter((d) => s.contracts![d.id]) : s.drivers);

/** Everyone who would race in the next round: a stand-in instead of an injured driver. */
export function racing(s: SeasonRecord): DriverDef[] {
  if (!s.midSeason) return s.drivers;
  const { covers } = s.midSeason;
  const standIns = new Set(Object.values(covers));
  const team = new Map(s.teams.map((t, i) => [t.id, i]));
  // By seat, so a new driver gets the luck of the draw that the old one would have had.
  return s.drivers.filter((d) => standIns.has(d.id) || (s.contracts![d.id] && !covers[d.id])).sort((a, b) => team.get(a.team)! - team.get(b.team)! || a.seat - b.seat);
}

/** Drivers who came in during the season. */
export const joinedLater = (s: SeasonRecord): string[] =>
  s.drivers.map((d) => d.id).filter((id) => s.midSeason?.changes.find((c) => c.driver === id)?.from === null);

/** The team a driver raced for in a round (from 0). */
export function teamAt(s: SeasonRecord, id: string, event: number): string {
  // The first change after that round says where they were until then.
  const next = s.midSeason?.changes.find((c) => c.driver === id && c.after > event && c.from !== null);
  return next ? next.from!.split('/')[0] : s.drivers.find((d) => d.id === id)!.team;
}

/** A driver as shown and raced: today's name and number, and the rest as the season started. */
export function seasonDriver(s: SeasonRecord, id: string): DriverDef {
  const saved = s.drivers.find((d) => d.id === id);
  if (!saved) throw new Error(`driver "${id}" isn't in this season`);
  const live = DRIVERS.find((d) => d.id === id) ?? FREE_AGENTS.find((d) => d.id === id);
  if (!live) return saved;
  const { id: _id, name, nationality, code, number } = live;
  return { ...saved, name, nationality, code, number, age: saved.age ?? live.age };
}

/** A team with today's name and colours, and the car it runs this season. */
export function seasonTeam(s: SeasonRecord, id: string): TeamDef {
  const team = TEAMS.find((t) => t.id === id) ?? s.teams.find((t) => t.id === id);
  if (!team) throw new Error(`team "${id}" isn't in this season`);
  const car = s.cars?.[id];
  return car ? { ...team, car } : team;
}

/** The player's drivers who can race now. */
export function playerDrivers(s: SeasonRecord): string[] {
  return s.teamId === null ? [] : racing(s).filter((d) => d.team === s.teamId).map((d) => d.id);
}

// --- Standings ---------------------------------------------------------------------------------

export interface Standing {
  /** Driver id or team id. */
  id: string;
  position: number;
  points: number;
  /** Event wins. */
  wins: number;
  /** Points per finished event (0 for one they weren't in). */
  events: number[];
}

export interface SeasonState {
  events: EventState[];
  /** Index of the event under way, or null when the season is over. */
  current: number | null;
  drivers: Standing[];
  teams: Standing[];
}

/** Points first, then the most wins, second places and so on; `fallback` settles what's left. */
export function rank(ids: string[], results: Map<string, { points: number; place: number }[][]>, fallback: string[]): Standing[] {
  const rows = ids.map((id) => {
    const perEvent = results.get(id) ?? [];
    return {
      id,
      position: 0,
      points: perEvent.flat().reduce((a, r) => a + r.points, 0),
      wins: perEvent.flat().filter((r) => r.place === 1).length,
      events: perEvent.map((e) => e.reduce((a, r) => a + r.points, 0)),
      places: perEvent.flat().map((r) => r.place).sort((a, b) => a - b),
    };
  });
  const order = new Map(fallback.map((id, i) => [id, i]));
  rows.sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    // Entering fewer events never helps: a missing result counts as worse than any place.
    for (let i = 0; i < Math.max(a.places.length, b.places.length); i++) {
      const d = (a.places[i] ?? 1000) - (b.places[i] ?? 1000);
      if (d) return d;
    }
    return order.get(a.id)! - order.get(b.id)!;
  });
  return rows.map(({ places: _places, ...r }, i) => ({ ...r, position: i + 1 }));
}

/** Championship tables after the finished events, for drivers and teams. */
function standings(s: SeasonRecord, done: EventState[]): Pick<SeasonState, 'drivers' | 'teams'> {
  const byDriver = new Map<string, { points: number; place: number }[][]>();
  const byTeam = new Map<string, { points: number; place: number }[][]>();
  done.forEach((e, i) => {
    for (const c of e.classification!) {
      const r = { points: c.points, place: c.position };
      const add = (m: typeof byDriver, id: string) => {
        if (!m.has(id)) m.set(id, done.map(() => []));
        m.get(id)![i].push(r);
      };
      add(byDriver, c.driverId);
      add(byTeam, teamAt(s, c.driverId, i));
    }
  });
  const drawn = draw(s);
  const teamIds = s.teams.map((t) => t.id).filter((id) => s.drivers.some((d) => d.team === id));
  return { drivers: rank(s.drivers.map((d) => d.id), byDriver, drawn), teams: rank(teamIds, byTeam, teamIds) };
}

export function seasonState(s: SeasonRecord): SeasonState {
  const events = s.events.map((e) => eventState(e, s.format, s.points));
  const open = events.findIndex((e) => e.classification === null);
  return { events, current: open < 0 ? null : open, ...standings(s, events.filter((e) => e.classification !== null)) };
}

// --- Races ---------------------------------------------------------------------------------------

/** "Europe Championship", "World Championship", or null for a single event or a season from before regions. */
export function championshipName(s: SeasonRecord): string | null {
  if (s.level === 'world') return 'World Championship';
  return s.region === undefined ? null : `${regionById(s.region).name} Championship`;
}

export function eventName(s: SeasonRecord, index: number): string {
  const track = trackName(trackDef(s.calendar[index].trackId));
  return s.calendar.length > 1 ? `Round ${index + 1} · ${track}` : track;
}

/** The event and race with this id, or null. Races whose grid isn't known yet count too. */
export function findRace(s: SeasonRecord, raceId: string): { event: number; race: RacePlan } | null {
  for (let i = 0; i < s.events.length; i++) {
    const race = eventState(s.events[i], s.format, s.points).stages.flatMap((st) => st.races).find((r) => r.id === raceId);
    if (race) return { event: i, race };
  }
  return null;
}

/**
 * The player's calls for a race: what they set for it, or else what they last
 * used for that driver. Tyres are the usual ones for the weather each time,
 * except on a damp track, where the player's pick from earlier in the event stays.
 */
export function callsFor(s: SeasonRecord, race: RacePlan): Record<string, RaceCalls> {
  const mine = playerDrivers(s).filter((id) => race.grid?.includes(id));
  const earlier = Object.entries(s.calls).reverse();
  const index = findRace(s, race.id)!.event;
  const { trackId, weather } = s.calendar[index];
  const usual = usualTyres(weather, conditionsAt(trackId, weather).dirt);
  return Object.fromEntries(mine.map((id) => {
    const set = s.calls[race.id]?.[id];
    if (set) return [id, set];
    const [lastRace, calls] = earlier.find(([, c]) => c[id]) ?? [];
    const last = calls?.[id] ?? defaultCalls();
    const keep = weather === 'damp' && lastRace?.startsWith(`${s.events[index].id}-`);
    return [id, { ...last, setup: { ...last.setup }, tyres: keep ? last.tyres : usual }];
  }));
}

export function specFor(s: SeasonRecord, raceId: string, returnUrl: string): RaceSpec {
  const found = findRace(s, raceId);
  if (!found) throw new Error(`no race "${raceId}" in this season`);
  const { trackId, weather } = s.calendar[found.event];
  return buildSpec(found.race, {
    seasonSeed: s.seed,
    trackId,
    weather,
    eventName: eventName(s, found.event),
    calls: callsFor(s, found.race),
    engineRisk: s.oil && engineRisks(s.oil),
    liveries: s.events[found.event].liveries,
    cars: s.cars,
    focusDriverIds: playerDrivers(s),
    returnUrl,
    drivers: s.drivers.map((d) => seasonDriver(s, d.id)),
  });
}

/**
 * Put a race's outcome into the season, and start the next event if that was
 * the last race of this one. Returns false (and changes nothing) for a race
 * from another season or one that already has a result, e.g. after a reload.
 */
export function applyOutcome(s: SeasonRecord, outcome: RaceOutcome): boolean {
  const found = findRace(s, outcome.specId);
  if (!found?.race.grid || found.race.result) return false;
  const ev = s.events[found.event];
  recordResult(ev, found.race, rowsFromResults(found.race.grid, outcome.results));
  if (s.midSeason) {
    noMoreChanges(s);
    noteCrashes(s, ev, found.race.grid, outcome.results);
  }
  const st = seasonState(s);
  // The paddock moves first: it decides who can enter the next round.
  if (st.current === null && s.midSeason) roundOver(s);
  if (st.current === null && s.events.length < s.calendar.length) {
    s.events.push(enterEvent(s, seasonState(s).drivers.map((d) => d.id)));
  }
  return true;
}

/** Draw up the entry list of the round to come again, after a change of driver. Only before its first race. */
export function enterAgain(s: SeasonRecord): void {
  const old = s.events[s.events.length - 1];
  if (s.events.length < 2 || Object.keys(old.results).length) throw new Error('this round has started');
  s.events.pop();
  const ev = enterEvent(s, seasonState(s).drivers.map((d) => d.id));
  s.events.push(ev);
  // What the player had already done for this round stays.
  const mine = playerDrivers(s).filter((id) => old.seeding.includes(id));
  for (const id of mine) if (!ev.seeding.includes(id) && entryChoice(s).places) addPlayerCar(s, id);
  for (const id of mine) if (old.liveries?.[id] && ev.seeding.includes(id)) ev.liveries![id] = old.liveries[id];
}
