import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadCar } from '../car/carModels';
import { RaceCar } from '../car/raceCar';
import { CARS, carLabel, carOf } from '../sim/cars';
import type { TeamDef } from '../sim/types';
import { TEAMS as RACING_TEAMS } from '../sim/field';
import provisional from '../../liveries/provisional/provisional.json';
import { LIVERIES as RACING_LIVERIES, liveryById, fallbackLiveryTexture, type LiveryEntry, type ResolvedLivery } from '../livery/liveries';
import { configureLiveryTexture } from '../livery/liveryMaterial';
import type { PlateStyle } from '../livery/numberPlates';

/**
 * Livery preview: turntable, preset views, drag-and-drop PNG.
 * URL params for repeatable checks: ?livery=<id>&view=<left|right|front|rear|top|three-quarter>&number=7&spin=0&car=lancia-delta
 */

/** Rough liveries on trial (liveries/provisional/). Only this page knows them; no race does. */
const trialUrls = import.meta.glob('../../liveries/provisional/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const TRIAL = provisional as unknown as { teams: TeamDef[]; liveries: LiveryEntry[] };
const trial = (id: string): ResolvedLivery | null => {
  const l = TRIAL.liveries.find((x) => x.id === id);
  return l ? { id, paint: l.paint!, paint2: l.paint2!, number: l.number ?? {}, imageUrl: trialUrls[`../../liveries/provisional/${l.image}`] ?? null } : null;
};
const TEAMS = [...RACING_TEAMS, ...TRIAL.teams];
const LIVERIES = [...RACING_LIVERIES, ...TRIAL.liveries];

const templateUrls = import.meta.glob('../../liveries/template/livery-template.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const TEMPLATE_URL = Object.values(templateUrls)[0] ?? null;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');
const liverySelect = $<HTMLSelectElement>('livery');
const carSelect = $<HTMLSelectElement>('car');
const paintInput = $<HTMLInputElement>('paint');
const paint2Input = $<HTMLInputElement>('paint2');
const numberInput = $<HTMLInputElement>('number');
const plateSelect = $<HTMLSelectElement>('plate');
const numberColor = $<HTMLInputElement>('number-color');
const spinInput = $<HTMLInputElement>('spin');
const sheetImg = $<HTMLImageElement>('sheet-img');
const sheetCaption = $<HTMLElement>('sheet-caption');

const params = new URLSearchParams(location.search);

// --- Scene -----------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Neutral keeps painted colours close to what was painted (ACES shifts and desaturates them).
renderer.toneMapping = THREE.NeutralToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1a1f25');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;

const sun = new THREE.DirectionalLight('#ffffff', 2.2);
sun.position.set(4, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -4;
sun.shadow.camera.right = 4;
sun.shadow.camera.top = 4;
sun.shadow.camera.bottom = -4;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(new THREE.HemisphereLight('#dfe8f5', '#3a3530', 0.8));

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(6, 64),
  new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.95 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.7, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.499;
controls.minDistance = 3;
controls.maxDistance = 20;

const turntable = new THREE.Group();
scene.add(turntable);

type ViewName = 'three-quarter' | 'left' | 'right' | 'front' | 'rear' | 'top';
const VIEWS: Record<ViewName, [number, number, number]> = {
  'three-quarter': [5.2, 2.6, 6.0],
  left: [8.6, 0.7, 0], // car's left is +X
  right: [-8.6, 0.7, 0],
  front: [0, 0.7, 6.8],
  rear: [0, 0.7, -6.8],
  // Straight down, with the car's left at the top of the screen and the front
  // pointing right: the same way round as the template's TOP panel.
  top: [-0.0001, 9.2, 0],
};

function setView(name: ViewName) {
  spinInput.checked = false;
  turntable.rotation.y = 0;
  const [x, y, z] = VIEWS[name];
  controls.maxPolarAngle = name === 'top' ? Math.PI : Math.PI * 0.499;
  camera.position.set(x, y, z);
  controls.target.set(0, name === 'top' ? 0 : 0.7, 0);
  controls.update();
}

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement!;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// --- Car -------------------------------------------------------------------
for (const c of CARS) carSelect.append(new Option(carLabel(c), c.id));
carSelect.value = params.get('car') ?? '';
if (!carSelect.value) carSelect.value = '';

/** The model picked in the menu, or else the one the livery's team runs. */
function wantedCar() {
  if (carSelect.value) return carSelect.value;
  const team = LIVERIES.find((l) => l.id === liverySelect.value)?.team;
  return carOf(TEAMS.find((t) => t.id === team)).id;
}

let car = new RaceCar(await loadCar('rally-car-01'));
let shown = '';

async function useCar(id: string) {
  if (id === shown) return;
  shown = id;
  const next = new RaceCar(await loadCar(id));
  if (id !== shown) return next.dispose();
  next.object.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  turntable.remove(car.object);
  car.dispose();
  car = next;
  turntable.add(car.object);
}

let droppedTexture: THREE.Texture | null = null;
let droppedUrl: string | null = null;
let current: ResolvedLivery | null = null;

const DROPPED = '__dropped__';
const CUSTOM = '__custom__';

function fillLiverySelect() {
  liverySelect.innerHTML = '';
  for (const l of LIVERIES) {
    const o = document.createElement('option');
    o.value = l.id;
    o.textContent = `${l.id}${l.image ? '' : ' (generated)'}`;
    liverySelect.append(o);
  }
  const c = document.createElement('option');
  c.value = CUSTOM;
  c.textContent = 'Generated from the colours below';
  liverySelect.append(c);
  if (droppedTexture) {
    const d = document.createElement('option');
    d.value = DROPPED;
    d.textContent = 'Dropped PNG';
    liverySelect.append(d);
  }
}

function numberStyle() {
  return { plate: plateSelect.value as PlateStyle, color: numberColor.value };
}

function showSheet() {
  const which = (document.querySelector('input[name="sheet"]:checked') as HTMLInputElement).value;
  if (which === 'template') {
    sheetImg.src = TEMPLATE_URL ?? '';
    sheetCaption.textContent = TEMPLATE_URL ? 'liveries/template/livery-template.png' : 'Run npm run template to make the template.';
    return;
  }
  if (liverySelect.value === DROPPED && droppedUrl) {
    sheetImg.src = droppedUrl;
    sheetCaption.textContent = 'Dropped PNG';
  } else if (current?.imageUrl) {
    sheetImg.src = current.imageUrl;
    sheetCaption.textContent = current.imageUrl.split('/').pop() ?? '';
  } else {
    const tex = fallbackLiveryTexture(paintInput.value, paint2Input.value);
    sheetImg.src = (tex.image as HTMLCanvasElement).toDataURL();
    sheetCaption.textContent = 'Generated two-colour fallback';
  }
}

async function applySelection(fromColours = false) {
  const id = liverySelect.value;
  await useCar(wantedCar());
  if (id === DROPPED && droppedTexture) {
    car.setBaseColours(paintInput.value, paint2Input.value);
    car.setLiveryTexture(droppedTexture);
  } else if (id === CUSTOM) {
    current = null;
    car.setBaseColours(paintInput.value, paint2Input.value);
    car.setLiveryTexture(fallbackLiveryTexture(paintInput.value, paint2Input.value));
  } else {
    const l = (liveryById(id) ?? trial(id))!;
    if (fromColours) {
      l.paint = paintInput.value;
      l.paint2 = paint2Input.value;
    } else {
      paintInput.value = l.paint;
      paint2Input.value = l.paint2;
      const plate = l.number.plate ?? 'white';
      if (![...plateSelect.options].some((o) => o.value === plate)) {
        const o = document.createElement('option');
        o.value = plate;
        o.textContent = plate;
        plateSelect.append(o);
      }
      plateSelect.value = plate;
      numberColor.value = l.number.color ?? (l.number.plate === 'black' || l.number.plate === 'none' ? '#f4f4f1' : '#111214');
    }
    current = l;
    await car.applyLivery(l);
  }
  car.setNumber(numberInput.value, numberStyle());
  showSheet();
}

liverySelect.addEventListener('change', () => applySelection());
carSelect.addEventListener('change', () => applySelection(true));
for (const el of [paintInput, paint2Input]) el.addEventListener('input', () => applySelection(true));
for (const el of [numberInput, plateSelect, numberColor]) el.addEventListener('input', () => car.setNumber(numberInput.value, numberStyle()));
document.querySelectorAll('input[name="sheet"]').forEach((el) => el.addEventListener('change', showSheet));
document.querySelectorAll<HTMLButtonElement>('#view-buttons button').forEach((b) =>
  b.addEventListener('click', () => setView(b.dataset.view as ViewName)),
);

// --- Drag and drop ---------------------------------------------------------
async function useDroppedFile(file: File) {
  if (!file.type.startsWith('image/')) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  if (img.width !== 2048 || img.height !== 1024) {
    console.warn(`Dropped image is ${img.width}x${img.height}; the template is 2048x1024, so it will be stretched.`);
  }
  droppedTexture?.dispose();
  if (droppedUrl) URL.revokeObjectURL(droppedUrl);
  droppedUrl = url;
  droppedTexture = configureLiveryTexture(new THREE.Texture(img));
  fillLiverySelect();
  liverySelect.value = DROPPED;
  await applySelection();
}

let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  document.body.classList.add('dragging');
});
window.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) {
    dragDepth = 0;
    document.body.classList.remove('dragging');
  }
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('dragging');
  const file = e.dataTransfer?.files[0];
  if (file) void useDroppedFile(file);
});

