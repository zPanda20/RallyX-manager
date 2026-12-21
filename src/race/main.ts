import * as THREE from 'three';
import carUrl from '../../assets/cars/rally-car-01.glb?url';
import { loadCarTemplate } from '../car/carModel';
import { RaceCar } from '../car/raceCar';
import { resolveLivery } from '../livery/liveries';
import { Effects } from '../render/effects';
import { captureCanvas, castShadows, createStage } from '../render/stage';
import { DRIVERS, TEAMS, drawGrid, pickField, teamOf } from '../sim/field';
import { KNOBS } from '../sim/knobs';
import { initPhysics } from '../sim/physics';
import { createSimContext, simulateRace } from '../sim/raceSim';
import { leaderLap, sampleCar, standingsAt, type CarSample } from '../sim/timelineReader';
import { FLAG, type Entry, type RaceEvent, type RaceTimeline } from '../sim/types';
import { Track } from '../track/track';
import { TRACKS, trackDef, trackName } from '../track/tracks';

/**
 * Race view: simulates a race up front, then only plays the timeline back.
 * URL params: ?track=track-01&seed=1&laps=5&cars=10&t=<seconds>&speed=1|2|4&cam=chase|heli&car=<index>&paused=1
 */

const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');

const track = new Track(trackDef(params.get('track')));
const TRACK_NAME = trackName(track.def);
const teamColours = TEAMS.map((t) => t.colours);
const stage = createStage(canvas, track, teamColours);
const { renderer, scene, camera } = stage;
const ctx = createSimContext(track);
const effects = new Effects();
scene.add(effects.object);

let seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e6));
const laps = Number(params.get('laps') ?? 5);
const carCount = Math.min(12, Number(params.get('cars') ?? 10));
let entries: Entry[] = [];
let tl: RaceTimeline;
let cars: RaceCar[] = [];
let playT = Number(params.get('t') ?? 0);
let speed = Number(params.get('speed') ?? 1);
let paused = params.get('paused') === '1';
let camMode: 'chase' | 'heli' = (params.get('cam') as 'chase' | 'heli') ?? 'chase';
let focusCar: number | null = params.has('car') ? Number(params.get('car')) : null;
let autoFocus = focusCar === null ? 0 : focusCar;
let autoFocusSince = 0;
let resultsShown = false;

// --- Race setup --------------------------------------------------------------------

async function newRace(s: number) {
  seed = s;
  $('loading').hidden = false;
  await new Promise((r) => setTimeout(r, 30));
  entries = drawGrid(pickField(DRIVERS, carCount, seed), seed);
  await initPhysics();
  const t0 = performance.now();
  tl = simulateRace(ctx, { seed, laps, entries }, KNOBS);
  console.info(`race simulated in ${(performance.now() - t0).toFixed(0)} ms`);
  await placeCars();
  $('race-name').textContent = `${TRACK_NAME} · Race ${seed}`;
  resultsShown = false;
  $('results').hidden = true;
  $('loading').hidden = true;
  snap = true;
  effects.clear();
  buildTower();
}

let template: Awaited<ReturnType<typeof loadCarTemplate>> | null = null;
async function placeCars() {
  template ??= await loadCarTemplate(carUrl);
  for (const c of cars) {
    scene.remove(c.object);
    c.dispose();
  }
  cars = [];
  for (const e of entries) {
    const car = new RaceCar(template);
    const team = teamOf(e.driver);
    await car.applyLivery(resolveLivery({ driverId: e.driver.id, teamId: e.driver.team, teamColours: team?.colours }));
    car.setNumber(e.driver.number);
    castShadows(car.object);
    scene.add(car.object);
    cars.push(car);
  }
}

// --- Overlays -------------------------------------------------------------------------

