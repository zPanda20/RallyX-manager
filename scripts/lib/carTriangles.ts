import * as THREE from 'three';
import type { CarTemplate } from '../../src/car/carModel';
import type { CarNode } from './carBuilder';
import { PANELS, type Panel } from '../../src/livery/layout';

type P = [number, number, number];

export interface CarTri {
  a: [number, number, number];
  b: [number, number, number];
  c: [number, number, number];
  normal: THREE.Vector3;
  material: string;
  /** Where in the livery the corners take their paint from, when that is not where they are. */
  paint?: [P, P, P];
  /** Edges (pairs of vertex slots 0..2) that are creases or outlines worth drawing. */
  creases: [number, number][];
}

const LIVERY = new Set(['Paint', 'Paint2', 'Stripe']);
export const isLiveryMaterial = (m: string) => LIVERY.has(m);

/** All triangles of the prepared car in car space, with crease edges marked. */
export function carTriangles(template: CarTemplate, creaseDeg = 22): CarTri[] {
  const tris: CarTri[] = [];
  template.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  template.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    const idx = mesh.geometry.getIndex()!;
    const material = (mesh.material as THREE.Material).name;
    for (let t = 0; t < idx.count; t += 3) {
      const pts = [0, 1, 2].map((k) => {
        v.fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(mesh.matrixWorld);
        return [v.x, v.y, v.z] as [number, number, number];
      });
      const pa = new THREE.Vector3(...pts[0]);
      const pb = new THREE.Vector3(...pts[1]);
      const pc = new THREE.Vector3(...pts[2]);
      const n = new THREE.Vector3().subVectors(pb, pa).cross(new THREE.Vector3().subVectors(pc, pa));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      tris.push({ a: pts[0], b: pts[1], c: pts[2], normal: n, material, creases: [] });
    }
  });

  return markCreases(tris, creaseDeg);
}

/** The triangles of one of our own models, as they are built: they know where their paint comes from. */
export function modelTriangles(car: CarNode, creaseDeg = 22): CarTri[] {
  const tris: CarTri[] = [];
  const body = car.children![0].part!;
  for (const { part, position = [0, 0, 0], turnY = 0 } of car.children!) {
    const flip = turnY ? -1 : 1;
    const place = (p: number[]): P => [flip * p[0] + position[0], p[1] + position[1], flip * p[2] + position[2]];
    for (const [material, xyz] of part!.tris) {
      const paint = part!.paint.get(material)!;
      const looks = part!.lookOf(material);
      for (let i = 0; i < xyz.length; i += 9) {
        const at = (from: number[]) => [0, 3, 6].map((k) => place(from.slice(i + k, i + k + 3))) as [P, P, P];
        const [a, b, c] = at(xyz);
        const [x, y, z] = looks.slice(i / 3, i / 3 + 3);
        // The wheels follow the body, so they stay in their arches.
        const from = part === body ? at(paint) : (([a, b, c].map((p) => body.fit(p))) as [P, P, P]);
        tris.push({ a, b, c, normal: new THREE.Vector3(flip * x, y, flip * z), material, paint: from, creases: [] });
      }
    }
  }
  return markCreases(tris, creaseDeg);
}

function markCreases(tris: CarTri[], creaseDeg: number): CarTri[] {
  // Edge adjacency across all meshes (material boundaries share positions).
  const key = (p: number[]) => p.map((x) => x.toFixed(4)).join(',');
  const edgeKey = (p: number[], q: number[]) => {
    const kp = key(p);
    const kq = key(q);
    return kp < kq ? `${kp}|${kq}` : `${kq}|${kp}`;
  };
  const edges = new Map<string, { tri: number; e: [number, number] }[]>();
  const slots: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 0],
  ];
  tris.forEach((tri, i) => {
    const p = [tri.a, tri.b, tri.c];
    for (const e of slots) {
      const k = edgeKey(p[e[0]], p[e[1]]);
      let list = edges.get(k);
      if (!list) edges.set(k, (list = []));
      list.push({ tri: i, e });
    }
  });
  const cosLimit = Math.cos((creaseDeg * Math.PI) / 180);
  for (const list of edges.values()) {
    const crease =
      list.length !== 2 ||
      tris[list[0].tri].material !== tris[list[1].tri].material ||
      tris[list[0].tri].normal.dot(tris[list[1].tri].normal) < cosLimit;
    if (crease) for (const { tri, e } of list) tris[tri].creases.push(e);
  }
  return tris;
}

/** The share of a face's livery that comes from each panel (same maths as the shader). */
export function panelWeights(n: THREE.Vector3, sharpness = 6): Map<Panel['id'], number> {
  const raw = PANELS.map((p) => Math.pow(Math.max(0, n.x * p.normal[0] + n.y * p.normal[1] + n.z * p.normal[2]), sharpness));
  const sum = raw.reduce((a, b) => a + b, 0);
  return new Map(PANELS.map((p, i) => [p.id, sum > 1e-4 ? raw[i] / sum : 0]));
}
