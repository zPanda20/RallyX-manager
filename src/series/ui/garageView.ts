/** The team garage in 3D: its cars side by side under the lights, each in its own livery. */
import * as THREE from 'three';
import { loadCar } from '../../car/carModels';
import { RaceCar } from '../../car/raceCar';
import { resolveLivery } from '../../livery/liveries';
import { carOf } from '../../sim/cars';
import type { DriverDef, TeamDef } from '../../sim/types';
import { logoUrl } from './dom';
import type { Theme } from './theme';

export interface GarageView {
  /** Move in on one car, or back to all of them. */
  focus(index: number | null): void;
  /** Change one car's livery. Undefined is its usual one. */
  wear(index: number, livery?: string): Promise<void>;
  dispose(): void;
}

/** Metres between the cars. */
const BAY = 3.1;
/** Turned a little, so the front and one side show. */
const TURN = 0.5;

/** Null when the browser can't do WebGL. `pick` gets the car that was clicked. */
export async function createGarageView(canvas: HTMLCanvasElement, team: TeamDef, cars: { driver: DriverDef; livery?: string }[], theme: Theme, pick: (index: number) => void): Promise<GarageView | null> {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.bg);
  scene.fog = new THREE.Fog(theme.bg, 20, 48);
  scene.add(new THREE.HemisphereLight('#eef4fa', '#4d4a58', 1.5));
  const key = new THREE.DirectionalLight('#fff4e2', 2.3);
  key.position.set(4, 8, 7);
  scene.add(key);
  // The strip on the wall lights the wall, the floor and the backs of the cars.
  for (const [x, color] of [[-4, theme.accent], [4, theme.second]] as const) {
    const glow = new THREE.PointLight(color, 34, 14, 1.6);
    glow.position.set(x, 3, -3.2);
    scene.add(glow);
  }
  const made: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => (made.push(x), x);
  const flat = (color: string, opacity = 1) => own(new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }));
  const box = (w: number, ht: number, d: number, material: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(own(new THREE.BoxGeometry(w, ht, d)), material);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  const width = cars.length * BAY;
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(60, 40)), own(new THREE.MeshStandardMaterial({ color: '#2a2732', roughness: 0.7 })));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  // The back wall with a strip of light in the team's colours, and lines between the bays.
  box(60, 9, 0.2, own(new THREE.MeshStandardMaterial({ color: theme.bg2, roughness: 1 })), 0, 4.5, -4.6);
  box(width + 2, 0.07, 0.05, flat(theme.accent), 0, 3.05, -4.4);
  box(width + 2, 0.07, 0.05, flat(theme.second), 0, 2.88, -4.4);
  for (let i = 0; i <= cars.length; i++) {
    const x = (i - cars.length / 2) * BAY;
    box(0.06, 0.012, 6, flat(theme.accent, 0.55), x, 0.008, -0.4);
    box(0.06, 2.85, 0.05, flat(theme.accent, 0.4), x, 1.43, -4.4);
  }
  const url = logoUrl(team);
  if (url) {
    const map = own(await new THREE.TextureLoader().loadAsync(url));
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(own(new THREE.PlaneGeometry(1.7, 1.7)), own(new THREE.MeshBasicMaterial({ map, transparent: true, fog: false })));
    sign.position.set(0, 4.15, -4.35);
    scene.add(sign);
  }

  const liveryOf = (driver: DriverDef, liveryId?: string) => resolveLivery({ liveryId, teamId: team.id, seat: driver.seat, teamColours: team.colours });
  const shadow = flat('#000000', 0.45);
  const shadowShape = own(new THREE.CircleGeometry(1, 40));
  const raceCars: RaceCar[] = [];
  const placed = await Promise.all(cars.map(async ({ driver, livery }, i) => {
    const car = own(new RaceCar(await loadCar(carOf(team).id)));
    raceCars[i] = car;
    await car.applyLivery(liveryOf(driver, livery));
    car.setNumber(driver.number);
    const spot = new THREE.Group();
    spot.position.x = (i - (cars.length - 1) / 2) * BAY;
    spot.rotation.y = TURN;
    const under = new THREE.Mesh(shadowShape, shadow);
    under.rotation.x = -Math.PI / 2;
    under.position.y = 0.01;
    under.scale.set(1.15, 2.35, 1);
    spot.add(under, car.object);
    spot.userData.index = i;
    scene.add(spot);
    return spot;
  }));

  /** One change at a time, so the last one asked for is the one that stays. */
  let painting = Promise.resolve();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  let chosen: number | null = null;
  let turned = 0;
  let first = true;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now();

  function aim() {
    if (chosen === null) {
      // Far enough back for the whole row, whatever the shape of the window.
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const back = Math.max(9.5, (width / 2 + 0.7) / (half * camera.aspect) + 2.2);
      return { eye: new THREE.Vector3(0, 1.5 + back * 0.12, back), look: new THREE.Vector3(0, 1.75, 0) };
    }
    const { x } = placed[chosen].position;
    return { eye: new THREE.Vector3(x + 0.6, 1.9, 9), look: new THREE.Vector3(x, 0.85, 0) };
  }

  renderer.setAnimationLoop((now) => {
    const { clientWidth: w, clientHeight: ht } = canvas;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!w || !ht) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== ht) {
      renderer.setSize(w, ht, false);
      camera.aspect = w / ht;
      camera.updateProjectionMatrix();
    }
    const to = aim();
    const move = first || still ? 1 : 1 - Math.exp(-dt * 5);
    first = false;
    eye.lerp(to.eye, move);
    look.lerp(to.look, move);
    camera.position.copy(eye);
    camera.lookAt(look);
    if (!still && chosen !== null) turned += dt * 0.5;
    placed.forEach((p, i) => {
      const want = TURN + (i === chosen ? turned : 0);
      p.rotation.y += (want - p.rotation.y) * move;
    });
    renderer.render(scene, camera);
  });

  const ray = new THREE.Raycaster();
  const under = (e: MouseEvent): number | null => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    let o: THREE.Object3D | null = ray.intersectObjects(placed, true)[0]?.object ?? null;
    while (o && o.userData.index === undefined) o = o.parent;
    return o ? (o.userData.index as number) : null;
  };
  canvas.addEventListener('click', (e) => {
    const i = under(e);
    if (i !== null) pick(i);
  });
  canvas.addEventListener('pointermove', (e) => (canvas.style.cursor = under(e) === null ? '' : 'pointer'));

  return {
    focus(index) {
      chosen = index;
      turned = 0;
    },
    wear(index, livery) {
      return (painting = painting.then(() => raceCars[index].applyLivery(liveryOf(cars[index].driver, livery))));
    },
    dispose() {
      renderer.setAnimationLoop(null);
      made.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