const rows: HTMLLIElement[] = [];
function buildTower() {
  const tower = $('tower');
  tower.innerHTML = '';
  rows.length = 0;
  entries.forEach((e, i) => {
    const li = document.createElement('li');
    const team = teamOf(e.driver);
    li.innerHTML = `<span class="pos"></span><span class="bar" style="background:${team?.colours[0] ?? '#888'}"></span><span class="num">${e.driver.number}</span><span class="code">${e.driver.code}</span><span class="joker">J</span><span class="gap"></span>`;
    li.title = `${e.driver.name} (${team?.name ?? ''}) · joker ${e.calls.joker} · ${e.calls.aggression === 'elbows' ? 'elbows out' : e.calls.aggression} · ${e.calls.start} start`;
    li.addEventListener('click', () => {
      focusCar = focusCar === i ? null : i;
      snap = true;
    });
    rows.push(li);
    tower.appendChild(li);
  });
}

function updateOverlays() {
  const st = standingsAt(tl, playT);
  const tower = $('tower');
  st.forEach((s, i) => {
    const li = rows[s.car];
    if (tower.children[i] !== li) tower.insertBefore(li, tower.children[i] ?? null);
    (li.querySelector('.pos') as HTMLElement).textContent = String(s.position);
    const j = li.querySelector('.joker') as HTMLElement;
    j.classList.toggle('done', s.jokerDone);
    j.classList.toggle('on', s.onJoker);
    const gap = li.querySelector('.gap') as HTMLElement;
    gap.textContent = s.retired ? 'DNF' : i === 0 ? (s.finished ? 'WIN' : 'Leader') : s.gap === null ? '' : `+${s.gap.toFixed(3)}`;
    li.classList.toggle('focus', s.car === currentFocus());
    li.classList.toggle('out', s.retired);
  });
  if (st[0].car !== autoFocus) {
    if (playT - autoFocusSince > 2) {
      autoFocus = st[0].car;
      autoFocusSince = playT;
    }
  } else autoFocusSince = playT;

  const lap = leaderLap(tl, playT);
  $('lap').textContent = playT < tl.startTime ? 'GRID' : st[0].finished ? 'FINISH' : `LAP ${lap}/${tl.laps}`;
  const rt = Math.max(0, playT - tl.startTime);
  $('clock').textContent = `${Math.floor(rt / 60)}:${(rt % 60).toFixed(1).padStart(4, '0')}`;

  // Start lights, then event banners.
  const banner = $('banner');
  if (playT < tl.startTime) {
    const on = Math.min(5, Math.floor((playT / tl.startTime) * 6));
    banner.className = 'show lights';
    banner.innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="light${i < on ? ' on' : ''}"></span>`).join('');
  } else {
    const recent = [...tl.events].reverse().find((e) => e.t <= playT && playT - e.t < 2.2 && bannerText(e));
    banner.className = recent ? 'show' : '';
    if (recent) banner.textContent = bannerText(recent)!;
  }

  const ticker = $('ticker');
  const shown = tl.events.filter((e) => e.t <= playT && tickerText(e)).slice(-6).reverse();
  const html = shown.map((e) => `<li class="${e.type}"><b>${label(e)}</b>${tickerText(e)}</li>`).join('');
  if (ticker.innerHTML !== html) ticker.innerHTML = html;

  if (playT >= tl.endTime && !resultsShown) showResults();
}

const code = (i: number) => entries[i].driver.code;
const name = (i: number) => entries[i].driver.name;
function label(e: RaceEvent) {
  const failure = e.note === 'puncture' ? 'PUNCTURE' : e.note === 'engine' ? 'ENGINE' : 'RETIRED';
  const labels: Record<RaceEvent['type'], string> = {
    overtake: 'OVERTAKE',
    contact: 'CONTACT',
    mistake: 'MISTAKE',
    'joker-in': 'JOKER',
    'joker-out': 'JOKER',
    'fastest-lap': 'FASTEST LAP',
    finish: 'FINISH',
    penalty: 'PENALTY',
    lap: 'LAP',
    'lights-out': 'START',
    lead: 'LEADER',
    spin: 'SPIN',
    failure,
    jump: 'JUMP',
    landing: 'LANDING',
    'jump-start': 'JUMP START',
    stall: 'STALL',
  };
  return labels[e.type];
}
function tickerText(e: RaceEvent): string | null {
  switch (e.type) {
    case 'overtake':
      return `${code(e.cars[0])} passes ${code(e.cars[1])} for P${e.value}`;
    case 'contact':
      return e.note === 'punt' ? `${code(e.cars[0])} punts ${code(e.cars[1])}` : `${code(e.cars[0])} and ${code(e.cars[1])} touch`;
    case 'mistake':
      return `${code(e.cars[0])} runs ${e.note?.includes('dirt') ? 'wide on the dirt' : 'wide'}`;
    case 'joker-in':
      return `${code(e.cars[0])} takes the joker (lap ${e.value})`;
    case 'joker-out':
      return `${code(e.cars[0])} rejoins P${e.value}`;
    case 'fastest-lap':
      return `${code(e.cars[0])} ${e.value!.toFixed(3)}`;
    case 'finish':
      return e.value === 1 ? `${name(e.cars[0])} wins!` : `${code(e.cars[0])} P${e.value}`;
    case 'penalty':
      return `${code(e.cars[0])} +${e.value} s (${e.note})`;
    case 'lights-out':
      return 'Lights out!';
    case 'lead':
      return `${code(e.cars[0])} takes the lead${e.note === 'joker' ? ' through the joker' : ''}`;
    case 'spin':
      return e.cars.length > 1 ? `${code(e.cars[0])} spun round by ${code(e.cars[1])}` : `${code(e.cars[0])} spins ${e.note ?? ''}`.trim();
    case 'failure':
      return e.note === 'puncture' ? `${code(e.cars[0])} has a puncture` : e.note === 'engine' ? `${code(e.cars[0])} loses power` : `${code(e.cars[0])} retires`;
    case 'landing':
      return `${code(e.cars[0])} lands heavily`;
    case 'jump-start':
      return `${code(e.cars[0])} jumps the start (+${e.value} s)`;
    case 'stall':
      return `${code(e.cars[0])} stalls on the grid`;
    default:
      return null;
  }
}
function bannerText(e: RaceEvent): string | null {
  const c0 = () => code(e.cars[0]);
  if (e.type === 'lights-out') return 'LIGHTS OUT';
  if (e.type === 'joker-in') return `JOKER · ${c0()}`;
  if (e.type === 'contact' && (e.value ?? 0) > 2.5) return `CONTACT · ${c0()} / ${code(e.cars[1])}`;
  if (e.type === 'spin') return `SPIN · ${c0()}`;
  if (e.type === 'failure') return `${label(e)} · ${c0()}`;
  if (e.type === 'jump-start') return `JUMP START · ${c0()}`;
  if (e.type === 'stall') return `STALL · ${c0()}`;
  if (e.type === 'lead') return `NEW LEADER · ${c0()}`;
  if (e.type === 'fastest-lap') return `FASTEST LAP · ${c0()} ${e.value!.toFixed(3)}`;
  if (e.type === 'finish' && e.value === 1) return `${name(e.cars[0]).toUpperCase()} WINS`;
  if (e.type === 'lap' && e.value === tl.laps) return 'FINAL LAP';
  return null;
}

function showResults() {
  resultsShown = true;
  const win = tl.results[0];
  const rowsHtml = tl.results
    .map((r) => {
      const e = entries[r.car];
      const team = teamOf(e.driver);
      const time = r.status === 'dnf' ? 'DNF' : r.position === 1 ? fmtTime(r.totalTime) : `+${(r.totalTime! - (win.totalTime ?? 0)).toFixed(3)}`;
      const pen = r.penalty ? ` <small>(+${r.penalty} s)</small>` : '';
      const moved = r.gridPosition - r.position;
      return `<tr><td>${r.position}</td><td>#${e.driver.number}</td><td>${e.driver.name}</td><td>${team?.name ?? ''}</td><td>${time}${pen}</td><td>${r.bestLap?.toFixed(3) ?? '-'}</td><td>L${r.jokerLap ?? '-'}</td><td>${moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : '–'}</td></tr>`;
    })
    .join('');
  $('results').innerHTML = `<div class="card"><h2>Result · ${TRACK_NAME} · Race ${seed}</h2><table><tr><th>Pos</th><th>No</th><th>Driver</th><th>Team</th><th>Time</th><th>Best lap</th><th>Joker</th><th>Grid</th></tr>${rowsHtml}</table><button id="close-results">Close</button> <button id="again">New race</button></div>`;
  $('results').hidden = false;
  $('close-results').onclick = () => ($('results').hidden = true);
  $('again').onclick = () => newRace(Math.floor(Math.random() * 1e6));
}
const fmtTime = (t: number | null) => (t === null ? '-' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);

