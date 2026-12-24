import * as THREE from 'three';

/**
 * A small flat-shaded mesh builder for the game's own car models, and a .glb
 * writer for them. Cars are built as their left half (+X) and mirrored.
 * Car space: metres, +Y up, front +Z, origin on the ground under the car.
 */

export type P = readonly [number, number, number];

export interface CarMaterial {
  color: string;
  roughness: number;
  metalness?: number;
  emissive?: string;
}

/** The same names and looks as rally-car-01.glb, so the game treats every car alike. */
export const CAR_MATERIALS: Record<string, CarMaterial> = {
  Paint: { color: '#1d4fb8', roughness: 0.42, metalness: 0.1 },
  Paint2: { color: '#ff8a1f', roughness: 0.45, metalness: 0.05 },
  Stripe: { color: '#f3f1ea', roughness: 0.5 },
  Glass: { color: '#1d2a36', roughness: 0.12, metalness: 0.2 },
  Trim: { color: '#1f2023', roughness: 0.7 },
  /** Holes and grilles: darker than the trim around them. */
  Dark: { color: '#0b0c0e', roughness: 0.9 },
  Tyre: { color: '#18181a', roughness: 0.92 },
  Rim: { color: '#f2f2f2', roughness: 0.3, metalness: 0.6 },
  Steel: { color: '#a9adb3', roughness: 0.35, metalness: 0.7 },
  Gold: { color: '#c79a3b', roughness: 0.4, metalness: 0.5 },
  Accent: { color: '#d3161c', roughness: 0.45 },
  Headlight: { color: '#fff7df', roughness: 0.2, emissive: '#c4b796' },
  Taillight: { color: '#ff2b2b', roughness: 0.3, emissive: '#f31e1e' },
};

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = (a: P): P => {
  const l = Math.sqrt(dot(a, a)) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mirror = (p: P): P => [-p[0], p[1], p[2]];

/** Which way a face looks: away from a point, or roughly along a direction. */
export type Facing = { from: P } | { dir: P };

export class PartBuilder {
  /** Triangle corners by material, nine numbers per triangle. */
  readonly tris = new Map<string, number[]>();
  /** The same corners, moved to where in the livery their paint comes from. */
  readonly paint = new Map<string, number[]>();
  /** Which way each triangle looked before `bend`: that picks its side of the livery. Three numbers per triangle. */
  readonly looks = new Map<string, number[]>();
  /** Where in the livery a point of this car takes its paint from. */
  fit: (p: P) => P = (p) => p;

  /** Paint inside `zone` is shaded as one curved surface wherever its faces meet at less than `angle` degrees. */
  soft?: { zone: (p: P) => boolean; angle: number };

  /** @param mirrored add every face again on the other side of the car */
  constructor(private readonly mirrored = false) {}

  tri(mat: string, a: P, b: P, c: P, facing: Facing) {
    let n = cross(sub(b, a), sub(c, a));
    if (dot(n, n) < 1e-14) return;
    const mid: P = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (dot(n, 'dir' in facing ? facing.dir : sub(mid, facing.from)) < 0) [b, c] = [c, b];
    if (!CAR_MATERIALS[mat]) throw new Error(`no car material ${mat}`);
    for (const [store, [p, q, r]] of [[this.tris, [a, b, c]], [this.paint, [a, b, c].map((v) => this.fit(v))]] as const) {
      if (!store.has(mat)) store.set(mat, []);
      const out = store.get(mat)!;
      out.push(...p, ...q, ...r);
      if (this.mirrored) out.push(...mirror(p), ...mirror(r), ...mirror(q));
    }
  }

  /** `looks` of a material, worked out from the triangles if nothing was bent yet. */
  lookOf(mat: string): number[] {
    const t = this.tris.get(mat) ?? [];
    const known = this.looks.get(mat) ?? [];
    const out = [...known];
    for (let i = known.length * 3; i < t.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k): P => [t[i + k], t[i + k + 1], t[i + k + 2]]);
      out.push(...unit(cross(sub(b, a), sub(c, a))));
    }
    return out;
  }

  /** Take in all of another part. */
  add(other: PartBuilder) {
    for (const mat of other.tris.keys()) {
      const mine = this.lookOf(mat);
      this.looks.set(mat, mine.concat(other.lookOf(mat)));
    }
    for (const [store, from] of [[this.tris, other.tris], [this.paint, other.paint]] as const)
      for (const [mat, t] of from) store.set(mat, (store.get(mat) ?? []).concat(t));
  }

  /** A convex face with any number of corners, in order. */
  face(mat: string, pts: P[], facing: Facing) {
    for (let i = 2; i < pts.length; i++) this.tri(mat, pts[0], pts[i - 1], pts[i], facing);
  }

  /** Eight corners: the four of one end, then the matching four of the other end. */
  hexa(mat: string, c: P[]) {
    const from = c.reduce<P>((s, p) => [s[0] + p[0] / 8, s[1] + p[1] / 8, s[2] + p[2] / 8], [0, 0, 0]);
    for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) this.face(mat, f.map((i) => c[i]), { from });
  }

  box(mat: string, min: P, max: P) {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    this.hexa(mat, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
  }

  /**
   * A four-cornered panel with a hole sunk into it. Corners a-b-c-d in order;
   * `inset` is the frame left on each edge (ab, bc, cd, da) as a share of the panel.
   * `open` lists edges (0 = ab ... 3 = da) without a wall, where two holes run on into each other.
   */
  recess(frame: string, wall: string, floor: string, [a, b, c, d]: P[], inset: [number, number, number, number], into: P, dir: P, open: number[] = []) {
    const at = (u: number, v: number) => mix(mix(a, b, u), mix(d, c, u), v);
    const [ab, bc, cd, da] = inset;
    const hole = [at(da, ab), at(1 - bc, ab), at(1 - bc, 1 - cd), at(da, 1 - cd)];
    const outer = [a, b, c, d];
    const deep = hole.map((p): P => [p[0] + into[0], p[1] + into[1], p[2] + into[2]]);
    const mid = mix(deep[0], hole[2], 0.5);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.face(frame, [outer[i], outer[j], hole[j], hole[i]], { dir });
      if (open.includes(i)) continue;
      // The walls of the hole look inwards.
      const q = [hole[i], hole[j], deep[j], deep[i]];
      const m = mix(hole[i], deep[j], 0.5);
      this.face(wall, q, { dir: sub(mid, m) });
    }
    this.face(floor, deep, { dir });
    return deep;
  }

  /**
   * Bend the part: cut every triangle near `zone` along the given planes, then move the corners.
   * The planes are where the bend has its folds, so each piece stays flat. Paint stays where it was.
   * Triangles that lie wholly in `uncut`, on one side of the car, are moved in one piece.
   */
  bend(zone: (p: P) => boolean, planes: { axis: 0 | 1; at: number }[], move: (p: P) => P, uncut: (p: P) => boolean = () => false) {
    for (const [mat, xyz] of this.tris) {
      const paint = this.paint.get(mat)!;
      const looks = this.lookOf(mat);
      const outP: number[] = [];
      const outL: number[] = [];
      const outN: number[] = [];
      for (let i = 0; i < xyz.length; i += 9) {
        const corner = (from: number[], k: number): P => [from[i + k], from[i + k + 1], from[i + k + 2]];
        const [a, b, c] = [0, 3, 6].map((k) => corner(xyz, k));
        const look = looks.slice(i / 3, i / 3 + 3);
        type V = [P, P];
        let pieces: V[][] = [[a, b, c].map((p, k): V => [p, corner(paint, k * 3)])];
        if (pieces[0].some(([p]) => zone(p)) && !pieces[0].every(([p]) => uncut(p) && p[0] * a[0] > 0))
          for (const { axis, at } of planes)
            pieces = pieces.flatMap((poly) => {
              const side = poly.map(([p]) => p[axis] - at);
              if (!side.some((d) => d > 1e-6) || !side.some((d) => d < -1e-6)) return [poly];
              const [lo, hi]: [V[], V[]] = [[], []];
              poly.forEach((v, k) => {
                const n = (k + 1) % poly.length;
                if (side[k] <= 1e-6) lo.push(v);
                if (side[k] >= -1e-6) hi.push(v);
                if (Math.abs(side[k]) <= 1e-6 || Math.abs(side[n]) <= 1e-6 || side[k] * side[n] > 0) return;
                const t = side[k] / (side[k] - side[n]);
                const cut: V = [mix(v[0], poly[n][0], t), mix(v[1], poly[n][1], t)];
                lo.push(cut);
                hi.push(cut);
              });
              return [lo, hi];
            });
        for (const poly of pieces)
          for (let k = 2; k < poly.length; k++) {
            outN.push(...look);
            for (const [p, l] of [poly[0], poly[k - 1], poly[k]]) {
              outP.push(...move(p));
              outL.push(...l);
            }
          }
      }
      this.tris.set(mat, outP);
      this.paint.set(mat, outL);
      this.looks.set(mat, outN);
    }
  }

  /** The furthest z towards `facing` that the part reaches at [x, y]. */
  reach(x: number, y: number, facing: 1 | -1): number {
    let far = -Infinity;
    for (const t of this.tris.values())
      for (let i = 0; i < t.length; i += 9) {
        const [ax, ay, bx, by, cx, cy] = [t[i], t[i + 1], t[i + 3], t[i + 4], t[i + 6], t[i + 7]];
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (Math.abs(area) < 1e-10) continue;
        const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
        const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        far = Math.max(far, facing * (t[i + 2] + u * (t[i + 5] - t[i + 2]) + v * (t[i + 8] - t[i + 2])));
      }
    return far * facing;
  }

  /** How high the paint is at [x, z], or -Infinity where there is none. */
  paintTop(x: number, z: number): number {
    let high = -Infinity;
    for (const mat of ['Paint', 'Stripe']) {
      const t = this.tris.get(mat) ?? [];
      for (let i = 0; i < t.length; i += 9) {
        const [ax, az, bx, bz, cx, cz] = [t[i], t[i + 2], t[i + 3], t[i + 5], t[i + 6], t[i + 8]];
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-10) continue;
        const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
        const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        high = Math.max(high, t[i + 1] + u * (t[i + 4] - t[i + 1]) + v * (t[i + 7] - t[i + 1]));
      }
    }
    return high;
  }

  /** A flat ring or disc (inner 0) around an axis through `c`; `u` and `v` span its plane. */
  ring(mat: string, c: P, u: P, v: P, inner: number, outer: number, n: number, dir: P, depth: P = [0, 0, 0]) {
    const at = (r: number, k: number, d = 0): P => {
      const a = (2 * Math.PI * k) / n;
      const cu = r * Math.cos(a);
      const cv = r * Math.sin(a);
      return [c[0] + u[0] * cu + v[0] * cv + depth[0] * d, c[1] + u[1] * cu + v[1] * cv + depth[1] * d, c[2] + u[2] * cu + v[2] * cv + depth[2] * d];
    };
    const solid = dot(depth, depth) > 0;
    for (let k = 0; k < n; k++) {
      if (inner > 0) this.face(mat, [at(inner, k), at(outer, k), at(outer, k + 1), at(inner, k + 1)], { dir });
      else this.tri(mat, c, at(outer, k), at(outer, k + 1), { dir });
      if (solid) this.face(mat, [at(outer, k), at(outer, k + 1), at(outer, k + 1, 1), at(outer, k, 1)], { from: mix(c, [c[0] + depth[0], c[1] + depth[1], c[2] + depth[2]], 0.5) });
    }
  }

  /** A flat shape with holes. `to3d` puts its 2D points in the car. */
  sheet(mat: string, contour: [number, number][], holes: [number, number][][], to3d: (u: number, v: number) => P, dir: P) {
    const v2 = (l: [number, number][]) => l.map(([x, y]) => new THREE.Vector2(x, y));
    const c = v2(contour);
    const h = holes.map(v2);
    if (THREE.ShapeUtils.isClockWise(c)) c.reverse();
    for (const l of h) if (!THREE.ShapeUtils.isClockWise(l)) l.reverse();
    const all = [c, ...h].flat();
    // Holes that line up with each other can get filled in without a word. Turning the shape a little
    // before cutting it up solves that; a hole that really touches another, or the edge, gets a warning.
    const area = (l: THREE.Vector2[]) => Math.abs(THREE.ShapeUtils.area(l));
    const want = h.reduce((sum, l) => sum - area(l), area(c));
    const cut = (turn: number) => {
      const o = new THREE.Vector2();
      const turned = (l: THREE.Vector2[]) => l.map((p) => p.clone().rotateAround(o, turn));
      return THREE.ShapeUtils.triangulateShape(turned(c), h.map(turned));
    };
    const whole = (f: number[][]) => Math.abs(f.reduce((sum, t) => sum + area(t.map((k) => all[k])), 0) - want) < 1e-4;
    const clean = [0, 0.13, 0.71, 1.3, 2.2, 3.7].map(cut).find(whole);
    if (!clean) console.warn(`a hole in a ${mat} panel does not cut cleanly: ${JSON.stringify(holes)}`);
    const faces = clean ?? cut(0);
    for (const t of faces) {
      const [p, q, r] = t.map((i) => to3d(all[i].x, all[i].y));
      this.tri(mat, p, q, r, { dir });
    }
  }

  /** The normal of each corner of a material, in `tris` order: the face's own, or the blend of its neighbours in a `soft` zone. */
  normals(mat: string): P[] {
    const xyz = this.tris.get(mat) ?? [];
    const corners = Array.from({ length: xyz.length / 3 }, (_, i): P => [xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]]);
    // As long as the face is big, so slivers hardly count.
    const faces = Array.from({ length: corners.length / 3 }, (_, i) => cross(sub(corners[i * 3 + 1], corners[i * 3]), sub(corners[i * 3 + 2], corners[i * 3])));
    const { soft } = this;
    if (!soft || !PAINTED.has(mat)) return corners.map((_, i) => unit(faces[Math.floor(i / 3)]));
    const key = (p: P) => p.map((v) => Math.round(v * 500)).join();
    const meet = new Map<string, P[]>();
    corners.forEach((p, i) => meet.set(key(p), [...(meet.get(key(p)) ?? []), faces[Math.floor(i / 3)]]));
    const near = Math.cos((soft.angle * Math.PI) / 180);
    return corners.map((p, i) => {
      const own = unit(faces[Math.floor(i / 3)]);
      if (!soft.zone(p)) return own;
      return unit(meet.get(key(p))!.filter((f) => dot(unit(f), own) > near).reduce<P>((s, f) => [s[0] + f[0], s[1] + f[1], s[2] + f[2]], [0, 0, 0]));
    });
  }

  get count() {
    return [...this.tris.values()].reduce((s, t) => s + t.length / 9, 0);
  }
}

