/** The graphics over the picture. Each part has its own file; this puts them together. */
import type { Weather } from '../contracts/raceSpec';
import { teamOf } from '../sim/field';
import { leaderLap, standingsAt } from '../sim/timelineReader';
import type { RaceTimeline } from '../sim/types';
import type { Track } from '../track/track';
import { $, esc, setClass, setText } from './dom';
import { NameCard } from './nameCard';
import { Popups } from './popups';
import { showResults } from './resultsCard';
import type { RaceSession } from './session';
import type { Shot } from './shotPlan';
import { teamLogo } from './teamMark';
import { Tower } from './tower';
import { TrackMap } from './trackMap';
import type { MomentKind } from './tuning';

export interface OverlayActions {
  /** A click on a car in the tower. */
  pickCar(car: number): void;
  /** The viewer is done with a race the Series lane handed over. */
  continueSeries(): void;
  topMoments(): void;
  newRace(): void;
}

export interface OnScreen {
  t: number;
  /** Real seconds since the last frame. */
  dt: number;
  speed: number;
  /** The car in the picture. */
  car: number;
  /** The car the viewer picked, if any. */
  picked: number | null;
  /** The race is over and nothing else is on: show the results. */
  results: boolean;
}

/** Seconds into the wipe when the picture is fully covered (see broadcast.css). */
export const WIPE_COVERS = 0.27;
/** Times and gaps change this often (s): every frame is too fast to read. */
const TIMING_EVERY = 0.2;

const REPLAY_TITLES: Partial<Record<MomentKind, string>> = {
  spin: 'Spin',
  contact: 'Contact',
  overtake: 'Overtake',
  lead: 'Lead change',
  failure: 'Mechanical trouble',
  landing: 'Heavy landing',
  stall: 'Stall',
  'jump-start': 'Jump start',
  finish: 'The win',
  'photo-finish': 'Photo finish',
};

const CLOUD = '<path d="M7 17.5h9.5a4 4 0 0 0 .6-7.95A5.6 5.6 0 0 0 6.4 10.6 3.5 3.5 0 0 0 7 17.5z"/>';
const WEATHER: Record<Weather, string> = {
  dry: '<circle cx="12" cy="12" r="4.6"/><path class="ray" d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  damp: `<g transform="translate(0 -1)">${CLOUD}</g><path class="ray" d="M12 19v2.5"/>`,
  wet: `<g transform="translate(0 -4)">${CLOUD}</g><path class="ray" d="M8 16.5 6.8 20.5M12.6 16.5l-1.2 4M17.2 16.5l-1.2 4"/>`,
};

export class Overlays {
  private readonly tower: Tower;
  private readonly popups = new Popups();
  private readonly nameCard = new NameCard();
  private readonly map: TrackMap;
  private resultsShown = false;
  private replayKey = '';
  private sinceTiming = Infinity;
  private session!: RaceSession;
  private tl!: RaceTimeline;

  constructor(
    track: Track,
    private readonly actions: OverlayActions,
  ) {
    this.tower = new Tower(actions.pickCar);
    this.map = new TrackMap(track);
  }

  setLoading(on: boolean) {
    $('loading').hidden = !on;
  }

  /** The race can't run. Say why, with a way back. */
  failed(why: string, backUrl: string) {
    const el = $('loading');
    el.hidden = false;
    el.innerHTML = `<div><p>${esc(why)}</p><p><a>Go back</a></p></div>`;
    el.querySelector('a')!.href = backUrl;
  }

  /** Start showing a new race. */
  setRace(session: RaceSession, tl: RaceTimeline) {
    this.session = session;
    this.tl = tl;
    const { entries } = session.setup;
    $('race-name').textContent = session.raceName;
    $('event-name').textContent = session.eventName ?? '';
    $('event-name').hidden = !session.eventName;
    const w = $('weather');
    w.hidden = !session.weather;
    if (session.weather) w.innerHTML = `<svg viewBox="0 0 24 24">${WEATHER[session.weather] ?? ''}</svg><span></span>`;
    if (session.weather) w.querySelector('span')!.textContent = session.weather;
    this.tower.setRace(entries, session.focusDriverIds);
    this.popups.setRace(tl, entries);
    this.map.setRace(entries);
    this.jumped();
  }

  /** Playback jumped: refresh everything at once, without animating the change. */
  jumped() {
    this.hideResults();
    this.sinceTiming = Infinity;
    this.tower.settle();
    this.nameCard.hide();
  }

  update({ t, dt, speed, car, picked, results }: OnScreen) {
    const { tl } = this;
    const { entries } = this.session.setup;
    this.sinceTiming += dt;
    if (this.sinceTiming >= TIMING_EVERY) {
      this.sinceTiming = 0;
      this.tower.update(tl, t, car, picked);
    }
    const racing = t >= tl.startTime;
    const leader = standingsAt(tl, t)[0];
    setText($('lap'), !racing ? 'Grid' : leader.finished ? 'Finish' : `Lap ${leaderLap(tl, t)}/${tl.laps}`);
    setClass($('lap'), 'final', racing && !leader.finished && tl.laps > 1 && leaderLap(tl, t) === tl.laps);
    const rt = Math.max(0, t - tl.startTime);
    setText($('clock'), `${Math.floor(rt / 60)}:${(rt % 60).toFixed(1).padStart(4, '0')}`);

    this.lights(t);
    this.popups.update(t, speed);
    this.map.update(tl, t, car);

    const done = t >= tl.endTime;
    // Not over the start, where the picture is of the whole grid.
    if (t < tl.startTime + 3 || done) this.nameCard.hide();
    else this.nameCard.update(entries, car, standingsAt(tl, t).find((s) => s.car === car)!.position, dt, tl.weather);
    if (results && !this.resultsShown) {
      this.resultsShown = true;
      showResults(this.session, tl, this.actions);
    }
  }

  /** Sweep a wipe across the picture. It covers everything WIPE_COVERS seconds in. */
  wipe() {
    const el = $('wipe');
    el.classList.remove('run');
    void el.offsetWidth;
    el.classList.add('run');
  }

  hideResults() {
    this.resultsShown = false;
    $('results').hidden = true;
  }

  /** The REPLAY bug and what the clip is, or null when the race is live again. */
  replay(clip: { shot: Shot; index: number; count: number } | null, reel: boolean) {
    const key = clip ? `${clip.index}|${clip.shot.from}|${reel}` : '';
    if (key === this.replayKey) return;
    this.replayKey = key;
    document.body.classList.toggle('replay', clip !== null);
    if (!clip) return;
    this.nameCard.hide();
    const { moment } = clip.shot;
    const { entries } = this.session.setup;
    const named = (c: number) => `${teamLogo(teamOf(entries[c].driver))}${esc(entries[c].driver.name)}`;
    const who = moment.rival === undefined ? named(moment.car) : `${named(moment.car)}<em>/</em>${named(moment.rival)}`;
    $('replay-bug').innerHTML = `<b>${reel ? `Top moments ${clip.index + 1}/${clip.count}` : 'Replay'}</b><span>${esc(REPLAY_TITLES[moment.kind] ?? '')}</span><span class="who">${who}</span>`;
    setText($('replay-skip'), reel ? 'Skip to results' : 'Back to the race');
  }

  private lights(t: number) {
    const el = $('lights');
    const { startTime } = this.tl;
    const show = t < startTime;
    setClass(el, 'show', show);
    if (!show) return;
    const on = Math.min(5, Math.floor((t / startTime) * 6));
    for (let i = 0; i < 5; i++) setClass(el.children[i], 'on', i < on);
  }
}