// --- Cars and cameras ------------------------------------------------------------------------

const sample: CarSample = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, steer: 0, slide: 0, progress: 0, lap: 0, flags: 0, pitch: 0, roll: 0, smoke: 0 };
const emitAcc = new Map<string, number>();
const rearL = new THREE.Vector3();
const rearR = new THREE.Vector3();
const front = new THREE.Vector3();

/** How many particles to emit this frame for a steady rate (keeps the fraction per car and kind). */
function due(key: string, rate: number, dt: number): number {
  const acc = (emitAcc.get(key) ?? 0) + rate * dt;
  const n = Math.floor(acc);
  emitAcc.set(key, acc - n);
  return n;
}

function updateCars(dtPlay: number, prevT: number) {
  cars.forEach((car, i) => {
    sampleCar(tl, playT, i, sample);
    const o = car.object;
    let roll = sample.roll;
    let y = sample.y;
    if (sample.flags & FLAG.puncture) {
      // A flat corner: wobble and sit low.
      roll += Math.sin(playT * 17 + i) * 0.025 * Math.min(1, sample.speed / 8) - 0.03;
      y -= 0.04;
    }
    o.position.set(sample.x, y, sample.z);
    o.rotation.set(-sample.pitch, sample.yaw, roll, 'YXZ');
    car.car.steerFL.rotation.y = sample.steer;
    car.car.steerFR.rotation.y = sample.steer;
    for (const w of Object.values(car.car.wheels)) w.rotation.x += (sample.speed * dtPlay) / 0.33;
    if (dtPlay <= 0) return;

    // Effects.
    o.updateMatrixWorld();
    rearL.set(0.8, 0.25, -1.3).applyMatrix4(o.matrixWorld);
    rearR.set(-0.8, 0.25, -1.3).applyMatrix4(o.matrixWorld);
    const fx = Math.sin(sample.yaw);
    const fz = Math.cos(sample.yaw);
    const vx = fx * sample.speed;
    const vz = fz * sample.speed;
    const air = (sample.flags & FLAG.airborne) !== 0;
    if (sample.flags & FLAG.dirt && sample.speed > 3 && !air) {
      const n = due(`d${i}`, sample.speed * 1.1 + Math.abs(sample.slide) * 50, dtPlay);
      for (let k = 0; k < n; k++) {
        const p = k % 2 ? rearL : rearR;
        effects.emit('dust', 1, p.x, p.y, p.z, vx * 0.2, 0.6, vz * 0.2, 1.4);
      }
    }
    if (sample.flags & FLAG.tyreSmoke && !air) {
      const n = due(`t${i}`, 45, dtPlay);
      for (let k = 0; k < n; k++) {
        const p = k % 2 ? rearL : rearR;
        effects.emit('tyreSmoke', 1, p.x, p.y, p.z, vx * 0.1, 0.4, vz * 0.1, 0.8);
      }
    }
    if (sample.smoke > 0.05) {
      front.set(0, 1.0, 1.2).applyMatrix4(o.matrixWorld);
      effects.emit('smoke', due(`s${i}`, 26 * sample.smoke, dtPlay), front.x, front.y, front.z, vx * 0.3, 0.8, vz * 0.3, 0.5);
    }
    if (sample.flags & FLAG.scrape) {
      const n = due(`k${i}`, 120, dtPlay);
      effects.emit('spark', n, o.position.x, o.position.y + 0.3, o.position.z, vx * 0.6, 2, vz * 0.6, 3);
    }
  });

  // Bursts for events that happened during this frame.
  for (const e of tl.events) {
    if (e.t <= prevT || e.t > playT) continue;
    if (e.type === 'contact') {
      const a = cars[e.cars[0]].object.position;
      const b = cars[e.cars[1]].object.position;
      effects.emit('spark', 10 + Math.round(Math.min(30, (e.value ?? 1) * 6)), (a.x + b.x) / 2, (a.y + b.y) / 2 + 0.4, (a.z + b.z) / 2, 0, 2.5, 0, 3.5);
    }
    if (e.type === 'jump') {
      const s2 = sampleCar(tl, playT, e.cars[0], sample);
      const n = Math.round(18 + (e.value ?? 0.5) * 20);
      if (s2.flags & FLAG.dirt) effects.emit('dust', n, s2.x, s2.y, s2.z, Math.sin(s2.yaw) * s2.speed * 0.25, 1.2, Math.cos(s2.yaw) * s2.speed * 0.25, 2.5);
    }
    if (e.type === 'spin' || e.type === 'failure') {
      const s2 = sampleCar(tl, playT, e.cars[0], sample);
      if (!(s2.flags & FLAG.dirt)) effects.emit('tyreSmoke', 20, s2.x, s2.y + 0.2, s2.z, 0, 0.5, 0, 1.5);
    }
  }
  effects.update(dtPlay);
}

