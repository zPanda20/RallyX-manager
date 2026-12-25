import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadCar } from '../car/carModels';
import { carOf } from '../sim/cars';
import { TEAMS } from '../sim/field';
import { RaceCar } from '../car/raceCar';
import { LIVERIES, liveryById } from '../livery/liveries';
import { placeOnGround } from '../track/carPose';
import { addLighting } from '../track/night';
import { Track, speedProfile } from '../track/track';
import { readScenery } from '../track/scenery';
import { buildTrackScene } from '../track/trackScene';
import { TRACKS, trackDef } from '../track/tracks';

/**
 * Track preview: the track with the grid filled, fixed views, and a car
 * riding the main lap at a simple speed profile (a stand-in until the race sim).
 * URL params: ?track=track-01&view=overview|top|grid|chase|straight|jump&s=<metres>&paused=1&cam=x,y,z,tx,ty,tz
 */

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const $ = (id: string) => document.getElementById(id)!;

const track = new Track(trackDef(params.get('track')));
const main = track.paths.main;

// Ten painted liveries, one per grid slot (the test and fallback entries are left out).
const gridLiveries = LIVERIES.filter((l) => l.image && l.id !== 'test-arrows').slice(0, 15); // a full grid: every track has 15 boxes
const teamColours: [string, string][] = [];
const seenTeams = new Set<string>();
for (const l of gridLiveries) {
  if (l.team && !seenTeams.has(l.team)) {
    seenTeams.add(l.team);
    teamColours.push([l.paint2 ?? '#cccccc', l.paint ?? '#333333']);
  }
}

// --- Renderer, scene, lights --------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const theme = readScenery(track.def).theme;
const { sun, sunDir } = addLighting(scene, theme);

const built = buildTrackScene(track, { teamColours });
scene.add(built.group);

const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 6000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;

const shadowFocus = new THREE.Vector3();
function setShadowArea(halfSize: number) {
  const c = sun.shadow.camera;
  c.left = -halfSize;
  c.right = halfSize;
  c.top = halfSize;
  c.bottom = -halfSize;
  c.near = 1;
  c.far = 900;
  c.updateProjectionMatrix();
}
function updateSun() {
  sun.target.position.copy(shadowFocus);
  sun.position.copy(shadowFocus).addScaledVector(sunDir, 400);
}

// --- Track stats -------------------------------------------------------------------
const lapProfile = speedProfile(track, 'main');
const jokerProfile = speedProfile(track, 'joker');
const fmt = (v: number, d = 0) => v.toFixed(d);
{
  let hMin = Infinity;
  let hMax = -Infinity;
  for (let s = 0; s < main.length; s += 4) {
    const [x, z] = main.pointAt(s);
    const h = track.heightOn('main', s, x, z);
    hMin = Math.min(hMin, h);
    hMax = Math.max(hMax, h);
  }
  const dirt = (track.def.surfaces.main ?? []).filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
  $('track-name').textContent = track.def.name;
  $('track-stats').innerHTML =
    `Lap ${fmt(main.length)} m · ${fmt(100 - (dirt / main.length) * 100)}% asphalt / ${fmt((dirt / main.length) * 100)}% dirt<br>` +
    `Joker ${fmt(track.paths.joker.length)} m, replaces ${fmt(track.jokerBypassedLength)} m<br>` +
    `Climb ${fmt(hMax - hMin, 1)} m · est. lap ${fmt(lapProfile.time, 1)} s`;
}

// --- Cars ----------------------------------------------------------------------------
const gridCars: RaceCar[] = [];
let rideCar: RaceCar | null = null;
const rideState = { s: Number(params.get('s') ?? 0), v: 0, lapStart: 0, lastLap: 0, paused: params.get('paused') === '1' };

function castShadows(o: THREE.Object3D) {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = true;
  });
}

async function loadCars() {
  const carFor = (l?: { team?: string }) => loadCar(carOf(TEAMS.find((t) => t.id === l?.team)).id);
  const slots = track.gridSlots();
  for (let i = 0; i < gridLiveries.length && i < slots.length; i++) {
    const l = liveryById(gridLiveries[i].id);
    const car = new RaceCar(await carFor(gridLiveries[i]));
    if (l) await car.applyLivery(l);
    car.setNumber(i + 1);
    const slot = slots[i];
    placeOnGround(car.object, track, slot.x, slot.z, slot.tx, slot.tz, 0.13);
    castShadows(car.object);
    scene.add(car.object);
    gridCars.push(car);
  }
  rideCar = new RaceCar(await carFor(gridLiveries[0]));
  const l = liveryById(gridLiveries[0]?.id ?? 'fallback-red-white');
  if (l) await rideCar.applyLivery(l);
  rideCar.setNumber(1);
  castShadows(rideCar.object);
  rideCar.object.visible = false;
  scene.add(rideCar.object);
}

