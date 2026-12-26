/**
 * Race view: simulates a race up front, then only plays the timeline back.
 * The parts live in src/broadcast/; this file wires them to the page.
 *
 * ?spec=pending shows the race the Series lane handed over (src/contracts/raceSpec.ts).
 * ?spec=demo hands itself a sample one, to try that without the Series pages.
 * Otherwise it is a quick race:
 *   ?track=track-01&seed=1&laps=5&cars=10&weather=dry|damp|wet
 * Both take ?t=<seconds>&speed=1|2|4&cam=tv|<one of CAM_MODES>&car=<index>&paused=1
 * and ?director=debug to see what the director is thinking.
 */
import { Vector3 } from 'three';
import { MusicPlayer, type MusicMoment } from '../audio/music/musicPlayer';
import { SoundPlayer } from '../audio/player';
import { RaceSound } from '../audio/raceSound';
import type { Volumes } from '../audio/volumes';
import { AdaptiveResolution } from '../broadcast/adaptive';
import { CAM_MODES, CameraRig, type CamMode } from '../broadcast/cameraRig';
import { CarField } from '../broadcast/carField';
import { PlaybackClock } from '../broadcast/clock';
import { Director } from '../broadcast/director';
import { DirectorDebug } from '../broadcast/directorDebug';
import { setUpFullscreen } from '../broadcast/fullscreen';
import { Overlays, WIPE_COVERS } from '../broadcast/overlays';
import { Replays, type Incident } from '../broadcast/replays';
import { pendingSession, quickSession, returnToSeries, sendDemoRace, type RaceSession } from '../broadcast/session';
import { dustColour } from '../render/dust';
import { Effects } from '../render/effects';
import { captureCanvas, createStage } from '../render/stage';
import { TEAMS } from '../sim/field';
import { KNOBS } from '../sim/knobs';
import { initPhysics } from '../sim/physics';
import { createSimContext, simulateRace } from '../sim/raceSim';
import { standingsAt } from '../sim/timelineReader';
import type { RaceTimeline, Weather } from '../sim/types';
import { Track } from '../track/track';
import { TRACKS, trackDef, trackName } from '../track/tracks';

const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

if (params.get('spec') === 'demo') sendDemoRace();

const pending = pendingSession(params);
const track = new Track(trackDef(pending?.trackId ?? params.get('track')));
const laps = Number(params.get('laps') ?? 5);
const carCount = Math.min(track.def.grid.slots, Number(params.get('cars') ?? 10));
const WEATHERS: Weather[] = ['dry', 'damp', 'wet'];
/** The scene is built for it, so it stays the same until the page reloads. */
const weather: Weather = pending?.weather ?? WEATHERS.find((w) => w === params.get('weather')) ?? 'dry';
const quickRace = (seed: number) => quickSession({ track, weather, trackName: trackName(track.def), seed, laps, cars: carCount });
const randomSeed = () => Math.floor(Math.random() * 1e6);

const stage = createStage($<HTMLCanvasElement>('view'), track, TEAMS.map((t) => t.colours), weather);
const { renderer, scene, camera } = stage;
const ctx = createSimContext(track);
const effects = new Effects();
effects.light = stage.particleLight;
effects.dust = dustColour(track.def);
scene.add(effects.object);

const clock = new PlaybackClock();
clock.speed = Number(params.get('speed') ?? 1);
clock.paused = params.get('paused') === '1';
const field = new CarField(scene, effects, track, weather);
const rig = new CameraRig(stage, effects, track);
const speaker = new SoundPlayer();
const sound = new RaceSound(track, (m) => speaker.send(m));
const music = new MusicPlayer(track.def.id, speaker);
let session: RaceSession;
let tl: RaceTimeline;
let director: Director;
const debug = params.get('director') === 'debug' ? new DirectorDebug() : null;
/** The director chooses the cameras; false once the viewer picks one. */
let tv = true;
/** The director's current shot is what the rig is showing. */
let onAir = false;
let replays: Replays;
/** The clips playing are the top moments after the race, not an instant replay. */
let reel = false;
/** The race ran to its end, so the top moments are done or not wanted. */
let reelDone = false;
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
  topMoments: () => startReplay(replays.top, true),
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
  replays = new Replays(tl, track, rig.spots, director.moments);
  onAir = false;
  sound.setRace(tl, s.setup.entries);
  music.setRace(tl);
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

