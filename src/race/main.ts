import * as THREE from 'three';
import carUrl from '../../assets/cars/rally-car-01.glb?url';
import trackJson from '../../tracks/track-01.json';
import { loadCarTemplate } from '../car/carModel';
import { RaceCar } from '../car/raceCar';
import { resolveLivery } from '../livery/liveries';
import { captureCanvas, castShadows, createStage } from '../render/stage';
import { DRIVERS, TEAMS, drawGrid, teamOf } from '../sim/field';
import { KNOBS } from '../sim/knobs';
import { createSimContext, simulateRace } from '../sim/raceSim';
import { leaderLap, sampleCar, standingsAt, type CarSample } from '../sim/timelineReader';
import type { Entry, RaceEvent, RaceTimeline } from '../sim/types';
import { placeOnGround } from '../track/carPose';
import { Track } from '../track/track';
import type { TrackDef } from '../track/trackTypes';

/**
 * Race view: simulates a race up front, then only plays the timeline back.
 * URL params: ?seed=1&laps=5&t=<seconds>&speed=1|2|4&cam=chase|heli&car=<index>&paused=1
 */

const params = new URLSearchParams(location.search);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');

const track = new Track(trackJson as unknown as TrackDef);
const teamColours = TEAMS.map((t) => t.colours);
const stage = createStage(canvas, track, teamColours);
const { renderer, scene, camera } = stage;
const ctx = createSimContext(track);

let seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e6));
const laps = Number(params.get('laps') ?? 5);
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
  entries = drawGrid(DRIVERS, seed);
  const t0 = performance.now();
  tl = simulateRace(ctx, { seed, laps, entries }, KNOBS);
  console.info(`race simulated in ${(performance.now() - t0).toFixed(0)} ms`);
  await placeCars();
  $('race-name').textContent = `Serra Alta · Race ${seed}`;
  resultsShown = false;
  $('results').hidden = true;
  $('loading').hidden = true;
  snap = true;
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
    li.title = `${e.driver.name} (${team?.name ?? ''}) · joker plan: ${e.calls.joker}`;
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
    gap.textContent = i === 0 ? (s.finished ? 'WIN' : 'Leader') : s.gap === null ? '' : `+${s.gap.toFixed(3)}`;
    li.classList.toggle('focus', s.car === currentFocus());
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
  return { overtake: 'OVERTAKE', contact: 'CONTACT', mistake: 'MISTAKE', 'joker-in': 'JOKER', 'joker-out': 'JOKER', 'fastest-lap': 'FASTEST LAP', finish: 'FINISH', penalty: 'PENALTY', lap: 'LAP', 'lights-out': 'START' }[e.type];
}
function tickerText(e: RaceEvent): string | null {
  switch (e.type) {
    case 'overtake':
      return `${code(e.cars[0])} passes ${code(e.cars[1])} for P${e.value}`;
    case 'contact':
      return `${code(e.cars[0])} and ${code(e.cars[1])} touch`;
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
    default:
      return null;
  }
}
function bannerText(e: RaceEvent): string | null {
  if (e.type === 'lights-out') return 'LIGHTS OUT';
  if (e.type === 'joker-in') return `JOKER · ${code(e.cars[0])}`;
  if (e.type === 'contact') return `CONTACT · ${code(e.cars[0])} / ${code(e.cars[1])}`;
  if (e.type === 'fastest-lap') return `FASTEST LAP · ${code(e.cars[0])} ${e.value!.toFixed(3)}`;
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
      const time = r.position === 1 ? fmtTime(r.totalTime) : r.totalTime === null ? 'DNF' : `+${(r.totalTime - (win.totalTime ?? 0)).toFixed(3)}`;
      const moved = r.gridPosition - r.position;
      return `<tr><td>${r.position}</td><td>#${e.driver.number}</td><td>${e.driver.name}</td><td>${team?.name ?? ''}</td><td>${time}</td><td>${r.bestLap?.toFixed(3) ?? '-'}</td><td>L${r.jokerLap ?? '-'}</td><td>${moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : '–'}</td></tr>`;
    })
    .join('');
  $('results').innerHTML = `<div class="card"><h2>Result · Serra Alta · Race ${seed}</h2><table><tr><th>Pos</th><th>No</th><th>Driver</th><th>Team</th><th>Time</th><th>Best lap</th><th>Joker</th><th>Grid</th></tr>${rowsHtml}</table><button id="close-results">Close</button> <button id="again">New race</button></div>`;
  $('results').hidden = false;
  $('close-results').onclick = () => ($('results').hidden = true);
  $('again').onclick = () => newRace(Math.floor(Math.random() * 1e6));
}
const fmtTime = (t: number | null) => (t === null ? '-' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);

// --- Cars and cameras ------------------------------------------------------------------------

const sample: CarSample = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, steer: 0, slide: 0, progress: 0, lap: 0, flags: 0 };
function updateCars(dtPlay: number) {
  cars.forEach((car, i) => {
    sampleCar(tl, playT, i, sample);
    placeOnGround(car.object, track, sample.x, sample.z, Math.sin(sample.yaw), Math.cos(sample.yaw), 0);
    car.object.position.y = sample.y;
    car.car.steerFL.rotation.y = sample.steer;
    car.car.steerFR.rotation.y = sample.steer;
    for (const w of Object.values(car.car.wheels)) w.rotation.x += (sample.speed * dtPlay) / 0.33;
  });
}

const currentFocus = () => focusCar ?? autoFocus;
let snap = true;
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const look = new THREE.Vector3();
const fwd = new THREE.Vector3();
function updateCamera(dt: number) {
  const car = cars[currentFocus()];
  if (!car) return;
  const o = car.object;
  fwd.set(0, 0, 1).applyQuaternion(o.quaternion);
  fwd.y *= 0.3;
  fwd.normalize();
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
  resultsShown = false;
  $('results').hidden = true;
  snap = true;
};
$('skip').onclick = () => {
  playT = tl.endTime;
  snap = true;
};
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
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  stage.resize();
  if (tl) {
    const dtPlay = paused ? 0 : dt * speed;
    playT = Math.min(tl.endTime, playT + dtPlay);
    updateCars(dtPlay);
    updateCamera(dt);
    updateOverlays();
  }
  renderer.render(scene, camera);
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
    capture: (name: string) => captureCanvas(renderer, () => renderer.render(scene, camera), name),
  },
});