function rideSpeedAt(s: number) {
  const i = Math.min(main.count - 1, Math.max(0, Math.floor((s / main.length) * main.count)));
  return lapProfile.v[i];
}

function updateRide(dt: number) {
  if (!rideCar) return;
  if (!rideState.paused) {
    rideState.v = rideSpeedAt(rideState.s);
    const prevS = rideState.s;
    rideState.s = main.wrap(rideState.s + rideState.v * dt);
    if (rideState.s < prevS) {
      rideState.lastLap = performance.now() / 1000 - rideState.lapStart;
      rideState.lapStart = performance.now() / 1000;
    }
  } else {
    rideState.v = rideSpeedAt(rideState.s);
  }
  const p = main.sample(rideState.s);
  placeOnGround(rideCar.object, track, p.x, p.z, p.tx, p.tz, 0.16, { path: 'main', s: rideState.s });
  const steer = -Math.max(-0.5, Math.min(0.5, Math.atan(2.55 * p.k)));
  rideCar.car.steerFL.rotation.y = steer;
  rideCar.car.steerFR.rotation.y = steer;
  for (const w of Object.values(rideCar.car.wheels)) w.rotation.x += (rideState.v * dt) / 0.33;
  if (view !== 'chase') return;
  const surf = track.surfaceAt('main', rideState.s);
  $('ride-stats').innerHTML =
    `${fmt(rideState.v * 3.6)} km/h · ${surf} · s ${fmt(rideState.s)} m<br>` +
    `height ${fmt(track.heightOn('main', rideState.s, p.x, p.z), 1)} m` +
    (rideState.lastLap ? ` · last lap ${fmt(rideState.lastLap, 1)} s` : '');
}

// --- Views ---------------------------------------------------------------------------------
type View = 'overview' | 'top' | 'grid' | 'chase' | 'straight' | 'jump';
let view: View = 'overview';
const [bx0, bz0, bx1, bz1] = track.bounds();
const centre = new THREE.Vector3((bx0 + bx1) / 2, 0, (bz0 + bz1) / 2);
centre.y = track.heightAt(centre.x, centre.z);

function at(s: number, lateral: number, up: number, path = main): THREE.Vector3 {
  const [x, z] = path.pointAt(s, lateral);
  return new THREE.Vector3(x, built.groundAt(x, z) + up, z);
}

