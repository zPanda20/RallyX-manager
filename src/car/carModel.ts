import * as THREE from 'three';
import { handleBakedDetails, type DoorBoard } from './bakedDetails';

/** Materials in rally-car-01.glb. */
export const LIVERY_MATERIALS = ['Paint', 'Paint2', 'Stripe'] as const;
export type LiveryMaterialName = (typeof LIVERY_MATERIALS)[number];

export interface CarTemplate {
  /** The loaded car, after load-time fixes. Do not add it to a scene; clone it. */
  root: THREE.Object3D;
  /** Where the runtime number plates go. */
  plates: PlateSpots;
}

/** Number plate places, in car space. Without a roof place, the plate sits where rally-car-01's roof is. */
export interface PlateSpots {
  doors: DoorBoard[];
  roof?: { center: THREE.Vector3; normal: THREE.Vector3 };
}

/** What `npm run cars` writes into a model's extras. */
interface PlateExtras {
  door: { center: [number, number, number]; normal: [number, number, number] };
  roof: { center: [number, number, number]; normal: [number, number, number] };
}

/**
 * Apply load-time changes to the freshly loaded glTF scene. The .glb on disk
 * is never modified. Works in the browser and in Node.
 */
export function prepareCarTemplate(gltfScene: THREE.Object3D): CarTemplate {
  const body = gltfScene.getObjectByName('Body');
  const root = body?.parent;
  if (!root) throw new Error('Body not found in car model');
  const extras = root.userData.plates as PlateExtras | undefined;
  // The game's own models say where their plates go; rally-car-01 has a baked-in board to find.
  const plates = extras ? readPlates(extras) : { doors: handleBakedDetails(body).boards };
  fitLiveries(body, root.userData.liveryY as [number, number][] | undefined);
  root.updateMatrixWorld(true);
  return { root, plates };
}

/**
 * Liveries are painted for the shape of rally-car-01. A model with other
 * heights lists them ([its height, livery height], lowest first), and every
 * corner gets the place in the livery it takes its paint from.
 */
function fitLiveries(body: THREE.Object3D, heights?: [number, number][]) {
  body.traverse((o) => {
    const { geometry } = o as THREE.Mesh;
    if (!geometry) return;
    const at = geometry.getAttribute('position').clone();
    if (heights) for (let i = 0; i < at.count; i++) at.setY(i, liveryHeight(heights, at.getY(i)));
    geometry.setAttribute('liveryPosition', at);
  });
}

function liveryHeight(heights: [number, number][], y: number): number {
  let i = 1;
  while (i < heights.length - 1 && y > heights[i][0]) i++;
  const [[y0, l0], [y1, l1]] = [heights[i - 1], heights[i]];
  return l0 + ((l1 - l0) * (y - y0)) / (y1 - y0);
}

function readPlates({ door, roof }: PlateExtras): PlateSpots {
  const board = (side: 'left' | 'right'): DoorBoard => {
    const flip = new THREE.Vector3(side === 'left' ? 1 : -1, 1, 1);
    return { side, center: new THREE.Vector3(...door.center).multiply(flip), normal: new THREE.Vector3(...door.normal).multiply(flip) };
  };
  return {
    doors: [board('left'), board('right')],
    roof: { center: new THREE.Vector3(...roof.center), normal: new THREE.Vector3(...roof.normal) },
  };
}

/** Browser: fetch and prepare the car once. */
export async function loadCarTemplate(url: string): Promise<CarTemplate> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(url);
  return prepareCarTemplate(gltf.scene);
}

export interface CarInstance {
  root: THREE.Group;
  /** Steering pivots wrapping Wheel_FL / Wheel_FR. Rotate on Y to steer. */
  steerFL: THREE.Group;
  steerFR: THREE.Group;
  /** The four wheels. Rotate on local X to roll (both sides roll forward). */
  wheels: Record<'FL' | 'FR' | 'RL' | 'RR', THREE.Object3D>;
  /** Livery-able meshes by material name (each has its own material). */
  paintMeshes: Record<LiveryMaterialName, THREE.Mesh>;
}

/**
 * Clone the car. Geometry and the non-livery materials are shared; the
 * Paint/Paint2/Stripe meshes get the caller's per-car materials.
 */
export function cloneCar(
  template: CarTemplate,
  materials: Record<LiveryMaterialName, THREE.Material>,
): CarInstance {
  const model = template.root.clone(true);
  const root = new THREE.Group();
  root.name = 'Car';
  root.add(model);

  const paintMeshes = {} as Record<LiveryMaterialName, THREE.Mesh>;
  const body = model.getObjectByName('Body')!;
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const name = m.material.name as LiveryMaterialName;
    if ((LIVERY_MATERIALS as readonly string[]).includes(name)) {
      m.material = materials[name];
      paintMeshes[name] = m;
    }
  });

  const wheel = (n: string) => {
    const w = model.getObjectByName(n);
    if (!w) throw new Error(`${n} not found`);
    return w;
  };
  const wheels = { FL: wheel('Wheel_FL'), FR: wheel('Wheel_FR'), RL: wheel('Wheel_RL'), RR: wheel('Wheel_RR') };

  // Steering pivots: a group at the wheel's position, the wheel re-parented
  // under it with its own rotation (the right wheels are turned 180 deg on Y).
  const makePivot = (w: THREE.Object3D, name: string) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.copy(w.position);
    w.parent!.add(pivot);
    w.position.set(0, 0, 0);
    pivot.add(w);
    return pivot;
  };
  const steerFL = makePivot(wheels.FL, 'Steer_FL');
  const steerFR = makePivot(wheels.FR, 'Steer_FR');

  return { root, steerFL, steerFR, wheels, paintMeshes };
}