const currentFocus = () => focusCar ?? autoFocus;
let snap = true;
const camGoal = new THREE.Vector3();
const camSample: CarSample = { ...sample };
let camHeading = 0;
const lookGoal = new THREE.Vector3();
const look = new THREE.Vector3();
const fwd = new THREE.Vector3();
function updateCamera(dt: number) {
  const car = cars[currentFocus()];
  if (!car) return;
  const o = car.object;
  // Follow the direction of travel, not a spinning car's nose.
  const st = sampleCar(tl, playT, currentFocus(), camSample);
  const spinning = (st.flags & FLAG.spinning) !== 0;
  const target = spinning ? camHeading : st.yaw - st.slide * 0.6;
  let dh = target - camHeading;
  while (dh > Math.PI) dh -= 2 * Math.PI;
  while (dh < -Math.PI) dh += 2 * Math.PI;
  camHeading = snap ? target : camHeading + dh * Math.min(1, dt * 4);
  fwd.set(Math.sin(camHeading), 0, Math.cos(camHeading));
  if (camMode === 'chase') {
    camGoal.copy(o.position).addScaledVector(fwd, -8.8);
    camGoal.y = Math.max(camGoal.y, stage.built.groundAt(camGoal.x, camGoal.z) + 1) + 3.2;
    lookGoal.copy(o.position).addScaledVector(fwd, 6).add(new THREE.Vector3(0, 0.9, 0));
    camera.fov = 55;
  } else {
    // Helicopter: high and to the side of the focus car, looking down at it.
    camGoal.copy(o.position).addScaledVector(fwd, -28).add(new THREE.Vector3(fwd.z * 30, 42, -fwd.x * 30));
    lookGoal.copy(o.position).addScaledVector(fwd, 10);
    camera.fov = 45;
  }
  camera.updateProjectionMatrix();
  effects.setViewport(renderer.domElement.height, camera.fov);
  const a = snap ? 1 : 1 - Math.exp(-dt * (camMode === 'chase' ? 5 : 1.6));
  camera.position.lerp(camGoal, a);
  look.lerp(lookGoal, a);
  if (snap) look.copy(lookGoal);
  camera.lookAt(look);
  snap = false;
  stage.shadowAt(o.position, camMode === 'chase' ? 60 : 110);
}

