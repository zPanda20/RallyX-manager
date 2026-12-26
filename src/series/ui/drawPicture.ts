/**
 * A small picture of a livery on a car, drawn without a graphics card, for the livery garage
 * (zPanda20/livery-garage) and the manager screens. scripts/garage.ts draws every livery on its own car in
 * Node, and pictureWorker.ts the ones on another car in the browser. Parc Fermé has a copy without the view from above.
 */
import * as THREE from 'three';

export const WIDTH = 256;
export const HEIGHT = 144;
/** The view from above: nose up, every car at the same scale. */
export const TOP_WIDTH = 96;
export const TOP_HEIGHT = 208;
/** Metres from the top to the bottom of that picture. The longest car is about 4.7 m. */
const TOP_METRES = 5;
const SCALE = 2; // Drawn twice as big, then shrunk, for smooth edges.

type Vec3 = readonly [number, number, number];
export interface Template {
  width: number;
  height: number;
  pxPerM: number;
  panels: readonly { normal: Vec3; uAxis: Vec3; vAxis: Vec3; u0: number; v0: number; x: number; y: number }[];
}
interface Options {
  template: Template;
  /** Material name to colour 1 or 2. */
  livery: Record<string, 1 | 2>;
  /** Attributes that say where a corner takes its paint from, if the model has them. */
  paintFrom?: { position?: string; normal?: string };
  /** `corner`: the front and one side, as big as fits (WIDTH x HEIGHT). `top`: from above (TOP_WIDTH x TOP_HEIGHT). */
  view?: 'corner' | 'top';
}

/** Which materials are painted, and the attributes in our own models that say where a corner takes its paint from (docs/car-model.md). */
export const CAR_PAINT = {
  livery: { Paint: 1, Paint2: 2, Stripe: 2 },
  paintFrom: { position: '_livery', normal: '_liverynormal' },
} as const satisfies Pick<Options, 'livery' | 'paintFrom'>;