// --- Start -----------------------------------------------------------------
fillLiverySelect();
const startLivery = params.get('livery');
liverySelect.value = startLivery && LIVERIES.some((l) => l.id === startLivery) ? startLivery : LIVERIES[0].id;
if (params.has('number')) numberInput.value = params.get('number')!;
await applySelection();
if (params.get('spin') === '0') spinInput.checked = false;
const startView = params.get('view') as ViewName | null;
resize();
if (startView && startView in VIEWS) setView(startView);
else {
  camera.position.set(...VIEWS['three-quarter']);
  controls.update();
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (spinInput.checked) turntable.rotation.y += dt * 0.5;
  controls.update();
  renderer.render(scene, camera);
});

/**
 * Dev only: render each preset view at a fixed size and save it to
 * docs/screenshots/<prefix>-<view>.png through the dev server.
 */
async function captureAll(prefix = 'livery', width = 1200, height = 800) {
  const views = Object.keys(VIEWS) as ViewName[];
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  const saved: string[] = [];
  for (const v of views) {
    setView(v);
    renderer.render(scene, camera);
    const blob = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/png'));
    const name = `${prefix}-${v}`;
    const res = await fetch(`/__screenshot?name=${name}`, { method: 'POST', body: blob });
    if (!res.ok) throw new Error(`saving ${name} failed: ${res.status}`);
    saved.push(name);
  }
  resize();
  return saved;
}

// Handy for checks from the console.
Object.assign(window, { preview: { setView, captureAll, renderer, scene, camera } });
