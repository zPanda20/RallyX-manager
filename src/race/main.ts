/**
 * Race view: simulates a race up front, then only plays the timeline back.
 * The parts live in src/broadcast/; this file wires them to the page.
 *
 * ?spec=pending shows the race the Series lane handed over (src/contracts/raceSpec.ts).
 * ?spec=demo hands itself a sample one, to try that without the Series pages.
 * Otherwise it is a quick race:
 *   ?track=track-01&seed=1&laps=5&cars=10
 * Both take ?t=<seconds>&speed=1|2|4&cam=tv|<one of CAM_MODES>&car=<index>&paused=1
 * and ?director=debug to see what the director is thinking.
 */
import { CAM_MODES, CameraRig, type CamMode } from '../broadcast/cameraRig';
import { CarField } from '../broadcast/carField';
import { PlaybackClock } from '../broadcast/clock';
import { Director } from '../broadcast/director';
import { DirectorDebug } from '../broadcast/directorDebug';
import { Overlays } from '../broadcast/overlays';
import { pendingSession, quickSession, returnToSeries, sendDemoRace, type RaceSession } from '../broadcast/session';
import { Effects } from '../render/effects';
import { captureCanvas, createStage } from '../render/stage';
import { TEAMS } from '../sim/field';
import { KNOBS } from '../sim/knobs';
import { initPhysics } from '../sim/physics';
import { createSimContext, simulateRace } from '../sim/raceSim';
import { standingsAt } from '../sim/timelineReader';
import type { RaceTimeline } from '../sim/types';
import { Track } from '../track/track';
import { TRACKS, trackDef, trackName } from '../track/tracks';

const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

if (params.get('spec') === 'demo') sendDemoRace();

const pending = pendingSession(params);
const track = new Track(trackDef(pending?.trackId ?? params.get('track')));
const laps = Number(params.get('laps') ?? 5);
const carCount = Math.min(12, Number(params.get('cars') ?? 10));
const quickRace = (seed: number) => quickSession({ trackId: track.def.id, trackName: trackName(track.def), seed, laps, cars: carCount });
const randomSeed = () => Math.floor(Math.random() * 1e6);

const stage = createStage($<HTMLCanvasElement>('view'), track, TEAMS.map((t) => t.colours));
const { renderer, scene, camera } = stage;
const ctx = createSimContext(track);
const effects = new Effects();
scene.add(effects.object);

const clock = new PlaybackClock();
clock.speed = Number(params.get('speed') ?? 1);
clock.paused = params.get('paused') === '1';
const field = new CarField(scene, effects);
const rig = new CameraRig(stage, effects, track);
let session: RaceSession;
let tl: RaceTimeline;
let director: Director;
const debug = params.get('director') === 'debug' ? new DirectorDebug() : null;
/** The director chooses the cameras; false once the viewer picks one. */
let tv = true;
/** The director's current shot is what the rig is showing. */
let onAir = false;
/** The car the viewer picked, or null to let the director choose. */
let pickedCar: number | null = params.has('car') ? Number(params.get('car')) : null;
const focus = () => pickedCar ?? leader;
/** Who the viewer's own camera follows when they haven't picked a car. */
let leader = 0;
let leaderSince = 0;

const overlays = new Overlays(track, {
  pickCar(car) {
    pickedCar = pickedCar === car ? null : car;
    rig.snap();
  },
  continueSeries() {
    if (session.spec) returnToSeries(session.spec, tl, clock.skipped);
  },
  newRace: startNewRace,
});

// --- Race setup --------------------------------------------------------------------

async function loadRace(s: RaceSession, from = 0) {
  overlays.setLoading(true);
  await new Promise((r) => setTimeout(r, 30));
  await initPhysics();
  const t0 = performance.now();
  const timeline = simulateRace(ctx, s.setup, KNOBS);
  console.info(`race simulated in ${(performance.now() - t0).toFixed(0)} ms`);
  await field.setEntries(s.setup.entries);
  session = s;
  tl = timeline;
  clock.end = tl.endTime;
  clock.seek(from);
  director = new Director(tl, track, rig.spots, s.setup.entries.flatMap((e, i) => (s.focusDriverIds.includes(e.driver.id) ? [i] : [])));
  onAir = false;
  overlays.setRace(session, tl);
  overlays.setLoading(false);
}

function startNewRace() {
  void loadRace(quickRace(randomSeed()));
}

// --- Controls --------------------------------------------------------------------------------------

const speedButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-speed]')];
function setSpeed(v: number) {
  clock.speed = v;
  for (const b of speedButtons) b.classList.toggle('active', Number(b.dataset.speed) === v);
}
for (const b of speedButtons) b.onclick = () => setSpeed(Number(b.dataset.speed));
setSpeed(clock.speed);