/** Materials that show the livery. */
const PAINTED = new Set(['Paint', 'Paint2', 'Stripe']);

export interface CarNode {
  name: string;
  part?: PartBuilder;
  position?: P;
  /** Turn about Y, radians. */
  turnY?: number;
  extras?: unknown;
  children?: CarNode[];
}

const linear = (hex: string) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

/** Write a node tree as a .glb: one mesh per part, one primitive per material. */
export function writeGlb(root: CarNode, generator: string): Buffer {
  const names = Object.keys(CAR_MATERIALS);
  const chunks: Buffer[] = [];
  let length = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const meshes: object[] = [];
  const nodes: object[] = [];

  const push = (data: Float32Array | Uint16Array | Int8Array, target: number) => {
    const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const pad = Buffer.alloc((4 - (b.length % 4)) % 4);
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: b.length, target });
    chunks.push(b, pad);
    length += b.length + pad.length;
    return bufferViews.length - 1;
  };

  const mesh = (part: PartBuilder, name: string) => {
    const primitives = [...part.tris].map(([mat, xyz]) => {
      // Split corners with face normals: flat shading, whatever loads the file, apart from soft zones.
      const seen = new Map<string, number>();
      const pos: number[] = [];
      const nor: number[] = [];
      const liv: number[] = [];
      const look: number[] = [];
      const paint = part.paint.get(mat)!;
      const looks = part.lookOf(mat);
      const normals = part.normals(mat);
      const index: number[] = [];
      for (let i = 0; i < xyz.length; i += 9) {
        const [a, b, c] = [0, 3, 6].map((k): P => [xyz[i + k], xyz[i + k + 1], xyz[i + k + 2]]);
        // Signed bytes, padded to four.
        const from = [...looks.slice(i / 3, i / 3 + 3).map((v) => Math.round(v * 127)), 0];
        for (const [k, p] of [a, b, c].entries()) {
          const q = p.map((v) => +v.toFixed(4));
          const n = normals[i / 3 + k].map((v) => +v.toFixed(4));
          const l = paint.slice(i + k * 3, i + k * 3 + 3).map((v) => +v.toFixed(4));
          const key = `${q}|${n}|${l}|${from}`;
          let at = seen.get(key);
          if (at === undefined) {
            seen.set(key, (at = pos.length / 3));
            pos.push(...q);
            nor.push(...n);
            liv.push(...l);
            look.push(...from);
          }
          index.push(at);
        }
      }
      const axis = (k: number) => pos.filter((_, i) => i % 3 === k);
      const count = pos.length / 3;
      const lo = [0, 1, 2].map((k) => Math.fround(Math.min(...axis(k))));
      const hi = [0, 1, 2].map((k) => Math.fround(Math.max(...axis(k))));
      accessors.push({ bufferView: push(new Float32Array(pos), 34962), componentType: 5126, count, type: 'VEC3', min: lo, max: hi });
      accessors.push({ bufferView: push(new Float32Array(nor), 34962), componentType: 5126, count, type: 'VEC3' });
      accessors.push({ bufferView: push(new Uint16Array(index), 34963), componentType: 5123, count: index.length, type: 'SCALAR' });
      const at = accessors.length;
      const painted = PAINTED.has(mat);
      if (painted) {
        accessors.push({ bufferView: push(new Float32Array(liv), 34962), componentType: 5126, count, type: 'VEC3' });
        accessors.push({ bufferView: push(new Int8Array(look), 34962), componentType: 5120, normalized: true, count, type: 'VEC4' });
      }
      return { attributes: { POSITION: at - 3, NORMAL: at - 2, ...(painted && { _LIVERY: at, _LIVERYNORMAL: at + 1 }) }, indices: at - 1, material: names.indexOf(mat) };
    });
    meshes.push({ name, primitives });
    return meshes.length - 1;
  };

  const add = (n: CarNode): number => {
    const at = nodes.push({}) - 1;
    const half = (n.turnY ?? 0) / 2;
    nodes[at] = {
      name: n.name,
      ...(n.part && { mesh: mesh(n.part, n.name) }),
      ...(n.position && { translation: [...n.position] }),
      ...(n.turnY && { rotation: [0, Math.sin(half), 0, Math.cos(half)] }),
      ...(n.extras !== undefined && { extras: n.extras }),
      ...(n.children && { children: n.children.map(add) }),
    };
    return at;
  };
  add(root);

  const json = {
    asset: { version: '2.0', generator },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes,
    materials: names.map((name) => {
      const m = CAR_MATERIALS[name];
      return {
        name,
        pbrMetallicRoughness: { baseColorFactor: [...linear(m.color), 1], metallicFactor: m.metalness ?? 0, roughnessFactor: m.roughness },
        ...(m.emissive && { emissiveFactor: linear(m.emissive) }),
      };
    }),
    accessors,
    bufferViews,
    buffers: [{ byteLength: length }],
  };
  const text = Buffer.from(JSON.stringify(json));
  const jsonChunk = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = (n: number, type: number) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(n, 0);
    b.writeUInt32LE(type, 4);
    return b;
  };
  const top = Buffer.alloc(12);
  top.writeUInt32LE(0x46546c67, 0);
  top.writeUInt32LE(2, 4);
  top.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + bin.length, 8);
  return Buffer.concat([top, head(jsonChunk.length, 0x4e4f534a), jsonChunk, head(bin.length, 0x004e4942), bin]);
}
