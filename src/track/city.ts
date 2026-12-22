/**
 * City skylines, from the `skyline` scenery tag. Built to cost almost nothing:
 * every tower is a handful of flat faces in ONE mesh with ONE tiny window
 * texture (two draw calls however big the city is), and towers neither cast nor
 * receive shadows. Render only.
 *
 * A tower is {x, z, w, d, h, yaw, style, colour}. The styles are shapes, not
 * places, so any city track can use them.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { SkylineTag, Tower } from './scenery';

type V3 = [number, number, number];
/** A plain face: every corner on the middle of the texture's first, white texel. */
const PLAIN = Array(6).fill(0.5 / 32) as number[];

/** Metres of wall per repeat of the window texture: four bays across, four floors up. */
const [BAY, FLOOR] = [16, 15];

/** Faces with a colour each and windows laid out in metres. */
class CityBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private c = new THREE.Color();
  get triangles() {
    return this.pos.length / 9;
  }
  /** Quad a-b-c-d; `u` (`u1` along the top) and `v` are its size in window repeats (0 = a plain face). */
  quad(a: V3, b: V3, c: V3, d: V3, colour: string, u = 0, v = 0, u1 = u) {
    if (!u) {
      this.tri(a, b, c, colour);
      this.tri(a, c, d, colour);
      return;
    }
    this.tri(a, b, c, colour, [0, 0, u, 0, (u + u1) / 2, v]);
    this.tri(a, c, d, colour, [0, 0, (u + u1) / 2, v, (u - u1) / 2, v]);
  }
  tri(a: V3, b: V3, c: V3, colour: string, uv = PLAIN) {
    this.c.set(colour);
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.col.push(this.c.r, this.c.g, this.c.b);
    this.uv.push(...uv);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

/** The window pattern: light wall between darker panes, some brighter than others. 32 x 32 px. */
function windowTexture(): THREE.DataTexture {
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const [bx, by] = [Math.floor(x / 8), Math.floor(y / 8)];
      const pane = x % 8 >= 1 && y % 8 >= 2;
      // The first texel stays white, so faces without windows are plain.
      const v = pane ? 196 + hash2(bx, by + 3) * 40 : 255;
      const i = (y * n + x) * 4;
      px[i] = v * (pane ? 0.94 : 1);
      px[i + 1] = v;
      px[i + 2] = Math.min(255, v * (pane ? 1.08 : 1));
      px[i + 3] = 255;
    }
  const t = new THREE.DataTexture(px, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A tower's own frame: x across, z deep, y up from its foot. */
class Site {
  private c: number;
  private s: number;
  constructor(
    readonly t: Tower,
    readonly b: CityBuilder,
    readonly y: number,
  ) {
    this.c = Math.cos(t.yaw ?? 0);
    this.s = Math.sin(t.yaw ?? 0);
  }
  p(x: number, y: number, z: number): V3 {
    return [this.t.x + x * this.c + z * this.s, this.y + y, this.t.z - x * this.s + z * this.c];
  }
  /** Walls between two outlines (same number of corners, seen from above going round), windows included. No bottom. */
  walls(lo: [number, number][], hi: [number, number][], y0: number, y1: number, colour: string | ((i: number) => string), windows = true) {
    const n = lo.length;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]];
      const w0 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const w1 = Math.hypot(c[0] - d[0], c[1] - d[1]);
      const col = typeof colour === 'string' ? colour : colour(i);
      // Whole bays and floors only, so windows never get cut at a corner.
      const bays = (w: number) => Math.max(1, Math.round((w / BAY) * 4)) / 4;
      if (windows) this.b.quad(this.p(a[0], y0, a[1]), this.p(b[0], y0, b[1]), this.p(c[0], y1, c[1]), this.p(d[0], y1, d[1]), col, bays(w0), Math.max(1, Math.round(((y1 - y0) / FLOOR) * 4)) / 4, bays(w1));
      else this.b.quad(this.p(a[0], y0, a[1]), this.p(b[0], y0, b[1]), this.p(c[0], y1, c[1]), this.p(d[0], y1, d[1]), col);
    }
  }
  roof(o: [number, number][], y: number, colour: string) {
    for (let i = 1; i + 1 < o.length; i++) this.b.tri(this.p(o[0][0], y, o[0][1]), this.p(o[i][0], y, o[i][1]), this.p(o[i + 1][0], y, o[i + 1][1]), colour);
  }
  block(o: [number, number][], y0: number, y1: number, colour: string, roof = '#8f9498', windows = true) {
    this.walls(o, o, y0, y1, colour, windows);
    this.roof(o, y1, roof);
  }
  mast(h0: number, h1: number, w: number, colour = '#d7dbde') {
    this.walls(rect(w, w), rect(w * 0.3, w * 0.3), h0, h1, colour, false);
  }
}