function setView(v: View) {
  view = v;
  document.querySelectorAll<HTMLButtonElement>('#view-buttons button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  controls.enabled = v !== 'chase';
  camera.up.set(0, 1, 0);
  camera.fov = 50;
  if (rideCar) rideCar.object.visible = v === 'chase';
  $('ride-stats').innerHTML = '';
  if (v === 'overview') {
    camera.position.set(centre.x + 90, centre.y + 230, centre.z + 330);
    controls.target.copy(centre);
    shadowFocus.copy(centre);
    setShadowArea(320);
  } else if (v === 'top') {
    camera.fov = 40;
    camera.up.set(0, 0, -1);
    camera.position.set(centre.x, centre.y + 540, centre.z + 0.01);
    controls.target.copy(centre);
    shadowFocus.copy(centre);
    setShadowArea(320);
  } else if (v === 'grid') {
    const spur = track.paths.start;
    const front = spur.length - track.def.grid.frontRowGap;
    // High enough to see all five rows.
    camera.position.copy(at(front + 14, 8, 7.5, spur));
    controls.target.copy(at(front - 15, 0, 0.6, spur));
    shadowFocus.copy(controls.target);
    setShadowArea(55);
  } else if (v === 'straight') {
    camera.position.copy(at(12, -2, 4.5));
    controls.target.copy(at(150, 0, 0));
    shadowFocus.copy(at(80, 0, 0));
    setShadowArea(140);
  } else if (v === 'jump' && !track.def.jumps.length && track.def.elevation.banks?.length) {
    // No jump on this track: from the inside of the first banked corner, looking across at the banking.
    const bk = track.def.elevation.banks[0];
    const span = (((bk.a1 - bk.a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const am = bk.a0 + span / 2;
    const tx = bk.x + Math.cos(am) * bk.r;
    const tz = bk.z + Math.sin(am) * bk.r;
    const cx = bk.x - Math.cos(am) * bk.r * 0.6;
    const cz = bk.z - Math.sin(am) * bk.r * 0.6;
    camera.position.set(cx, built.groundAt(cx, cz) + 5, cz);
    controls.target.set(tx, built.groundAt(tx, tz) + 1, tz);
    shadowFocus.copy(controls.target);
    setShadowArea(70);
  } else if (v === 'jump' && !track.def.jumps.length && track.def.elevation.tilts?.main) {
    // No jump, but the lap leans: from the inside of its steepest banking, looking across at it.
    const lean = track.def.elevation.tilts.main;
    const top = lean.reduce((m, t) => Math.max(m, Math.abs(t)), 0);
    const first = lean.findIndex((t) => Math.abs(t) === top);
    let last = first;
    while (Math.abs(lean[last + 1] ?? 0) === top) last++;
    const s = (((first + last) / 2) * main.length) / lean.length;
    const inside = Math.sign(lean[first]);
    const [cx, cz] = main.pointAt(s, inside * 45);
    camera.position.set(cx, built.groundAt(cx, cz) + 5, cz);
    controls.target.copy(at(s, 0, 1));
    shadowFocus.copy(controls.target);
    setShadowArea(70);
  } else if (v === 'jump') {
    // Beside the landing, looking back up at the crest.
    const js = track.def.jumps[0]?.s ?? 0;
    const [x, z] = main.pointAt(js + 24, -(main.width / 2 + 2));
    camera.position.set(x, built.groundAt(x, z) + 4, z);
    controls.target.copy(at(js, 0, 1));
    shadowFocus.copy(at(js + 10, 0, 0));
    setShadowArea(60);
  } else if (v === 'chase') {
    shadowFocus.copy(at(rideState.s, 0, 0));
    setShadowArea(60);
    snapChase = true;
  }
  camera.updateProjectionMatrix();
  updateSun();
}

let snapChase = true;
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
function updateChase(dt: number) {
  if (!rideCar) return;
  const o = rideCar.object;
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion);
  camGoal.copy(o.position).addScaledVector(f, -8.5);
  camGoal.y = Math.max(camGoal.y, built.groundAt(camGoal.x, camGoal.z) + 1) + 3.1;
  lookGoal.copy(o.position).addScaledVector(f, 6).add(new THREE.Vector3(0, 0.9, 0));
  const a = snapChase ? 1 : 1 - Math.exp(-dt * 5);
  camera.position.lerp(camGoal, a);
  controls.target.lerp(lookGoal, a);
  camera.lookAt(controls.target);
  snapChase = false;
  shadowFocus.copy(o.position);
  updateSun();
}

document.querySelectorAll<HTMLButtonElement>('#view-buttons button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view as View)));
// A track with no jump shows its banked corner on that button instead.
if (!track.def.jumps.length && (track.def.elevation.banks?.length || track.def.elevation.tilts)) {
  const jb = document.querySelector<HTMLButtonElement>('#view-buttons button[data-view="jump"]');
  if (jb) jb.textContent = 'Banking';
}

// --- Loop ------------------------------------------------------------------------------------
function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  resize();
  updateRide(dt);
  if (view === 'chase') updateChase(dt);
  else controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

async function capture(name: string) {
  renderer.render(scene, camera);
  const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'));
  const r = await fetch(`/__screenshot?name=${name}`, { method: 'POST', body: blob });
  if (!r.ok) throw new Error(`saving ${name} failed`);
  return name;
}

setView((params.get('view') as View) ?? 'overview');
// ?cam=x,y,z,tx,ty,tz places the camera anywhere (for screenshots of the scenery).
if (params.has('cam')) {
  const [x, y, z, tx, ty, tz] = params.get('cam')!.split(',').map(Number);
  camera.position.set(x, y, z);
  controls.target.set(tx, ty, tz);
  shadowFocus.set(tx, ty, tz);
  setShadowArea(200);
  updateSun();
}

// Track picker: reload with the chosen track.
{
  const sel = document.getElementById('track') as HTMLSelectElement;
  for (const t of TRACKS) sel.add(new Option(t.name, t.id, false, t.id === track.def.id));
  sel.onchange = () => (location.search = new URLSearchParams({ track: sel.value }).toString());
}
requestAnimationFrame(frame);
loadCars().then(() => {
  if (view === 'chase') setView('chase');
  document.body.dataset.ready = '1';
});

Object.assign(window, { trackPreview: { setView, capture, rideState, track, scene, camera, renderer, controls, jokerProfile } });