const dot = (v: THREE.Vector3, a: Vec3) => v.x * a[0] + v.y * a[1] + v.z * a[2];
const rgb = (c: THREE.ColorRepresentation) => {
  const n = new THREE.Color(c).getHex();
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

/** Works out once what every pixel of the picture shows, and gives a function that paints a livery on it. */
export function pictureOf(root: THREE.Object3D, { template, livery, paintFrom = {}, view = 'corner' }: Options) {
  const top = view === 'top';
  const [width, height] = top ? [TOP_WIDTH, TOP_HEIGHT] : [WIDTH, HEIGHT];
  const [W, H] = [width * SCALE, height * SCALE];
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 50);
  const target = box.getCenter(new THREE.Vector3());
  if (top) {
    // From so far up that the sides of the car don't show.
    const up = 80;
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(TOP_METRES / 2 / up));
    camera.far = 200;
    camera.updateProjectionMatrix();
    camera.up.set(0, 0, 1);
    camera.position.set(0, up, 0).add(target);
  } else camera.position.set(4.6, 2.3, 6).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const sun = new THREE.Vector3(4, 8, 5).normalize();

  // Every corner on the screen first, to make the car fill the picture.
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const corner = (mesh: THREE.Mesh, i: number) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), i).applyMatrix4(mesh.matrixWorld);
  const seen = new THREE.Box2();
  for (const mesh of meshes)
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      const p = corner(mesh, i).project(camera);
      seen.expandByPoint(new THREE.Vector2(p.x, p.y));
    }
  const size = seen.getSize(new THREE.Vector2());
  const middle = seen.getCenter(new THREE.Vector2());
  const zoom = top ? 1 : 1.9 / Math.max(size.x, size.y);

  const depth = new Float32Array(W * H).fill(Infinity);
  /** Per pixel: how light it is, colour 1 or 2 or 0 for a colour of its own, and then that colour or where its paint is. */
  const pixels: ({ light: number; slot: 0 | 1 | 2; colour: readonly number[]; from: [number, number][] } | undefined)[] = new Array(W * H).fill(undefined);
  for (const mesh of meshes) {
    const { geometry } = mesh;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const slot = livery[material.name] ?? 0;
    const colour = rgb(material.color);
    const at = (name: string | undefined) => (name ? geometry.getAttribute(name) : undefined);
    const paintAt = at(paintFrom.position) ?? geometry.getAttribute('position');
    const paintNormal = at(paintFrom.normal) ?? geometry.getAttribute('normal');
    const index = geometry.getIndex();
    const count = index?.count ?? geometry.getAttribute('position').count;
    for (let t = 0; t < count; t += 3) {
      const ids = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k));
      const [a, b, c] = ids.map((i) => corner(mesh, i)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (normal.dot(camera.position.clone().sub(a)) <= 0) continue;
      const light = 0.55 + 0.5 * Math.max(0, normal.dot(sun));
      const [pa, pb, pc] = [a, b, c].map((p) => {
        const z = p.distanceTo(camera.position);
        const s = p.clone().project(camera);
        return [W / 2 + (s.x - middle.x) * zoom * (W / 2), H / 2 - (s.y - middle.y) * zoom * (H / 2), z];
      }) as [Corner, Corner, Corner];
      const area = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]);
      if (Math.abs(area) < 1e-9) continue;
      const [qa, qb, qc] = ids.map((i) => new THREE.Vector3().fromBufferAttribute(paintAt, i)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const facing = new THREE.Vector3();
      for (const i of ids) facing.add(new THREE.Vector3().fromBufferAttribute(paintNormal, i));
      facing.normalize();
      const xs = [pa[0], pb[0], pc[0]];
      const ys = [pa[1], pb[1], pc[1]];
      for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(H - 1, Math.ceil(Math.max(...ys))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(W - 1, Math.ceil(Math.max(...xs))); x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const u = ((px - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (py - pa[1])) / area;
          const v = ((pb[0] - pa[0]) * (py - pa[1]) - (px - pa[0]) * (pb[1] - pa[1])) / area;
          if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
          const [ia, ib, ic] = [(1 - u - v) / pa[2], u / pb[2], v / pc[2]];
          const z = 1 / (ia + ib + ic);
          const i = y * W + x;
          if (z >= depth[i]!) continue;
          depth[i] = z;
          const from: [number, number][] = [];
          if (slot) {
            const p = new THREE.Vector3().addScaledVector(qa, ia * z).addScaledVector(qb, ib * z).addScaledVector(qc, ic * z);
            // Each panel counts by how squarely the face looks at it, as in the games' shader.
            for (const panel of template.panels) {
              const w = Math.max(0, dot(facing, panel.normal)) ** 6;
              if (w < 1e-4) continue;
              const tx = Math.floor(panel.x + (dot(p, panel.uAxis) - panel.u0) * template.pxPerM);
              const ty = Math.floor(panel.y + (dot(p, panel.vAxis) - panel.v0) * template.pxPerM);
              from.push([w, Math.min(template.height - 1, Math.max(0, ty)) * template.width + Math.min(template.width - 1, Math.max(0, tx))]);
            }
          }
          pixels[i] = { light, slot, colour, from };
        }
    }
  }

  /** @param painting RGBA pixels, as large as the template. @returns RGBA pixels, as large as the view */
  return (painting: ArrayLike<number>, paint: string, paint2: string): Uint8ClampedArray => {
    const under = [rgb(paint), rgb(paint2)] as const;
    const sum = new Float32Array(width * height * 4);
    for (let i = 0; i < W * H; i++) {
      const pixel = pixels[i];
      if (!pixel) continue;
      const base = pixel.slot ? under[pixel.slot === 1 ? 0 : 1] : pixel.colour;
      const to = (Math.floor(Math.floor(i / W) / SCALE) * width + Math.floor((i % W) / SCALE)) * 4;
      let [r, g, b, a, all] = [0, 0, 0, 0, 0];
      for (const [weight, at] of pixel.from) {
        const w = (weight * painting[at * 4 + 3]!) / 255;
        r += w * painting[at * 4]!;
        g += w * painting[at * 4 + 1]!;
        b += w * painting[at * 4 + 2]!;
        a += w;
        all += weight;
      }
      all ||= 1;
      const through = 1 - a / all;
      sum[to]! += Math.min(255, (r / all + base[0]! * through) * pixel.light);
      sum[to + 1]! += Math.min(255, (g / all + base[1]! * through) * pixel.light);
      sum[to + 2]! += Math.min(255, (b / all + base[2]! * through) * pixel.light);
      sum[to + 3]!++;
    }
    const out = new Uint8ClampedArray(sum.length);
    for (let i = 0; i < sum.length; i += 4) {
      const n = sum[i + 3]!;
      if (!n) continue;
      for (let k = 0; k < 3; k++) out[i + k] = sum[i + k]! / n;
      out[i + 3] = (255 * n) / SCALE ** 2;
    }
    return out;
  };
}
type Corner = [x: number, y: number, distance: number];