/** A rectangle about (ox, oz), corners cut by `cut`; counter-clockwise from above so walls face out. */
function rect(w: number, d: number, cut = 0, ox = 0, oz = 0): [number, number][] {
  const [a, b] = [w / 2, d / 2];
  const o: [number, number][] = cut
    ? [[-a + cut, b], [a - cut, b], [a, b - cut], [a, -b + cut], [a - cut, -b], [-a + cut, -b], [-a, -b + cut], [-a, b - cut]]
    : [[-a, b], [a, b], [a, -b], [-a, -b]];
  return o.map(([x, z]) => [x + ox, z + oz]);
}
const ring = (r: number, n: number, ox = 0, oz = 0): [number, number][] => Array.from({ length: n }, (_, k) => [ox + Math.sin((k / n) * 2 * Math.PI) * r, oz + Math.cos((k / n) * 2 * Math.PI) * r]);

const SHAPES: Record<Tower['style'], (s: Site, t: Tower, seed: number) => void> = {
  /** A plain block, some with a plant room on top. */
  box(s, t, seed) {
    s.block(rect(t.w, t.d), 0, t.h, t.colour);
    if (hash2(seed, 3) > 0.45) s.block(rect(t.w * 0.5, t.d * 0.5), t.h, t.h + 6, '#a9adaf', '#8f9498', false);
  },
  /** Steps in once or twice on the way up. */
  setback(s, t) {
    s.block(rect(t.w, t.d), 0, t.h * 0.62, t.colour);
    s.block(rect(t.w * 0.78, t.d * 0.78), t.h * 0.62, t.h * 0.9, t.colour);
    s.block(rect(t.w * 0.45, t.d * 0.45), t.h * 0.9, t.h, t.accent ?? t.colour);
  },
  /** Tall glass with cut corners, tapering near the top into a crown of open fins (the IFC towers). */
  crown(s, t) {
    const c = Math.min(t.w, t.d) * 0.16;
    const at = (k: number) => rect(t.w * k, t.d * k, c * k);
    s.walls(at(1), at(1), 0, t.h * 0.62, t.colour);
    s.walls(at(1), at(0.93), t.h * 0.62, t.h * 0.83, t.colour);
    s.walls(at(0.93), at(0.8), t.h * 0.83, t.h * 0.94, t.colour);
    s.roof(at(0.8), t.h * 0.94, '#c9d0d4');
    const top = at(0.8);
    const tip = at(0.62);
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      for (const [f0, f1] of i % 2 ? [[0.1, 0.9]] : [[0, 0.16], [0.28, 0.44], [0.56, 0.72], [0.84, 1]]) {
        const q = (o: [number, number][], f: number, y: number) => s.p(o[i][0] + (o[j][0] - o[i][0]) * f, y, o[i][1] + (o[j][1] - o[i][1]) * f);
        const [a, b, d, e] = [q(top, f0, t.h * 0.94), q(top, f1, t.h * 0.94), q(tip, f1, t.h), q(tip, f0, t.h)];
        s.b.quad(a, b, d, e, '#dfe5e8');
        s.b.quad(b, a, e, d, '#b9c2c7');
      }
    }
  },
  /** A glass and gold shaft under a stepped pyramid with a mast (Central Plaza). */
  pyramid(s, t) {
    const c = Math.min(t.w, t.d) * 0.22;
    const top = t.h * 0.78;
    s.walls(rect(t.w, t.d, c), rect(t.w, t.d, c), 0, top, (i) => (i % 2 ? '#8fa9ba' : (t.accent ?? t.colour)));
    s.walls(rect(t.w * 0.9, t.d * 0.9, c * 0.9), rect(t.w * 0.72, t.d * 0.72, c * 0.72), top, t.h * 0.83, '#b7c4cb');
    s.walls(rect(t.w * 0.72, t.d * 0.72, c * 0.72), rect(t.w * 0.05, t.d * 0.05, 0.4), t.h * 0.83, t.h * 0.92, '#8b9ba5', false);
    s.mast(t.h * 0.9, t.h, 3);
  },
  /** Four triangular shafts of different heights with white bracing (the Bank of China). */
  facets(s, t) {
    const a = t.w / 2;
    const o: [number, number][] = [[-a, a], [a, a], [a, -a], [-a, -a]];
    const tops = [0.42, 0.62, 0.82, 1].map((k) => k * t.h * 0.86);
    for (let i = 0; i < 4; i++) {
      const [p, q] = [o[i], o[(i + 1) % 4]];
      const H = tops[i];
      const slope = t.h * 0.1;
      const tri: [number, number][] = [p, q, [0, 0]];
      s.walls(tri, tri, 0, H, i % 2 ? t.colour : (t.accent ?? t.colour));
      s.b.tri(s.p(p[0], H, p[1]), s.p(q[0], H, q[1]), s.p(0, H + slope, 0), '#a9c3d1');
      s.b.tri(s.p(q[0], H, q[1]), s.p(0, H, 0), s.p(0, H + slope, 0), t.colour);
      s.b.tri(s.p(0, H, 0), s.p(p[0], H, p[1]), s.p(0, H + slope, 0), t.colour);
      // The white crosses: thin strips just off the glass.
      const nx = (p[0] + q[0]) / 2 / a;
      const nz = (p[1] + q[1]) / 2 / a;
      const f = (k: number, y: number): V3 => s.p(p[0] + (q[0] - p[0]) * k + nx * 0.4, y, p[1] + (q[1] - p[1]) * k + nz * 0.4);
      const step = t.h * 0.172;
      const w = 2.6;
      for (let y = 0; y < H - 1; y += step) {
        const y1 = Math.min(H, y + step);
        const k1 = (y1 - y) / step;
        s.b.quad(f(0, y), f(0.03, y), f(k1, y1), f(k1 - 0.03, y1), '#eef2f3');
        s.b.quad(f(0.97, y), f(1, y), f(1 - k1 + 0.03, y1), f(1 - k1, y1), '#eef2f3');
        s.b.quad(f(0, y1 - w), f(1, y1 - w), f(1, y1), f(0, y1), '#eef2f3');
      }
    }
    for (const x of [-3, 3]) {
      const m = rect(1.4, 1.4, 0, x, 0);
      s.walls(m, m, t.h * 0.9, t.h * 1.12, '#e8ecee', false);
    }
  },
  /** Two slabs joined at the top: a building with a doorway through it (the government offices at Tamar). */
  gate(s, t) {
    const leg = t.w * 0.33;
    for (const x of [-1, 1]) s.block(rect(leg, t.d, 0, (x * (t.w - leg)) / 2), 0, t.h, t.colour, '#59636b');
    const bridge = rect(t.w - leg * 2 + 1, t.d * 0.86);
    s.block(bridge, t.h * 0.68, t.h, t.accent ?? t.colour, '#59636b');
    const under = rect(t.w - leg * 2 + 1, t.d * 0.86);
    s.roof([...under].reverse(), t.h * 0.68, '#454d54');
  },
  /** A round tower. */
  round(s, t) {
    s.block(ring(t.w / 2, 12), 0, t.h, t.colour);
    s.block(ring(t.w * 0.32, 12), t.h, t.h + 8, t.accent ?? t.colour);
  },
  /** Slab with a waist: wide, narrow, wide again (the Lippo Centre, the old barracks tower at Tamar). */
  waist(s, t) {
    const o = rect(t.w, t.d, t.w * 0.2);
    const n = rect(t.w * 0.6, t.d * 0.6, t.w * 0.12);
    s.walls(n, n, 0, t.h * 0.14, t.accent ?? t.colour);
    s.walls(n, o, t.h * 0.14, t.h * 0.24, t.colour, false);
    s.block(o, t.h * 0.24, t.h, t.colour);
  },
  /** Low halls under big curved roofs that sweep out over the water (the convention centre). */
  wings(s, t) {
    s.block(rect(t.w * 0.86, t.d * 0.8), 0, t.h * 0.55, '#8fa3ad', '#c9cdcf');
    const n = 7;
    for (const [z0, z1, k] of [[t.d * 0.62, t.d * 0.1, 0.72], [t.d * 0.2, -t.d * 0.3, 1], [-t.d * 0.2, -t.d * 0.66, 0.8]] as [number, number, number][]) {
      const arch = (f: number, z: number, lift: number): V3 => {
        const x = (f - 0.5) * t.w * (0.8 + 0.3 * k);
        return s.p(x, t.h * (0.5 + 0.5 * k * Math.sin(Math.PI * (0.12 + 0.76 * f))) + lift, z);
      };
      for (let i = 0; i < n; i++) {
        const [f0, f1] = [i / n, (i + 1) / n];
        s.b.quad(arch(f0, z0, 0), arch(f1, z0, 0), arch(f1, z1, t.h * 0.14), arch(f0, z1, t.h * 0.14), i % 2 ? '#d9dcdd' : '#e4e7e8');
        s.b.quad(arch(f1, z0, -0.8), arch(f0, z0, -0.8), arch(f0, z1, t.h * 0.14 - 0.8), arch(f1, z1, t.h * 0.14 - 0.8), '#7d868b');
      }
    }
  },
};

export function buildSkyline(group: THREE.Group, tag: SkylineTag, y: number) {
  const b = new CityBuilder();
  tag.towers.forEach((t, i) => SHAPES[t.style](new Site(t, b, y - 0.5), t, i));
  if (!b.triangles) return;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: windowTexture(), flatShading: true, emissive: '#1c2226' });
  const m = new THREE.Mesh(b.build(), mat);
  m.name = 'Skyline';
  group.add(m);
}
