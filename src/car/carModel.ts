import * as THREE from 'three';
import { handleBakedDetails, type BakedDetailReport } from './bakedDetails';

/** Materials in rally-car-01.glb. */
export const LIVERY_MATERIALS = ['Paint', 'Paint2', 'Stripe'] as const;
export type LiveryMaterialName = (typeof LIVERY_MATERIALS)[number];

export interface CarTemplate {
  /** The loaded root (`RallyCar01`), after load-time fixes. Do not add it to a scene; clone it. */
  root: THREE.Object3D;
  baked: BakedDetailReport;
}

/**
 * Apply load-time changes to the freshly loaded glTF scene. The .glb on disk
 * is never modified. Works in the browser and in Node.
 */
export function prepareCarTemplate(gltfScene: THREE.Object3D): CarTemplate {
  const root = gltfScene.getObjectByName('RallyCar01');
  if (!root) throw new Error('RallyCar01 root not found in car model');
  const body = root.getObjectByName('Body');
  if (!body) throw new Error('Body not found in car model');
  const baked = handleBakedDetails(body);
  root.updateMatrixWorld(true);
  return { root, baked };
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
