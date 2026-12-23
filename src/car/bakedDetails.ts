import * as THREE from 'three';

/**
 * Load-time handling of the details baked into rally-car-01.glb.
 * See docs/car-model.md for what was found and why each choice was made.
 *
 * - The "07" digits on both doors are small islands of `Trim` faces lying on
 *   the door. They are removed from the index buffer (hidden).
 * - The white door "number board" is the `Stripe` door skin itself: there is no
 *   `Paint` behind it, so hiding it would leave a hole in the body. It stays and
 *   takes the projected livery like every other `Stripe` face. Its rectangle is
 *   returned so the runtime number plate can sit exactly where the board was.
 * - The white stripes (bonnet, boot, roof) are `Stripe` faces. They are
 *   re-coloured by the livery projection, so the livery owns them.
 *
 * Everything here works on plain three.js objects (no DOM) so the template
 * generator can run the same code in Node.
 */

/** The door area that holds the baked board and digits, in car space (metres). */
const DOOR_BOX = {
  absXMin: 0.82,
  absXMax: 0.9,
  yMin: 0.3,
  yMax: 0.71,
  zMin: -0.67,
  zMax: -0.05,
};

export interface DoorBoard {
  side: 'left' | 'right';
  /** Centre of the board face, car space. */
  center: THREE.Vector3;
  /** Outward unit normal of the board. */
  normal: THREE.Vector3;
  /** Board width along the car (Z) and height (along the tilted face), metres. */
  width?: number;
  height?: number;
}

export interface BakedDetailReport {
  hiddenDigitTriangles: number;
  hiddenDigitIslands: number;
  boards: DoorBoard[];
}

interface Island {
  tris: number[];
  min: THREE.Vector3;
  max: THREE.Vector3;
  normalSum: THREE.Vector3;
}

/** Group a mesh's triangles into islands that share vertex positions. */
export function findIslands(geometry: THREE.BufferGeometry): Island[] {
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const triCount = index ? index.count / 3 : pos.count / 3;
  const vi = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  const key = (i: number) =>
    `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;

  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let p = parent.get(k)!;
    while (p !== k) {
      const gp = parent.get(p)!;
      parent.set(k, gp);
      k = p;
      p = gp;
    }
    return k;
  };
  const add = (k: string) => {
    if (!parent.has(k)) parent.set(k, k);
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (let t = 0; t < triCount; t++) {
    const k0 = key(vi(t, 0));
    const k1 = key(vi(t, 1));
    const k2 = key(vi(t, 2));
    add(k0);
    add(k1);
    add(k2);
    union(k0, k1);
    union(k0, k2);
  }

  const islands = new Map<string, Island>();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    const root = find(key(vi(t, 0)));
    let isl = islands.get(root);
    if (!isl) {
      isl = {
        tris: [],
        min: new THREE.Vector3(Infinity, Infinity, Infinity),
        max: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
        normalSum: new THREE.Vector3(),
      };
      islands.set(root, isl);
    }
    isl.tris.push(t);
    a.fromBufferAttribute(pos, vi(t, 0));
    b.fromBufferAttribute(pos, vi(t, 1));
    c.fromBufferAttribute(pos, vi(t, 2));
    for (const v of [a, b, c]) {
      isl.min.min(v);
      isl.max.max(v);
    }
    // Area-weighted face normal.
    n.subVectors(c, b).cross(a.clone().sub(b));
    isl.normalSum.add(n);
  }
  return [...islands.values()];
}

function insideDoorBox(isl: Island): boolean {
  const ax0 = Math.min(Math.abs(isl.min.x), Math.abs(isl.max.x));
  const ax1 = Math.max(Math.abs(isl.min.x), Math.abs(isl.max.x));
  return (
    Math.sign(isl.min.x) === Math.sign(isl.max.x) &&
    ax0 >= DOOR_BOX.absXMin &&
    ax1 <= DOOR_BOX.absXMax &&
    isl.min.y >= DOOR_BOX.yMin &&
    isl.max.y <= DOOR_BOX.yMax &&
    isl.min.z >= DOOR_BOX.zMin &&
    isl.max.z <= DOOR_BOX.zMax
  );
}

/** Remove the given triangles from an indexed geometry (in place). */
function removeTriangles(geometry: THREE.BufferGeometry, drop: Set<number>) {
  const index = geometry.getIndex();
  if (!index) throw new Error('expected indexed geometry');
  const kept: number[] = [];
  for (let t = 0; t < index.count / 3; t++) {
    if (drop.has(t)) continue;
    kept.push(index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2));
  }
  geometry.setIndex(kept);
}

function meshByMaterial(body: THREE.Object3D, name: string): THREE.Mesh {
  let found: THREE.Mesh | undefined;
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.material.name === name) found = m;
  });
  if (!found) throw new Error(`Body mesh with material "${name}" not found`);
  return found;
}

/**
 * Hide the baked "07" digits and measure the door boards. Mutates the body's
 * geometries, so call it once on the loaded template before cloning cars.
 */
export function handleBakedDetails(body: THREE.Object3D): BakedDetailReport {
  // 1. Digits: Trim islands that sit entirely inside the door box.
  const trim = meshByMaterial(body, 'Trim');
  const digitIslands = findIslands(trim.geometry).filter(insideDoorBox);
  const drop = new Set<number>(digitIslands.flatMap((i) => i.tris));
  removeTriangles(trim.geometry, drop);

  // 2. Boards: Stripe islands inside the door box. Kept; measured for plates.
  const stripe = meshByMaterial(body, 'Stripe');
  const boards: DoorBoard[] = findIslands(stripe.geometry)
    .filter(insideDoorBox)
    .map((isl) => {
      const normal = isl.normalSum.clone().normalize();
      const center = isl.min.clone().add(isl.max).multiplyScalar(0.5);
      const width = isl.max.z - isl.min.z;
      const height = Math.hypot(isl.max.y - isl.min.y, isl.max.x - isl.min.x);
      return { side: normal.x > 0 ? 'left' : 'right', center, normal, width, height } as DoorBoard;
    })
    .sort((p, q) => (p.side < q.side ? -1 : 1));

  if (digitIslands.length !== 4 || boards.length !== 2) {
    console.warn(
      `rally-car-01: expected 4 digit islands and 2 door boards, found ${digitIslands.length} and ${boards.length}`,
    );
  }
  return { hiddenDigitTriangles: drop.size, hiddenDigitIslands: digitIslands.length, boards };
}