// --- Controls --------------------------------------------------------------------------------------

const setActive = (sel: string, el: HTMLElement) => {
  document.querySelectorAll<HTMLElement>(sel).forEach((b) => b.classList.toggle('active', b === el));
};
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => {
  b.onclick = () => {
    speed = Number(b.dataset.speed);
    setActive('[data-speed]', b);
  };
  if (Number(b.dataset.speed) === speed) setActive('[data-speed]', b);
});
document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((b) => {
  b.onclick = () => {
    camMode = b.dataset.cam as 'chase' | 'heli';
    setActive('[data-cam]', b);
    snap = true;
  };
  if (b.dataset.cam === camMode) setActive('[data-cam]', b);
});
const playBtn = $('play');
const syncPlay = () => (playBtn.textContent = paused ? '▶' : '⏸');
playBtn.onclick = () => {
  paused = !paused;
  syncPlay();
};
$('restart').onclick = () => {
  playT = 0;
  seeked = true;
  resultsShown = false;
  $('results').hidden = true;
  snap = true;
};
$('skip').onclick = () => {
  playT = tl.endTime;
  seeked = true;
  snap = true;
};
// Track picker: a different track is a different scene, so reload with it.
{
  const sel = $<HTMLSelectElement>('track');
  for (const t of TRACKS) sel.add(new Option(trackName(t), t.id, false, t.id === track.def.id));
  sel.onchange = () => {
    const q = new URLSearchParams({ track: sel.value });
    if (params.has('laps')) q.set('laps', String(laps));
    location.search = q.toString();
  };
}

