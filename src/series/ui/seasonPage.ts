/**
 * season.html?slot=1: the event hub, the pre-race calls and the results. Once the
 * World Championship has started it shows that; &show=region goes back to the region.
 */
import '../../audio/music/menuMusic';
import './series.css';
import { sendRaceToBroadcast, takeRaceOutcome } from '../../contracts/raceSpec';
import type { RaceCalls } from '../../sim/types';
import { trackDef } from '../../track/tracks';
import type { RacePlan, Stage } from '../format';
import { readSlot, writeSlot } from '../saves';
import { addPlayerCar, applyOutcome, callsFor, championshipName, entryChoice, eventName, findRace, playerDrivers, seasonDriver, seasonState, seasonTeam, specFor, type SeasonRecord } from '../season';
import { regionById } from '../regions';
import { simulateInWorker, simulateTogether } from '../simClient';
import { joinOthers, roundUnderWay } from '../others';
import { runOtherRegions } from '../othersRunner';
import { placesPerRegion, qualifiers, startWorld } from '../world';
import { callsCards, trackFacts } from './callsView';
import { conditionsAt } from '../conditions';
import { button, h, logo, weatherChip, WEATHER_NOTE } from './dom';
import { classificationTable, driverCell, heatRankingTable, raceResultTable, standingsTable } from './tables';

type View = { kind: 'hub' } | { kind: 'calls'; raceId: string; calls: Record<string, RaceCalls> } | { kind: 'result'; raceId: string };
type Tab = 'event' | 'drivers' | 'teams' | 'calendar';

const params = new URLSearchParams(location.search);
const slot = Number(params.get('slot') ?? 1);
const root = document.getElementById('app')!;
const loaded = readSlot(slot);

// Coming back with the browser's Back button can restore an old copy of this page.
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});

if (loaded.status !== 'ok') {
  const why = { empty: 'There is no season in this slot.', newer: 'This save is from a newer version of the game.', broken: 'This save can’t be read.' }[loaded.status];
  root.append(h('main', { class: 'narrow' }, h('h1', {}, 'No season here'), h('p', {}, why), h('p', {}, h('a', { class: 'btn primary', href: './index.html' }, 'Main menu'))));
} else {
  run(loaded.season, params.get('show') === 'region' ? loaded.season : loaded.season.world ?? loaded.season);
}