type CamChoice = CamMode | 'tv';
function setCam(c: CamChoice) {
  tv = c === 'tv';
  if (c !== 'tv') rig.setMode(c);
  // Cut to the director's shot, not at the end of whatever it was showing before.
  else director?.reset();
}
const firstCam: CamChoice = CAM_MODES.find((m) => m === params.get('cam')) ?? 'tv';
setCam(firstCam);
const camSelect = $<HTMLSelectElement>('cam');
for (const o of [...camSelect.options]) if (o.value !== 'tv' && !rig.has(o.value as CamMode)) o.remove();
camSelect.value = firstCam;
camSelect.onchange = () => setCam(camSelect.value as CamChoice);

function setPaused(p: boolean) {
  clock.paused = p;
  $('play').textContent = p ? '▶' : '⏸';
}
setPaused(clock.paused);
$('play').onclick = () => setPaused(!clock.paused);

function seek(t: number) {
  clock.seek(t);
}
$('restart').onclick = () => seek(0);
$('skip').onclick = () => clock.skipToEnd();

if (pending) {
  // The Series lane chose this race: no switching to another one.
  $('quick-race').hidden = true;
} else {
  // Track picker: a different track is a different scene, so reload with it.
  const sel = $<HTMLSelectElement>('track');
  for (const t of TRACKS) sel.add(new Option(trackName(t), t.id, false, t.id === track.def.id));
  sel.onchange = () => {
    const q = new URLSearchParams({ track: sel.value });
    if (params.has('laps')) q.set('laps', String(laps));
    location.search = q.toString();
  };
  $('new-race').onclick = startNewRace;
}

// The controls fade out while the mouse is still.
let idle = 0;
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle = window.setTimeout(() => document.body.classList.add('idle'), 3000);
}
for (const type of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(type, wake);
wake();

window.addEventListener('keydown', (e) => {
  if (e.key === ' ') setPaused(!clock.paused);
  const n = '1234567890'.indexOf(e.key);
  if (n >= 0 && n < field.cars.length) {
    pickedCar = n;
    rig.snap();
  }
});

// --- Loop ---------------------------------------------------------------------------------------------

/** Point the camera for this frame. Returns the car it is on. */
function aimCamera(dt: number): number {
  if (tv) {
    const { shot } = director;
    const next = director.update(clock.t, dt, clock.speed, pickedCar);
    if (next !== shot || !onAir) rig.cutTo(next.cam, next.spot);
    onAir = true;
    rig.update(tl, clock.t, next.car, dt);
    return next.car;
  }
  onAir = false;
  followLeader();
  rig.update(tl, clock.t, focus(), dt, pickedCar === null);
  return focus();
}
/** A new leader has to stay there for 2 s before the viewer's camera moves to them. */
function followLeader() {
  const now = standingsAt(tl, clock.t)[0].car;
  if (now === leader) leaderSince = clock.t;
  else if (clock.t - leaderSince > 2) {
    leader = now;
    leaderSince = clock.t;
  }
}

function step(dt: number, play: boolean) {
  stage.resize();
  if (clock.takeJump()) {
    effects.clear();
    rig.snap();
    director.reset();
    leaderSince = -Infinity;
    overlays.jumped();
  }
  const passed = clock.advance(dt, play);
  field.update(tl, clock.t, passed);
  const car = aimCamera(dt);
  overlays.update({ t: clock.t, dt, speed: clock.speed, car, picked: pickedCar });
  debug?.update(director, clock.t, clock.speed, pickedCar, session.setup.entries);
  renderer.render(scene, camera);
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt, !clock.paused);
  requestAnimationFrame(frame);
}

void loadRace(pending ?? quickRace(Number(params.get('seed') ?? randomSeed())), Number(params.get('t') ?? 0)).then(() => {
  document.body.dataset.ready = '1';
  requestAnimationFrame(frame);
});

/** For the console, tests and screenshots. */
const api = {
  get tl() {
    return tl;
  },
  entries: () => session.setup.entries,
  seek,
  setPaused,
  setCam(m: CamChoice, car: number | null = null) {
    setCam(m);
    camSelect.value = m;
    pickedCar = car;
  },
  /** Play `seconds` of race time in fixed 30 fps frames right now. */
  play(seconds: number) {
    const n = Math.round((seconds / clock.speed) * 30);
    for (let i = 0; i < n; i++) step(1 / 30, true);
  },
  rig,
  get director() {
    return director;
  },
  capture: (name: string) => captureCanvas(renderer, () => renderer.render(scene, camera), name),
};
Object.assign(window, { race: api });