$('new-race').onclick = () => {
  playT = 0;
  newRace(Math.floor(Math.random() * 1e6));
};
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    paused = !paused;
    syncPlay();
  }
  const n = '1234567890'.indexOf(e.key);
  if (n >= 0 && n < cars.length) {
    focusCar = n;
    snap = true;
  }
});
syncPlay();

// --- Loop ---------------------------------------------------------------------------------------------

let last = performance.now();
/** Set when playback jumps (seek, restart, skip), so stale particles go. */
let seeked = false;
function step(dt: number, play: boolean) {
  stage.resize();
  if (tl) {
    const dtPlay = play ? dt * speed : 0;
    const prevT = playT;
    playT = Math.min(tl.endTime, playT + dtPlay);
    if (seeked) {
      effects.clear();
      seeked = false;
    }
    updateCars(playT - prevT, prevT);
    updateCamera(dt);
    updateOverlays();
  }
  renderer.render(scene, camera);
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt, !paused);
  requestAnimationFrame(frame);
}

newRace(seed).then(() => {
  document.body.dataset.ready = '1';
  requestAnimationFrame(frame);
});

Object.assign(window, {
  race: {
    get tl() {
      return tl;
    },
    entries: () => entries,
    seek(t: number) {
      playT = t;
      seeked = true;
      snap = true;
      resultsShown = false;
      $('results').hidden = true;
    },
    setPaused(p: boolean) {
      paused = p;
      syncPlay();
    },
    setCam(m: 'chase' | 'heli', car: number | null = null) {
      camMode = m;
      focusCar = car;
      snap = true;
    },
    /** Play `seconds` of race time in fixed 30 fps frames right now (for tests and screenshots). */
    play(seconds: number) {
      const n = Math.round((seconds / speed) * 30);
      for (let i = 0; i < n; i++) step(1 / 30, true);
    },
    capture: (name: string) => captureCanvas(renderer, () => renderer.render(scene, camera), name),
  },
});