// --- Replays -----------------------------------------------------------------------------------------

/** A change of scene waiting for the wipe to cover the picture. */
let behindWipe: { left: number; go: () => void } | null = null;
function wipeTo(go: () => void) {
  overlays.wipe();
  behindWipe = { left: WIPE_COVERS, go };
}

function startReplay(incidents: Incident[], asReel = false) {
  if (!incidents.length) {
    if (asReel) reelDone = true;
    return;
  }
  wipeTo(() => {
    reel = asReel;
    overlays.hideResults();
    replays.play(incidents, director.plan(1));
  });
}

/** Back to the race where it was left, or on to the results after the reel. */
function endReplay() {
  wipeTo(() => {
    replays.stop();
    if (reel) reelDone = true;
    reel = false;
    field.preroll(tl, clock.t);
    if (tv) onAir = false;
    else rig.setMode(camSelect.value as CamMode);
    director.reset();
  });
}

function replayLast() {
  const last = replays.lastBefore(clock.t);
  if (last && !reel && !behindWipe) startReplay([last]);
}
$('replay').onclick = replayLast;
$('replay-skip').onclick = endReplay;
$('restart').onclick = () => seek(0);
$('skip').onclick = () => {
  // During the reel the race is over already: this is its skip button too.
  if (reel) endReplay();
  else clock.skipToEnd();
};

if (pending) {
  // The Series lane chose this race: no switching to another one.
  $('quick-race').hidden = true;
} else {
  // Track and weather pickers: a different track or weather is a different scene, so reload with it.
  const sel = $<HTMLSelectElement>('track');
  for (const t of TRACKS) sel.add(new Option(trackName(t), t.id, false, t.id === track.def.id));
  const sky = $<HTMLSelectElement>('weather-pick');
  sky.value = weather;
  sel.onchange = sky.onchange = () => {
    const q = new URLSearchParams({ track: sel.value });
    if (sky.value !== 'dry') q.set('weather', sky.value);
    if (params.has('laps')) q.set('laps', String(laps));
    location.search = q.toString();
  };
  $('new-race').onclick = startNewRace;
}

// Sound: a button that opens the volumes. It stays off until the browser allows it, which takes a click on this site.
const soundButton = $<HTMLButtonElement>('sound-button');
const soundPanel = $('sound-panel');
const volumeSliders = [...soundPanel.querySelectorAll<HTMLInputElement>('[data-volume]')];
speaker.onChange = () => {
  soundButton.textContent = speaker.muted ? '🔇' : '🔊';
  $('mute').textContent = speaker.muted ? 'Unmute' : 'Mute all';
  for (const s of volumeSliders) {
    const v = speaker.volumes[s.dataset.volume as keyof Volumes];
    s.value = String(v);
    (s.nextElementSibling as HTMLOutputElement).value = `${Math.round(v * 100)}%`;
  }
  $('sound-hint').hidden = speaker.muted || !speaker.blocked;
};
speaker.onChange();
function openSound(open: boolean) {
  soundPanel.hidden = !open;
  soundButton.setAttribute('aria-expanded', String(open));
}
soundButton.onclick = () => openSound(soundPanel.hidden !== false);
window.addEventListener('pointerdown', (e) => {
  if (!$('sound').contains(e.target as Node)) openSound(false);
});
$('mute').onclick = () => speaker.toggleMute();
$('sound-reset').onclick = () => speaker.reset();
for (const s of volumeSliders) {
  s.oninput = () => speaker.setVolume(s.dataset.volume as keyof Volumes, Number(s.value));
  // Let go of the slider, so the controls can fade and the keys work.
  s.onchange = () => s.blur();
}

setUpFullscreen($<HTMLButtonElement>('fullscreen'));

// A clicked or tapped button lets go, so the controls can fade. From the keyboard it keeps its place.
$('controls').addEventListener('click', (e) => {
  if (e.detail > 0) (e.target as Element).closest('button')?.blur();
});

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
  // A focused button or menu handles its own keys.
  if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    setPaused(!clock.paused);
  }
  if (e.key === 'm' || e.key === 'M') speaker.toggleMute();
  if (e.key === 'n' || e.key === 'N') speaker.toggleMusic();
  if (e.key === 'r' || e.key === 'R') replayLast();
  if (e.key === 'Escape' && !soundPanel.hidden) openSound(false);
  else if (e.key === 'Escape' && replays.active) endReplay();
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
    // A shot has just ended: the moment for an instant replay of what it (or another car) went through.
    if (next !== shot && onAir && clock.speed <= 2 && pickedCar === null) {
      const due = replays.takeDue(clock.t);
      if (due) {
        startReplay([due]);
        rig.update(tl, clock.t, shot.car, dt);
        return shot.car;
      }
    }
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