/** `saved` is what the slot holds: `season` itself, or the regional season its World Championship belongs to. */
function run(saved: SeasonRecord, season: SeasonRecord) {
  const mine = new Set(playerDrivers(season));
  const championship = championshipName(season);
  let view: View = { kind: 'hub' };
  let tab: Tab = 'event';
  /** Whose standings are open: this season's, or another region's. */
  let table = season;
  let busy: string | null = null;
  let problem: string | null = null;
  /** Rounds the player opened or closed by hand; the rest follow the race that's up next. */
  const opened = new Map<string, boolean>();
  const clampEvent = (i: number) => Math.max(0, Math.min(season.events.length - 1, i));
  let shown = clampEvent(params.has('event') ? Number(params.get('event')) || 0 : (seasonState(season).current ?? season.events.length - 1));

  function save() {
    try {
      writeSlot(slot, saved);
      problem = null;
    } catch {
      problem = 'The browser would not save your season. Free some storage or delete an old save, or this progress is lost when you close the page.';
    }
  }

  function go(v: View) {
    view = v;
    render();
    scrollTo(0, 0);
  }

  const isMine = (race: RacePlan) => !!race.grid?.some((id) => mine.has(id));
  const openCalls = (race: RacePlan) => go({ kind: 'calls', raceId: race.id, calls: structuredClone(callsFor(season, race)) });

  const outcome = takeRaceOutcome();
  if (outcome && applyOutcome(season, outcome)) {
    save();
    shown = findRace(season, outcome.specId)!.event;
    view = { kind: 'result', raceId: outcome.specId };
  }
  if (joinOthers(season)) save();
  render();

  /** Races of the other regions since the last save. */
  let unsaved = 0;
  const openRounds = runOtherRegions(season, (roundDone) => {
    unsaved++;
    if (roundDone || unsaved >= 8) saveOthers();
    if (roundDone && view.kind === 'hub') render();
    else for (const o of season.others ?? []) document.getElementById(`region-${o.region}`)?.replaceChildren(...othersNews(o));
  });
  function saveOthers() {
    if (unsaved) save();
    unsaved = 0;
  }
  addEventListener('pagehide', saveOthers);

  // The player chose to sim through the World Championship. Only once, not again on a reload.
  if (params.has('sim')) {
    history.replaceState(null, '', `./season.html?slot=${slot}`);
    void skipSeason();
  }

  function start(race: RacePlan, how: 'watch' | 'skip') {
    if (isMine(race) && view.kind !== 'calls') return openCalls(race);
    if (view.kind === 'calls') {
      season.calls[race.id] = view.calls;
      save();
    }
    if (how === 'watch') sendRaceToBroadcast(specFor(season, race.id, `./season.html?slot=${slot}&event=${shown}`));
    else void skip([race.id]);
  }

  async function simulate(raceId: string) {
    const race = findRace(season, raceId)!.race;
    busy = `Simulating ${race.name}`;
    render();
    applyOutcome(season, await simulateInWorker(specFor(season, raceId, './')));
    save();
    openRounds();
  }

  /** Skip one race and show its result. */
  async function skip(ids: string[]) {
    await working(async () => {
      for (const id of ids) await simulate(id);
      go({ kind: 'result', raceId: ids[ids.length - 1] });
    });
  }

  /** Skip races in this event until one matches, or the event is over. */
  async function skipUntil(stop: (race: RacePlan) => boolean) {
    await working(async () => {
      for (;;) {
        const race = seasonState(season).events[shown].nextRace;
        if (!race) return go({ kind: 'hub' });
        if (stop(race)) return stop === isMine ? openCalls(race) : go({ kind: 'hub' });
        await simulate(race.id);
      }
    });
  }

  /** Run everything that's left of the season. */
  async function skipSeason() {
    await working(async () => {
      for (;;) {
        const { current, events } = seasonState(season);
        if (current === null) break;
        shown = current;
        const stage = events[current].stages.find((x) => !x.done)!;
        busy = `Simulating ${eventName(season, current)}, ${stage.name}`;
        render();
        await simulateTogether(stage.races.filter((r) => !r.result).map((r) => specFor(season, r.id, './')), (o) => applyOutcome(season, o));
        save();
      }
      tab = 'drivers';
      go({ kind: 'hub' });
    });
  }

  async function working(job: () => Promise<void>) {
    if (busy) return;
    busy = 'Simulating';
    try {
      await job();
    } catch (err) {
      console.error(err);
      problem = `That race could not be simulated (${err instanceof Error ? err.message : err}).`;
    }
    busy = null;
    render();
  }

  // --- Rendering -------------------------------------------------------------------------------

  function render() {
    const st = seasonState(season);
    const cal = season.calendar[shown];
    const team = season.teamId === null ? null : seasonTeam(season, season.teamId);
    root.replaceChildren(
      h('header', { class: 'topbar' },
        h('a', { class: 'brand', href: './index.html' }, 'Rallycross Manager'),
        h('div', { class: 'event-name' }, eventName(season, shown), championship ? h('small', {}, championship) : null),
        weatherChip(cal.weather),
        h('span', { class: 'spacer' }),
        team ? h('span', { class: 'my-team' }, logo(team, 32), team.name) : h('span', { class: 'my-team' }, 'Spectator'),
        h('a', { class: 'btn', href: './index.html' }, 'Menu')),
      h('div', { class: 'alerts', role: 'status' }, problem ? h('p', { class: 'problem' }, problem) : null, busy ? h('p', { class: 'busy' }, busy, '…') : null),
      view.kind === 'calls' ? callsScreen(view.raceId, view.calls) : view.kind === 'result' ? resultScreen(view.raceId) : hub(st));
    if (busy) root.querySelectorAll('button').forEach((b) => (b.disabled = true));
  }

  function callsScreen(raceId: string, calls: Record<string, RaceCalls>) {
    const { race, event } = findRace(season, raceId)!;
    const { trackId, weather } = season.calendar[event];
    return h('main', {},
      h('div', { class: 'bar' },
        h('div', {}, h('p', { class: 'kicker' }, 'Pre-race calls'), h('h1', {}, race.name),
          h('p', {}, `${race.laps} laps · ${race.size} cars · ${trackFacts(trackDef(trackId))}`), h('p', { class: 'conditions' }, weatherChip(weather), WEATHER_NOTE[weather])),
        h('span', { class: 'spacer' }),
        button('Back', () => go({ kind: 'hub' })),
        button('Skip to result', () => start(race, 'skip')),
        button('Watch race', () => start(race, 'watch'), 'primary')),
      callsCards(season, race, calls, conditionsAt(trackId, weather)));
  }

  function resultScreen(raceId: string) {
    const st = seasonState(season);
    const { race, event } = findRace(season, raceId)!;
    const next = st.events[event].nextRace;
    return h('main', {},
      h('div', { class: 'bar' },
        h('div', {}, h('p', { class: 'kicker' }, 'Result'), h('h1', {}, race.name)),
        h('span', { class: 'spacer' }),
        button(next ? 'Back to the event' : 'Event result', () => go({ kind: 'hub' }), next ? '' : 'primary'),
        next ? button(isMine(next) ? `Set calls: ${next.name}` : `Watch ${next.name}`, () => start(next, 'watch'), 'primary') : null),
      h('section', { class: 'panel scroll' }, raceResultTable(season, st.events[event], race)));
  }

  function hub(st: ReturnType<typeof seasonState>) {
    const e = st.events[shown];
    const next = e.nextRace;
    const entered = season.events[shown].seeding.filter((id) => mine.has(id));
    const actions = h('div', { class: 'bar' });
    if (next) {
      actions.append(
        h('div', {}, h('p', { class: 'kicker' }, 'Next race'), h('h1', {}, next.name),
          h('p', {}, isMine(next) ? next.grid!.filter((id) => mine.has(id)).map((id) => seasonDriver(season, id).name).join(' and ') + ' on the grid' : `${next.laps} laps · ${next.size} cars`)),
        h('span', { class: 'spacer' }),
        ...(season.level === 'world' ? [button('Sim through to the end', () => void skipSeason())] : []),
        button('Skip rest of event', () => void skipUntil(() => false)),
        ...(next.round === 'heat' || next.round === 'quarter' ? [button('Skip round', () => void skipUntil((r) => r.id.replace(/-r\d+$|\d+$/, '') !== next.id.replace(/-r\d+$|\d+$/, '')))] : []),
        ...(entered.length && !isMine(next) ? [button('Skip to my next race', () => void skipUntil(isMine))] : []),
        ...(isMine(next)
          ? [button('Set calls and race', () => openCalls(next), 'primary')]
          : [button('Skip race', () => start(next, 'skip')), button('Watch race', () => start(next, 'watch'), 'primary')]));
    } else {
      const winner = seasonDriver(season, e.classification![0].driverId);
      const over = st.current === null && shown === season.events.length - 1;
      const champion = seasonDriver(season, st.drivers[0].id);
      const full = season.calendar.length > 1;
      actions.append(
        h('div', {},
          h('p', { class: 'kicker' }, over && full ? (championship ? `${championship}, final result` : 'Season over') : 'Event winner'),
          h('h1', {}, over && full ? `${champion.name} is champion` : winner.name),
          h('p', {}, over && full ? `Teams’ champion: ${seasonTeam(season, st.teams[0].id).name}. ${winner.name} won the last event.` : seasonTeam(season, winner.team).name)),
        h('span', { class: 'spacer' }),
        shown < season.events.length - 1
          ? button(`Go to ${eventName(season, shown + 1)}`, () => { shown++; tab = 'event'; table = season; go({ kind: 'hub' }); }, 'primary')
          : h('a', { class: `btn ${season.region === undefined ? 'primary' : ''}`, href: './index.html' }, 'Main menu'));
    }
    const tabs: [Tab, string][] = [['event', e.classification ? 'Event result' : 'Event points'], ['drivers', 'Drivers'], ['teams', 'Teams'], ['calendar', 'Calendar']];
    const available = season.calendar.length > 1 ? tabs : tabs.slice(0, 1);
    return h('main', {}, actions, entryPanel(e.stages, entered), worldPanel(st), othersPanel(),
      h('div', { class: 'columns' },
        h('div', { class: 'schedule' }, e.stages.map((x) => stagePanel(x, next))),
        h('section', { class: 'panel side', id: 'standings' },
          season.others ? h('div', { class: 'tabs regions', role: 'group', 'aria-label': 'Region' }, [season, ...season.others].map((s) =>
            button(regionById(s.region!).name, () => { table = s; render(); }, 'tab', { 'aria-pressed': String(s === table) }))) : null,
          table !== season ? otherRegion(table) : null,
          table !== season ? null : h('div', { class: 'tabs', role: 'group', 'aria-label': 'Standings' }, available.map(([k, label]) =>
            button(label, () => { tab = k; render(); }, 'tab', { 'aria-pressed': String(tab === k) }))),
          table !== season ? null : tab === 'event' ? (e.classification ? classificationTable(season, e.classification) : heatRankingTable(season, e))
            : tab === 'calendar' ? calendar(season, st) : standingsTable(season, st, tab))));
  }

  /** The way from the regional season to the World Championship, and back. */
  function worldPanel(st: ReturnType<typeof seasonState>) {
    const card = (title: string, text: string, ...more: (HTMLElement | null)[]) =>
      h('section', { class: 'panel entry', id: 'world' }, h('div', {}, h('h2', {}, title), h('p', {}, text)), more);
    if (season.level === 'world') {
      const region = championshipName(saved)!;
      if (shown > 0 && st.current !== null) return null;
      return card(st.current === null ? 'The season is complete' : `The best ${placesPerRegion(saved)} drivers of each region`,
        st.current === null ? 'Start a new season from the main menu.' : 'One round in each region. Everyone starts on zero points and races in every round.',
        h('div', { class: 'add' }, h('a', { class: 'btn', href: `./season.html?slot=${slot}&show=region` }, `Look back at the ${region}`)));
    }
    if (season.region === undefined || st.current !== null) return null;
    if (season.world) {
      const now = seasonState(season.world);
      return card('World Championship', now.current === null ? `${seasonDriver(season.world, now.drivers[0].id).name} is world champion.` : `${eventName(season.world, now.current)} is under way.`,
        h('div', { class: 'add' }, h('a', { class: 'btn primary', href: `./season.html?slot=${slot}` }, 'Go to the World Championship')));
    }
    const through = qualifiers(season);
    if (!through) return card('World Championship', 'It starts as soon as the other regions finish their last round. Keep this page open.');
    const ours = through.flatMap((q) => q.drivers).filter((id) => mine.has(id));
    const text = !mine.size ? `The top ${placesPerRegion(season)} of each region are through to three more rounds, one per region.`
      : ours.length ? `${ours.length === 1 ? 'One of your drivers is' : `${ours.length} of your drivers are`} through to three more rounds, one per region.`
      : `None of your drivers made the top ${placesPerRegion(season)}, but you can still follow it.`;
    const begin = (sim: boolean) => {
      startWorld(season);
      save();
      // Without a save the next page would not find it. The problem is on screen.
      if (problem) return render();
      location.href = `./season.html?slot=${slot}${sim ? '&sim=1' : ''}`;
    };
    const names = h('div', { class: 'names' }, ours.map((id) => driverCell(season, id)));
    return h('section', { class: 'panel entry needs', id: 'world' },
      h('div', {}, h('h2', {}, 'World Championship'), h('p', {}, text), ours.length ? names : null),
      h('div', { class: 'add' }, button('Sim through it', () => begin(true)), button(ours.length ? 'Race in it' : 'Watch it', () => begin(false), 'primary')));
  }

  /** What the other regions are up to. */
  function othersPanel() {
    if (!season.others) return null;
    return h('section', { class: 'others', 'aria-label': 'The other regions' }, season.others.map((o) =>
      h('div', { class: 'panel' },
        h('h2', {}, championshipName(o)),
        h('div', { class: 'news', id: `region-${o.region}` }, othersNews(o)),
        button('Standings', () => {
          table = o;
          tab = 'drivers';
          render();
          document.getElementById('standings')!.scrollIntoView({ block: 'nearest' });
        }, 'small', { 'aria-label': `${championshipName(o)} standings` }))));
  }

  function othersNews(o: SeasonRecord): HTMLElement[] {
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

  /** Another region's side of the standings panel. */
  function otherRegion(o: SeasonRecord) {
    const st = seasonState(o);
    const last = st.events.filter((x) => x.classification).length - 1;
    const tabs: [Tab, string][] = [...(last >= 0 ? [['event', 'Last event'] as [Tab, string]] : []), ['drivers', 'Drivers'], ['teams', 'Teams'], ['calendar', 'Calendar']];
    const open = tab === 'event' && last < 0 ? 'drivers' : tab;
    return h('div', {},
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Standings' }, tabs.map(([k, label]) =>
        button(label, () => { tab = k; render(); }, 'tab', { 'aria-pressed': String(open === k) }))),
      open === 'event' ? [h('p', { class: 'caption' }, eventName(o, last)), classificationTable(o, st.events[last].classification!)]
        : open === 'calendar' ? calendar(o, st) : standingsTable(o, st, open));
  }

  /** Before the first race: who of the player's team got in, and the cars they may add. */
  function entryPanel(stages: Stage[], entered: string[]) {
    if (!mine.size || stages[0].races.some((r) => r.result)) return null;
    const choice = shown === season.events.length - 1 ? entryChoice(season) : null;
    const field = season.events[shown].seeding.length;
    const names = entered.map((id) => driverCell(season, id));
    return h('section', { class: `panel entry ${choice?.places ? 'needs' : ''}` },
      h('div', {},
        h('h2', {}, `Your cars in this event: ${entered.length} of ${mine.size}`),
        h('p', {}, choice?.places ? `You can add ${choice.places === 1 ? 'one more car' : `up to ${choice.places} cars`}. Each takes a place from the random draw.` : `${field} cars are entered.`),
        names.length ? h('div', { class: 'names' }, names) : null),
      choice?.places ? h('div', { class: 'add' }, choice.canAdd.map((id) => button(`Add ${seasonDriver(season, id).name}`, () => {
        addPlayerCar(season, id);
        save();
        render();
      }))) : null);
  }

  function stagePanel(stage: Stage, next: RacePlan | null) {
    const e = seasonState(season).events[shown];
    const { shape } = e;
    const goes = stage.round === 'quarter' ? `Top ${shape.quarterAdvance} of each to the semis`
      : stage.round === 'semi' ? `Top ${shape.semiAdvance} of each to the final, next ${shape.lcqFromEachSemi} to the Last Chance`
      : stage.round === 'lcr' ? `Top ${shape.lcqAdvance} to the final`
      : stage.round === 'final' ? ''
      : `${stage.races.filter((r) => r.result).length} of ${stage.races.length} races done`;
    const key = `${shown}-${stage.key}`;
    const isOpen = opened.get(key) ?? (next ? stage.races.some((r) => r.id === next.id) : !['heat', 'quarter'].includes(stage.round));
    const panel = h('details', { class: 'panel stage', open: isOpen },
      h('summary', {}, h('h2', {}, stage.name), h('small', {}, goes)),
      stage.races.map((r) => raceRow(r, r.id === next?.id)));
    panel.querySelector('summary')!.addEventListener('click', () => opened.set(key, !panel.open));
    return panel;
  }

  function raceRow(race: RacePlan, isNext: boolean) {
    const ours = race.grid?.filter((id) => mine.has(id)) ?? [];
    // The stage's heading already names a stage with one race.
    const title = race.round === 'heat' ? race.name.split(' · ')[1] : race.round === 'quarter' || race.round === 'semi' ? race.name.replace('Quarter-final', 'Quarter').replace('Semi-final', 'Semi') : 'Race';
    const info = race.result
      ? h('span', { class: 'info' }, driverCell(season, race.result[0].driverId), h('em', {}, 'won'),
        race.result.filter((r) => mine.has(r.driverId)).map((r) => h('span', { class: 'ours' }, `${seasonDriver(season, r.driverId).code} ${r.dnf ? 'DNF' : `P${r.position}`}`)))
      : h('span', { class: 'info' }, race.grid ? `${race.size} cars · pole ${seasonDriver(season, race.grid[0]).name}` : `${race.size} cars · grid to be decided`,
        ours.map((id) => h('span', { class: 'ours' }, `${seasonDriver(season, id).code} starts P${race.grid!.indexOf(id) + 1}`)));
    return h('div', { class: `race ${isNext ? 'next' : ''} ${ours.length ? 'has-ours' : ''}` },
      h('b', {}, title), info,
      race.result ? button('Result', () => go({ kind: 'result', raceId: race.id }), 'small', { 'aria-label': `Result of ${race.name}` })
        : race.grid ? h('span', { class: 'pair' },
          button('Skip', () => start(race, 'skip'), 'small', { 'aria-label': `Skip ${race.name}` }),
          button('Watch', () => start(race, 'watch'), 'small', { 'aria-label': `Watch ${race.name}` }))
          : null);
  }

  function calendar(s: SeasonRecord, st: ReturnType<typeof seasonState>) {
    const own = s === season;
    return h('ol', { class: 'calendar' }, s.calendar.map((c, i) => {
      const winner = st.events[i]?.classification?.[0];
      const underWay = own ? i < s.events.length : i === roundUnderWay(season, s)?.index;
      return h('li', { class: own && i === shown ? 'here' : '' },
        h('b', {}, eventName(s, i)), weatherChip(c.weather),
        winner ? driverCell(s, winner.driverId) : h('span', { class: 'muted' }, underWay ? 'Under way' : 'To come'),
        own && i < s.events.length && i !== shown ? button('Open', () => { shown = i; tab = 'event'; go({ kind: 'hub' }); }, 'small') : h('span'));
    }));
  }
}
