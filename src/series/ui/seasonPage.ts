/**
 * season.html?slot=1: a season's screens. The part after the # says which one, e.g. #standings or
 * #team/red-bull. Once the World Championship has started the page shows that; &show=region goes
 * back to the region. The screens themselves are in screens/.
 */
import './series.css';
import './screens.css';
import { sendRaceToBroadcast, takeRaceOutcome } from '../../contracts/raceSpec';
import type { RaceCalls } from '../../sim/types';
import type { RacePlan } from '../format';
import { isComplete } from '../career';
import { decideSeat } from '../midSeason';
import { runOffSeason, decide, type OffSeasonRun } from '../offSeason';
import { joinOthers } from '../others';
import { runOtherRegions } from '../othersRunner';
import { continueSeason, readSlot, writeSlot } from '../saves';
import { addPlayerCar, applyOutcome, callsFor, championshipName, eventName, findRace, playerDrivers, seasonState, seasonTeam, specFor, wearLivery, type SeasonRecord } from '../season';
import { simulateInWorker, simulateTogether } from '../simClient';
import { winterAfter } from '../winter';
import { startWorld } from '../world';
import { backdrop, h, logo, title, weatherChip } from './dom';
import { calendarScreen } from './screens/calendar';
import { closeGarage, garageScreen } from './screens/garage';
import { homeScreen, othersNews } from './screens/home';
import { newsScreen } from './screens/news';
import { offSeasonScreen, transfersScreen } from './screens/offSeason';
import { paddockScreen } from './screens/paddock';
import { callsScreen, resultScreen } from './screens/race';
import { reviewScreen } from './screens/review';
import { standingsScreen } from './screens/standings';
import type { SeasonUi } from './screens/ui';
import { weekendScreen } from './screens/weekend';
import { applyTheme } from './theme';

const params = new URLSearchParams(location.search);
const slot = Number(params.get('slot') ?? 1);
const root = document.getElementById('app')!;
const loaded = readSlot(slot);
document.body.prepend(backdrop());

// Coming back with the browser's Back button can restore an old copy of this page.
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});

if (loaded.status !== 'ok') {
  const why = { empty: 'There is no season in this slot.', newer: 'This save is from a newer version of the game.', broken: 'This save can’t be read.' }[loaded.status];
  root.append(h('main', { class: 'narrow' }, title('No season here'), h('p', {}, why), h('p', {}, h('a', { class: 'btn primary', href: './index.html' }, 'Main menu'))));
} else {
  run(loaded.season, params.get('show') === 'region' ? loaded.season : loaded.season.world ?? loaded.season);
}