/** What this moment sounds like from where the camera is. */
function hear(t: number, passed: number, dt: number, car: number) {
  camera.getWorldDirection(looking);
  const { x, y, z } = camera.position;
  sound.update(t, passed, dt, passed > 0 && dt > 0 ? passed / dt : 1, car, { x, y, z, fx: looking.x, fy: looking.y, fz: looking.z, fov: camera.fov });
}
const looking = new Vector3();

/** What the soundtrack needs to know: it plays on through replays, and stops with the results. */
function musicMoment(): MusicMoment {
  const waiting = replays.active || behindWipe !== null;
  const mode = clock.paused ? 'hold' : clock.finished && reelDone && !waiting ? 'off' : reel && replays.active ? 'reel' : 'race';
  return { t: clock.t, rate: waiting ? 0 : clock.speed, mode };
}

/** One frame of a replay: the race time it covered, or null when there is nothing (more) to replay. */
function stepReplay(dt: number): number | null {
  const now = replays.update(dt);
  if (!now) return null;
  if (now.cut) {
    field.preroll(tl, now.t);
    rig.cutTo(now.shot.cam, now.shot.spot);
  }
  field.update(tl, now.t, now.passed);
  rig.update(tl, now.t, now.shot.car, dt);
  if (dt > 0) hear(now.t, now.passed, dt, now.shot.car);
  overlays.replay(replays.clip, reel);
  return now.passed;
}

/** Draw the frame, with the rain falling at the speed the race is shown at. */
function draw(dt: number, passed: number) {
  stage.rain?.update(Math.min(dt, passed), camera);
  renderer.render(scene, camera);
}

function step(dt: number, play: boolean) {
  stage.resize();
  if (clock.takeJump()) {
    reel = false;
    behindWipe = null;
    // Skipping to the result means the result, not a reel first.
    reelDone = clock.finished;
    replays.jumped(clock.t);
    field.preroll(tl, clock.t);
    rig.snap();
    director.reset();
    leaderSince = -Infinity;
    overlays.jumped();
  }
  if (behindWipe && (behindWipe.left -= dt) <= 0) {
    const { go } = behindWipe;
    behindWipe = null;
    go();
  }
  if (behindWipe) {
    // The old scene holds still while the wipe comes across.
    draw(dt, 0);
    return;
  }
  if (replays.active) {
    const passed = stepReplay(play ? dt : 0);
    if (passed === null) endReplay();
    draw(dt, passed ?? 0);
    return;
  }
  overlays.replay(null, false);
  const passed = clock.advance(dt, play);
  field.update(tl, clock.t, passed);
  const car = aimCamera(dt);
  // Paused, or over with the results up: silence.
  if (passed > 0) hear(clock.t, passed, dt, car);
  overlays.update({ t: clock.t, dt, speed: clock.speed, car, picked: pickedCar, results: clock.finished && reelDone });
  if (clock.finished && !reelDone && !behindWipe) startReplay(replays.top, true);
  debug?.update(director, clock.t, clock.speed, pickedCar, session.setup.entries);
  draw(dt, passed);
}

const resolution = new AdaptiveResolution(renderer);
let last = performance.now();
function frame(now: number) {
  resolution.frame(now - last);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt, !clock.paused);
  music.update(musicMoment());
  requestAnimationFrame(frame);
}

void loadRace(pending ?? quickRace(Number(params.get('seed') ?? randomSeed())), Number(params.get('t') ?? 0)).then(() => {
  document.body.dataset.ready = '1';
  requestAnimationFrame(frame);
}, (err: unknown) => {
  console.error(err);
  overlays.failed(`This race can't be shown: ${err instanceof Error ? err.message : String(err)}.`, pending?.spec?.returnUrl ?? './race.html');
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
  sound,
  speaker,
  music,
  /** Draw calls and triangles in the last frame. */
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  get replays() {
    return replays;
  },
  get director() {
    return director;
  },
  capture: (name: string) => captureCanvas(renderer, () => renderer.render(scene, camera), name),
};
Object.assign(window, { race: api });