/** `saved` is what the slot holds: `season` itself, or the regional season its World Championship belongs to. */
function run(saved: SeasonRecord, season: SeasonRecord) {
  let mine = new Set(playerDrivers(season));
  const championship = championshipName(season);
  const team = season.teamId === null ? null : seasonTeam(season, season.teamId);
  /** A single event has no championship around it. */
  const full = season.calendar.length > 1;
  let busy: string | null = null;
  let problem: string | null = null;
  let offSeason: OffSeasonRun | null = null;
  /** The calls the player is setting, and for which race. */
  let draft: { raceId: string; calls: Record<string, RaceCalls> } | null = null;
  const clampEvent = (i: number) => Math.max(0, Math.min(season.events.length - 1, i));
  let shown = clampEvent(params.has('event') ? Number(params.get('event')) || 0 : (seasonState(season).current ?? season.events.length - 1));
  applyTheme(team);

  function save() {
    try {
      writeSlot(slot, saved);
      problem = null;
    } catch {
      problem = 'The browser would not save your season. Free some storage or delete an old save, or this progress is lost when you close the page.';
    }
  }

  // --- Which screen ----------------------------------------------------------------------------

  const route = () => decodeURIComponent(location.hash.slice(1)) || (full ? 'home' : 'weekend');
  function go(to: string) {
    if (route() === to) {
      render();
      scrollTo(0, 0);
    } else location.hash = to;
  }
  addEventListener('hashchange', () => {
    render();
    scrollTo(0, 0);
  });

  const isMine = (race: RacePlan) => !!race.grid?.some((id) => mine.has(id));
  const openCalls = (race: RacePlan) => go(`calls/${race.id}`);
  function showEvent(i: number) {
    shown = clampEvent(i);
    go('weekend');
  }

  const outcome = takeRaceOutcome();
  if (outcome && applyOutcome(season, outcome)) {
    save();
    shown = findRace(season, outcome.specId)!.event;
    history.replaceState(null, '', `#result/${outcome.specId}`);
  }
  if (joinOthers(season)) save();
  render();

  /** Races of the other regions since the last save. */
  let unsaved = 0;
  const openRounds = runOtherRegions(season, (roundDone) => {
    unsaved++;
    if (roundDone || unsaved >= 8) saveOthers();
    if (route() !== 'home') return;
    if (roundDone) render();
    else for (const o of season.others ?? []) document.getElementById(`region-${o.region}`)?.replaceChildren(...othersNews(season, o));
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

  // --- Racing ----------------------------------------------------------------------------------

  function start(race: RacePlan, how: 'watch' | 'skip') {
    if (busy) return;
    const calling = route() === `calls/${race.id}`;
    if (isMine(race) && !calling) return openCalls(race);
    if (calling && draft) {
      season.calls[race.id] = draft.calls;
      save();
    }
    if (how === 'watch') sendRaceToBroadcast(specFor(season, race.id, `./season.html?slot=${slot}&event=${findRace(season, race.id)!.event}`));
    else void working(async () => {
      await simulate(race.id);
      go(`result/${race.id}`);
    });
  }

  async function simulate(raceId: string) {
    const race = findRace(season, raceId)!.race;
    busy = `Simulating ${race.name}`;
    render();
    applyOutcome(season, await simulateInWorker(specFor(season, raceId, './')));
    save();
    openRounds();
  }

  /** Skip races in this event until one matches, or the event is over. */
  async function skipUntil(stop: (race: RacePlan) => boolean) {
    await working(async () => {
      for (;;) {
        const race = seasonState(season).events[shown].nextRace;
        if (!race) return go('weekend');
        if (stop(race)) return stop === isMine ? openCalls(race) : go('weekend');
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
      go('home');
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

  // --- The page --------------------------------------------------------------------------------

  function screen(ui: SeasonUi): HTMLElement {
    const [name, id] = route().split('/');
    const race = name === 'calls' || name === 'result' ? findRace(season, id)?.race : undefined;
    if (name === 'calls' && race?.grid && !race.result && isMine(race)) {
      if (draft?.raceId !== race.id) draft = { raceId: race.id, calls: structuredClone(callsFor(season, race)) };
      return callsScreen({ ...ui, calls: draft.calls }, id);
    }
    if (name === 'result' && race?.result) return resultScreen(ui, id);
    if (name === 'offseason' && saved.offSeason) return offSeasonScreen(ui);
    if (name === 'review' && isComplete(saved)) return reviewScreen(ui);
    if (name === 'transfers' && saved.transfers) return transfersScreen(ui, id);
    if (name === 'news' && season.midSeason) return newsScreen(ui, id);
    if (name === 'garage' && team) return garageScreen(ui, team.id);
    if (name === 'team') return garageScreen(ui, id);
    if (name === 'paddock') return paddockScreen(ui, id);
    if (full && name === 'calendar') return calendarScreen(ui, id);
    if (full && name === 'standings') return standingsScreen(ui, id);
    if (full && name === 'home') return homeScreen(ui);
    return weekendScreen(ui);
  }

  function render() {
    closeGarage();
    mine = new Set(playerDrivers(season));
    const st = seasonState(season);
    const here = route().split('/')[0];
    const tab = here === 'team' ? 'paddock' : here === 'calls' || here === 'result' ? 'weekend' : ['review', 'offseason', 'transfers', 'news'].includes(here) ? 'home' : here;
    const tabs = [full && ['home', 'Home'], ['weekend', 'Race weekend'], team && ['garage', 'Garage'], full && ['calendar', 'Calendar'], full && ['standings', 'Standings'], ['paddock', 'Paddock']].filter((x) => !!x) as [string, string][];
    root.replaceChildren(
      h('header', { class: 'topbar' },
        h('a', { class: 'brand', href: './index.html', title: 'Main menu' }, 'RallyX', h('span', {}, 'Manager')),
        h('nav', { class: 'main-nav', 'aria-label': 'Season' }, tabs.map(([to, label]) => h('a', { href: `#${to}`, 'aria-current': to === tab ? 'page' : undefined }, label))),
        h('span', { class: 'spacer' }),
        h('div', { class: 'event-name' }, eventName(season, shown), championship ? h('small', {}, championship) : null),
        weatherChip(season.calendar[shown].weather),
        team ? h('a', { class: 'my-team', href: '#garage', title: team.name }, logo(team, 40)) : h('span', { class: 'my-team tag' }, 'Spectator')),
      h('div', { class: 'alerts', role: 'status' }, problem ? h('p', { class: 'problem' }, problem) : null, busy ? h('p', { class: 'busy' }, busy, '…') : null),
      screen({
        slot, saved, season, st, mine, shown, go, render, showEvent, isMine, start, openCalls, calls: {},
        skipUntil: (stop) => void skipUntil(stop),
        skipSeason: () => void skipSeason(),
        addCar: (id) => {
          addPlayerCar(season, id);
          save();
          render();
        },
        setLivery: (id, livery) => {
          wearLivery(season, id, livery);
          save();
          if (problem) render();
        },
        decideSeat: (seat, decision) => {
          decideSeat(season, seat, decision);
          save();
          render();
        },
        beginWorld: (sim) => {
          startWorld(season);
          save();
          // Without a save the next page would not find it. The problem is on screen.
          if (problem) return render();
          location.href = `./season.html?slot=${slot}${sim ? '&sim=1' : ''}`;
        },
        beginOffSeason: () => {
          saved.offSeason = { team: saved.teamId!, steps: [] };
          save();
          go('offseason');
        },
        offSeason: () => (offSeason ??= runOffSeason(saved, winterAfter(saved))),
        decide: (decisions) => {
          decide((offSeason ??= runOffSeason(saved, winterAfter(saved))), decisions);
          saved.offSeason!.steps.push(decisions);
          save();
          render();
          scrollTo(0, 0);
        },
        beginNext: () => {
          try {
            continueSeason(slot, saved, saved.offSeason?.team ?? saved.teamId);
          } catch (err) {
            console.error(err);
            problem = 'The next season could not be saved. Free some storage or delete an old save, then try again.';
            return render();
          }
          location.href = `./season.html?slot=${slot}`;
        },
      }));
    if (busy) root.querySelectorAll('main button').forEach((b) => ((b as HTMLButtonElement).disabled = true));
  }
}
