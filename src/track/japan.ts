/**
 * Landmarks for the Japan track (track 22, Ebisu): Mount Fuji on the horizon,
 * vermilion torii gates over the road, in a pond and up the hill to a shrine, a
 * castle, a five-storey pagoda, a street of old wooden shops, a festival with
 * its drum tower and stalls, carp streamers, tall banners, cherry trees that
 * drop their petals, red maples, bamboo, thatched farmhouses above the rice
 * terraces, Fukushima's nodding red cow and the bullet train. Render only.
 * Called from landmarks.ts, in the same frame: `u` runs along the front, `v`
 * back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import { Pictures, texture } from './pictures';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import { TrackPath } from './trackPath';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const VERMILION = '#d8401f';
const RED = '#c8102e';
const BLACK = '#26231f';
const TIMBER = '#5a3f2b';
const DARK_TIMBER = '#3d2c20';
const PLASTER = '#f3eee0';
const SLATE = '#4b5560';
const STONE = '#8f8c84';
const GOLD = '#d9a92e';
const TURN = Math.PI * 2;
/** The first family found on the machine: Japanese fonts of macOS, Windows and Linux. */
const FONT = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Hiragino Sans", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", serif';
const shade = (colour: string, seed: number, amount = 0.06) => new THREE.Color(colour).offsetHSL(0, 0, (hash2(seed, 611) - 0.5) * amount);
/** [x, y, z] as wall() wants it: x, z, y. */
const flat = ([x, y, z]: V3): [number, number, number] => [x, z, y];

// --- Shared shapes ---------------------------------------------------------------------

/** A Japanese roof: hipped below, its corners turned up, with a gable on top (`gable`) or drawn up to a point. */
function roof(s: Site, u0: number, u1: number, v0: number, v1: number, y: number, h: number, colour: string, { gable = true, lift = 0.35, under = DARK_TIMBER }: { gable?: boolean; lift?: number; under?: string } = {}) {
  const [um, vm] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const half = (v1 - v0) / 2;
  const cut = half * (gable ? 0.5 : 0.55);
  const eaves = [s.p(u0, v0, y + lift), s.p(um, v0, y), s.p(u1, v0, y + lift), s.p(u1, vm, y), s.p(u1, v1, y + lift), s.p(um, v1, y), s.p(u0, v1, y + lift), s.p(u0, vm, y)];
  const [a0, a1, b0, b1, m] = [u0 + cut, u1 - cut, v0 + cut, v1 - cut, y + h * 0.42];
  const upper = [s.p(a0, b0, m), s.p(um, b0, m), s.p(a1, b0, m), s.p(a1, vm, m), s.p(a1, b1, m), s.p(um, b1, m), s.p(a0, b1, m), s.p(a0, vm, m)];
  for (let k = 0; k < 8; k++) {
    const n = (k + 1) % 8;
    s.fb.quad(eaves[k], eaves[n], upper[n], upper[k], shade(colour, k, 0.05));
  }
  // The dark boards under the eaves.
  for (let k = 0; k < 8; k += 2) s.fb.quad(eaves[k], eaves[k + 1], s.p(um, vm, y + 0.05), eaves[(k + 7) % 8], under);
  const edge = new THREE.Color(colour).multiplyScalar(0.72);
  if (gable) {
    const [r0, r1] = [s.p(a0, vm, y + h), s.p(a1, vm, y + h)];
    s.fb.quad(upper[0], upper[2], r1, r0, colour);
    s.fb.quad(upper[4], upper[6], r0, r1, colour);
    s.fb.tri(upper[6], upper[0], r0, PLASTER);
    s.fb.tri(upper[2], upper[4], r1, PLASTER);
    s.fb.wall(...flat(s.p(a0 - 0.3, vm, y + h)), ...flat(s.p(a1 + 0.3, vm, y + h)), 0.3, 0.42, edge, edge, 0.1);
  } else {
    const top = s.p(um, vm, y + h);
    for (let k = 0; k < 8; k++) s.fb.tri(upper[k], upper[(k + 1) % 8], top, shade(colour, k + 9, 0.05));
  }
}

/** A torii across the front, its posts at u0 and u1 standing on their own ground, `h` high to the lower beam. */
function torii(s: Site, u0: number, u1: number, v: number, ground: (u: number) => number, h: number, colour = VERMILION) {
  const span = u1 - u0;
  const t = h * 0.075;
  const y = Math.max(ground(u0), ground(u1));
  const lean = h * 0.03;
  for (const [u, side] of [[u0, 1], [u1, -1]] as P[]) {
    const g = ground(u);
    // Six-sided posts that lean in a little, on black feet.
    const ring = (r: number, at: number, shift: number) => [0, 1, 2, 3, 4, 5].map((k) => s.p(u + shift * side + Math.cos((k / 6) * TURN) * r, v + Math.sin((k / 6) * TURN) * r, at));
    const levels: [number, number, number, string][] = [[t * 0.68, g - 0.6, 0, BLACK], [t * 0.66, g + h * 0.1, lean * 0.1, BLACK], [t * 0.55, g + h * 0.1, lean * 0.1, colour], [t * 0.46, y + h, lean, colour]];
    for (const [i, j] of [[0, 1], [2, 3]]) {
      const [a, b] = [ring(...(levels[i].slice(0, 3) as [number, number, number])), ring(...(levels[j].slice(0, 3) as [number, number, number]))];
      for (let k = 0; k < 6; k++) s.fb.quad(a[k], a[(k + 1) % 6], b[(k + 1) % 6], b[k], shade(levels[i][3], k, 0.04));
    }
  }
  const um = (u0 + u1) / 2;
  s.box(um, v, y + h * 0.77, span + h * 0.2, t * 0.62, t * 1.05, colour);
  s.box(um, v, y + h * 0.77 + t, t * 1.1, t * 0.7, h * 0.23 - t, colour);
  // The two top beams curve up towards their ends; the upper one is black.
  const over = h * 0.2 + 0.2;
  const N = 8;
  const rise = (k: number) => Math.pow(Math.abs(k / N - 0.5) * 2, 2) * h * 0.055;
  for (let k = 0; k < N; k++) {
    const [a, b] = [u0 - over + ((span + 2 * over) * k) / N, u0 - over + ((span + 2 * over) * (k + 1)) / N];
    s.fb.wall(...flat(s.p(a, v, y + h + rise(k))), ...flat(s.p(b, v, y + h + rise(k + 1))), t * 0.9, t * 1.05, colour, colour, 0);
    s.fb.wall(...flat(s.p(a * 1.0, v, y + h + t * 0.9 + rise(k))), ...flat(s.p(b, v, y + h + t * 0.9 + rise(k + 1))), t * 0.5, t * 1.5, BLACK, '#3a3631', 0);
  }
  return y;
}

/** A round lump of flat faces with three radii, turned by `yaw`. */
function blob(fb: FlatBuilder, [x, y, z]: V3, [rx, ry, rz]: V3, yaw: number, colour: string, N = 9, M = 6) {
  const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (i: number, j: number): V3 => {
    const [a, b] = [(i / N) * TURN, (j / M) * Math.PI];
    const [px, pz] = [Math.cos(a) * Math.sin(b) * rx, Math.sin(a) * Math.sin(b) * rz];
    return [x + px * c + pz * sn, y - Math.cos(b) * ry, z - px * sn + pz * c];
  };
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const col = shade(colour, i * 7 + j, 0.035);
      if (j > 0) fb.tri(at(i, j), at(i, j + 1), at(i + 1, j), col);
      if (j < M - 1) fb.tri(at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), col);
    }
}

/** A paper lantern: a small eight-sided barrel with black rims. */
function lantern(fb: FlatBuilder, [x, y, z]: V3, r: number, colour: string) {
  const ring = (f: number, h: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((k): V3 => [x + Math.cos((k / 8) * TURN) * r * f, y + h * r, z + Math.sin((k / 8) * TURN) * r * f]);
  const rings: [number, number, string][] = [[0.5, -1.3, BLACK], [0.6, -1.1, colour], [1, -0.4, colour], [1, 0.4, colour], [0.6, 1.1, BLACK], [0.5, 1.3, BLACK]];
  for (let j = 0; j + 1 < rings.length; j++) {
    const [a, b] = [ring(rings[j][0], rings[j][1]), ring(rings[j + 1][0], rings[j + 1][1])];
    for (let k = 0; k < 8; k++) fb.quad(a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k], rings[j][2]);
  }
}

/** Lanterns on a sagging line between two points. */
function lanternLine(fb: FlatBuilder, a: V3, b: V3, sag: number, every: number, colours: string[], r = 0.28) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / every));
  const at = (k: number): V3 => {
    const t = k / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  };
  for (let k = 0; k < n; k++) {
    fb.wall(...flat(at(k)), ...flat(at(k + 1)), 0.04, 0.04, BLACK, BLACK, 0);
    if (k) lantern(fb, [at(k)[0], at(k)[1] - r * 1.4, at(k)[2]], r, colours[k % colours.length]);
  }
}

/** Copies of one shape, each with its own place, turn, size and tint. */
function plantOut(group: THREE.Group, name: string, fb: FlatBuilder, spots: { x: number; y: number; z: number; w: number; h: number; tint?: string }[]) {
  if (!spots.length) return;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
  const inst = new THREE.InstancedMesh(fb.build(), mat, spots.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach((p, i) => {
    q.setFromAxisAngle(up, hash2(i, 501) * TURN);
    m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.w, p.h, p.w));
    inst.setMatrixAt(i, m4);
    inst.setColorAt(i, new THREE.Color(p.tint ?? '#ffffff').offsetHSL(0, 0, -hash2(i, 503) * 0.08));
  });
  inst.name = name;
  inst.castShadow = true;
  inst.receiveShadow = true;
  group.add(inst);
}

// --- Horizon ---------------------------------------------------------------------------

/** Mount Fuji: the long even slopes, the snow running down in tongues, the flat broken top. It carries its own haze. */
function fuji(group: THREE.Group, s: Site) {
  const fb = new FlatBuilder();
  const [distance, R, H, FOOT, N] = [3500, 1850, 860, -150, 56];
  const profile: P[] = [[1, 0], [0.78, 0.09], [0.58, 0.22], [0.42, 0.38], [0.29, 0.56], [0.185, 0.74], [0.1, 0.92], [0.062, 1]];
  const at = (k: number, r: number): V3 => {
    const a = ((k % N) / N) * TURN;
    const [f, h] = profile[r];
    const wob = r > 0 && r < 7 ? (hash2(k % N, r + 3) - 0.5) * 0.028 : 0;
    const notch = r === 7 ? (hash2(k % N, 71) - 0.6) * 0.03 : 0;
    return s.p(distance + Math.cos(a) * R * f * (1 + wob), Math.sin(a) * R * f * (1 + wob), FOOT + (h + notch) * H);
  };
  const haze = ['#a9c1d0', '#98b2c5', '#86a2b9', '#7793ae', '#6d89a6', '#6b86a4', '#6b86a4'];
  for (let k = 0; k < N; k++) {
    /** How far down the snow comes here: it lies longest in the gullies. */
    const tongue = 3.4 + 1.5 * hash2(k, 21) - (k % 3 === 0 ? 0.9 : 0);
    for (let r = 0; r + 1 < profile.length; r++) {
      const [a, b, c, d] = [at(k, r), at(k + 1, r), at(k + 1, r + 1), at(k, r + 1)];
      const rock = shade(haze[r], k * 9 + r, 0.03);
      const snow = shade('#eef3f8', k * 5 + r, 0.03);
      if (r >= tongue) fb.quad(a, b, c, d, snow);
      else if (r + 1 > tongue) {
        // The snow ends in a point.
        const tip: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (d[1] - a[1]) * 0.1, (a[2] + b[2]) / 2];
        fb.tri(a, b, tip, rock);
        fb.tri(a, tip, d, rock);
        fb.tri(b, c, tip, rock);
        fb.tri(tip, c, d, snow);
      } else fb.quad(a, b, c, d, rock);
    }
  }
  const m = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, fog: false, side: THREE.DoubleSide, emissive: '#9fb8ca', emissiveIntensity: 0.22 }));
  m.name = 'MountFuji';
  group.add(m);
}

// --- Castle, pagoda, shrine -----------------------------------------------------------------

/** A castle keep: white walls in four shrinking storeys on a sloping stone base, gables on its roofs and gold dolphins on the top one. */
function castle(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(-2, length + 2, -2, depth + 2);
  const [um, vm] = [length / 2, depth / 2];
  const top = g.hi + 4.5;
  // The base: courses of rough stone, leaning in.
  const courses = Math.max(4, Math.round((top - g.lo + 1) / 1.5));
  const rect = (f: number, y: number) => [s.p(-f, -f, y), s.p(length + f, -f, y), s.p(length + f, depth + f, y), s.p(-f, depth + f, y)];
  for (let c = 0; c < courses; c++) {
    const [t0, t1] = [c / courses, (c + 1) / courses];
    const [y0, y1] = [g.lo - 1 + (top - g.lo + 1) * t0, g.lo - 1 + (top - g.lo + 1) * t1];
    const [a, b] = [rect(4.5 * (1 - t0) ** 1.6, y0), rect(4.5 * (1 - t1) ** 1.6, y1)];
    for (let f = 0; f < 4; f++) {
      const n = 9;
      const mix = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      for (let k = 0; k < n; k++) s.fb.quad(mix(a[f], a[(f + 1) % 4], k / n), mix(a[f], a[(f + 1) % 4], (k + 1) / n), mix(b[f], b[(f + 1) % 4], (k + 1) / n), mix(b[f], b[(f + 1) % 4], k / n), shade(STONE, c * 40 + f * 10 + k, 0.13));
    }
  }
  const lid = rect(0, top);
  s.fb.quad(lid[0], lid[1], lid[2], lid[3], '#a5a196');
  let y = top;
  const tiers: [number, number, number][] = [[0.94, 5.4, 2.3], [0.78, 4.6, 2.2], [0.6, 4.2, 2.1], [0.43, 4, 3.4]];
  tiers.forEach(([f, h, r], i) => {
    const [w, d] = [length * f, depth * f];
    s.box(um, vm, y - 0.4, w, d, h + 0.6, '#f6f3ea');
    s.box(um, vm, y - 0.05, w + 0.12, d + 0.12, i === 0 ? 1.5 : 0.7, DARK_TIMBER); // black boards along the foot
    // Slit windows in pairs, on all four sides.
    for (let u = um - w / 2 + 1.5; u < um + w / 2 - 1; u += 2.3) for (const v of [vm - d / 2 - 0.05, vm + d / 2 + 0.05]) s.box(u, v, y + h * 0.45, 1, 0.1, h * 0.3, '#3a4046');
    for (let v = vm - d / 2 + 1.5; v < vm + d / 2 - 1; v += 2.3) for (const u of [um - w / 2 - 0.05, um + w / 2 + 0.05]) s.box(u, v, y + h * 0.45, 0.1, 1, h * 0.3, '#3a4046');
    const o = 1.7;
    const last = i === tiers.length - 1;
    roof(s, um - w / 2 - o, um + w / 2 + o, vm - d / 2 - o, vm + d / 2 + o, y + h, last ? r : r * 1.55, SLATE, { gable: last, lift: 0.5, under: '#77736a' });
    if (!last) {
      // A small gable in the middle of the roof, on all four sides.
      const q = i === 1 ? 4.2 : 3;
      const yr = y + h + 0.35;
      for (const side of [-1, 1]) {
        const [vf, vb] = [vm + side * (d / 2 + o - 0.5), vm + side * d * 0.36];
        const peak = yr + q * 0.72;
        s.fb.tri(s.p(um - q, vf, yr), s.p(um + q, vf, yr), s.p(um, vf, peak), PLASTER);
        s.fb.quad(s.p(um - q - 0.5, vf + side * 0.4, yr - 0.2), s.p(um, vf + side * 0.4, peak + 0.3), s.p(um, vb, peak + 0.3), s.p(um - q - 0.5, vb, yr - 0.2), SLATE);
        s.fb.quad(s.p(um + q + 0.5, vf + side * 0.4, yr - 0.2), s.p(um, vf + side * 0.4, peak + 0.3), s.p(um, vb, peak + 0.3), s.p(um + q + 0.5, vb, yr - 0.2), '#56616d');
      }
    } else {
      // Gold dolphins, tails in the air, on both ends of the ridge.
      const end = w / 2 + o - (d / 2 + o) * 0.5;
      for (const side of [-1, 1]) {
        s.beam(um + side * end, vm, y + h + r + 0.2, um + side * (end + 0.5), vm, y + h + r + 1, 0.6, GOLD);
        s.beam(um + side * (end + 0.5), vm, y + h + r + 1, um + side * (end - 0.1), vm, y + h + r + 2, 0.35, GOLD);
      }
    }
    y += h + r * 0.62;
  });
}

/** A five-storey pagoda with its bronze spire. */
function pagoda(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length, 0, depth);
  const [um, vm] = [length / 2, depth / 2];
  s.box(um, vm, g.lo - 0.8, length + 3, depth + 3, g.hi - g.lo + 1.6, STONE, '#a9a59a');
  let y = g.hi + 0.8;
  for (let i = 0; i < 5; i++) {
    const w = length * (0.66 - i * 0.055);
    const h = i ? 2.7 : 3.6;
    s.box(um, vm, y, w, w, h, PLASTER);
    for (const e of [-1, -0.33, 0.33, 1]) {
      const q = (e * w) / 2;
      for (const f of [-1, 1]) {
        s.box(um + q, vm + (f * w) / 2, y, 0.34, 0.34, h, VERMILION);
        s.box(um + (f * w) / 2, vm + q, y, 0.34, 0.34, h, VERMILION);
      }
    }
    for (const f of [-1, 1]) {
      s.box(um, vm + (f * (w + 0.1)) / 2, y + 0.3, w * 0.3, 0.12, h * 0.7, '#7a2a1c');
      s.box(um + (f * (w + 0.1)) / 2, vm, y + 0.3, 0.12, w * 0.3, h * 0.7, '#7a2a1c');
    }
    // The balcony with its rail, and the brackets under the eaves.
    if (i) for (const [z, t] of [[-0.05, 0.18], [0.75, 0.1]]) s.box(um, vm, y + z, w + 1.3, w + 1.3, t, VERMILION);
    s.box(um, vm, y + h - 0.45, w + 1.1, w + 1.1, 0.5, VERMILION);
    const o = w / 2 + 2.5 - i * 0.12;
    roof(s, um - o, um + o, vm - o, vm + o, y + h, i === 4 ? 3 : 2.7, '#50606a', { gable: false, lift: 0.6, under: '#a83a22' });
    y += h + (i === 4 ? 2.8 : 1.45);
  }
  s.box(um, vm, y, 0.25, 0.25, 7.5, '#8a6d2f');
  for (let k = 0; k < 9; k++) s.box(um, vm, y + 1 + k * 0.55, 1.35 - k * 0.09, 1.35 - k * 0.09, 0.16, '#a98638');
  s.box(um, vm, y + 6.6, 0.6, 0.6, 0.7, GOLD);
}

/** A small shrine: a raised red hall under a big roof, steps, a rope with paper streamers, and two stone foxes. */
function shrine(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length, 0, depth);
  s.box(length / 2, depth / 2, g.lo - 0.8, length + 2, depth + 2, g.hi - g.lo + 1.6, STONE, '#a9a59a');
  const y = g.hi + 0.8;
  s.box(length / 2, depth * 0.58, y, length * 0.86, depth * 0.62, 0.9, DARK_TIMBER);
  s.box(length / 2, depth * 0.62, y + 0.9, length * 0.72, depth * 0.45, 3.2, PLASTER);
  for (let k = 0; k < 5; k++) for (const v of [depth * 0.38, depth * 0.86]) s.box(length * (0.14 + 0.18 * k), v, y + 0.9, 0.35, 0.35, 3.2, VERMILION);
  s.box(length / 2, depth * 0.39, y + 0.9, length * 0.34, 0.12, 2.6, '#6b2a1c');
  for (let k = 0; k < 4; k++) s.box(length / 2, depth * 0.24 - k * 0.45, y, length * 0.32, 0.5, 0.9 - k * 0.22, '#9b9789');
  roof(s, -0.6, length + 0.6, -0.4, depth + 1, y + 4.1, 4, '#5a6b5a', { lift: 0.6 });
  rope(s, length * 0.32, length * 0.68, depth * 0.36, y + 3.6, 0.22);
  for (const u of [0.4, length - 0.4]) {
    s.box(u, -0.6, y - 0.4, 0.9, 0.9, 1.2, STONE);
    blob(s.fb, s.p(u, -0.6, y + 1.35), [0.32, 0.6, 0.38], s.yaw, '#e8e5dc', 6, 4);
    blob(s.fb, s.p(u, -0.85, y + 2.05), [0.24, 0.26, 0.34], s.yaw, '#e8e5dc', 6, 4);
  }
}

/** A thick straw rope with white paper zigzags hanging from it. */
function rope(s: Site, u0: number, u1: number, v: number, y: number, t: number) {
  const n = 8;
  const sag = (k: number) => Math.sin((k / n) * Math.PI) * t * 2.4;
  const thick = (k: number) => t * (0.7 + Math.sin(((k + 0.5) / n) * Math.PI) * 0.8);
  for (let k = 0; k < n; k++) {
    const [a, b] = [u0 + ((u1 - u0) * k) / n, u0 + ((u1 - u0) * (k + 1)) / n];
    s.beam(a, v, y - sag(k), b, v, y - sag(k + 1), thick(k), k % 2 ? '#d9c083' : '#cbb070');
    if (k % 2) for (let j = 0; j < 3; j++) s.box(a + (j % 2 ? t * 0.7 : 0), v, y - sag(k) - t * 1.7 * (j + 1), t * 1.4, 0.05, t * 1.7, '#ffffff');
  }
}

/** Steps climbing through a tunnel of small gates. `points` is the way up. */
function toriiPath(s: Site, points: P[], width: number, ctx: LandmarkContext) {
  const line: P[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.1));
    for (let k = 0; k < n; k++) line.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  line.forEach((p, k) => {
    const q = line[Math.min(line.length - 1, k + 1)];
    const o = line[Math.max(0, k - 1)];
    const d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
    const [tx, tz] = [(q[0] - o[0]) / d, (q[1] - o[1]) / d];
    // The gate's front runs across the path.
    const gate = s.withFrame({ x: p[0] + tz * (width / 2), z: p[1] - tx * (width / 2), dirX: -tz, dirZ: tx, length: width } as Site['f']);
    const y = ctx.groundAt(...p);
    torii(gate, 0, width, 0, () => y, 3.9 + hash2(k, 41) * 0.3, k % 5 === 2 ? '#e04a22' : VERMILION);
    gate.box(width / 2, 0, y - 0.6, width * 0.8, 2.2, 0.75, '#9a968b', '#b0ab9f');
  });
}

// --- The garden ----------------------------------------------------------------------------

/** An arched bridge in red lacquer, from one bank (u = 0) to the other. */
function redBridge(s: Site, length: number, width: number, ctx: LandmarkContext) {
  const N = 12;
  const [g0, g1] = [ctx.groundAt(...s.at(0, 0)), ctx.groundAt(...s.at(length, 0))];
  const y = (k: number) => g0 + ((g1 - g0) * k) / N + 0.1 + Math.sin((k / N) * Math.PI) * 2.1;
  for (let k = 0; k < N; k++) {
    const [a, b] = [(k / N) * length, ((k + 1) / N) * length];
    s.fb.quad(s.p(a, 0, y(k)), s.p(b, 0, y(k + 1)), s.p(b, width, y(k + 1)), s.p(a, width, y(k)), k % 2 ? '#a9793f' : '#b5854a');
    for (const v of [0, width]) {
      s.beam(a, v, y(k) - 0.3, b, v, y(k + 1) - 0.3, 0.3, VERMILION);
      for (const h of [0.5, 0.95]) s.beam(a, v, y(k) + h, b, v, y(k + 1) + h, 0.1, VERMILION);
    }
  }
  for (let k = 0; k <= N; k += 2) for (const v of [0, width]) {
    s.box((k / N) * length, v, y(k) - (k === 0 || k === N ? 0.6 : 0.3), 0.2, 0.2, 1.6, VERMILION);
    s.box((k / N) * length, v, y(k) + (k === 0 || k === N ? 1 : 1.3), 0.26, 0.26, 0.25, GOLD);
  }
}

/** A tea house: a low open room with paper screens under a wide thatched roof, and a red parasol outside. */
function teaHouse(s: Site, length: number, depth: number, ground: Ground, ctx: LandmarkContext) {
  const g = ground(0, length, 0, depth);
  const y = g.hi + 0.5;
  s.box(length / 2, depth / 2, g.lo - 0.4, length + 1, depth + 1, y - g.lo + 0.4, DARK_TIMBER, '#9b7447');
  s.box(length / 2, depth * 0.62, y, length - 0.6, depth * 0.62, 2.5, '#efe7d2');
  for (let u = 0.3; u <= length - 0.2; u += (length - 0.6) / 6) {
    s.box(u, depth * 0.3, y, 0.14, 0.14, 2.5, DARK_TIMBER);
    s.box(u, 0, y, 0.16, 0.16, 2.5, DARK_TIMBER);
  }
  for (const h of [0.8, 1.6]) s.box(length / 2, depth * 0.3, y + h, length - 0.6, 0.08, 0.07, DARK_TIMBER);
  roof(s, -1.1, length + 1.1, -1.1, depth + 1, y + 2.5, 2.9, '#8d744d', { lift: 0.2 });
  // The parasol over a bench with a red cloth.
  const [u, v] = [-2.4, 1];
  const yp = ctx.groundAt(...s.at(u, v));
  s.box(u, v, yp, 0.1, 0.1, 2.7, DARK_TIMBER);
  for (let k = 0; k < 12; k++) {
    const rim = (i: number) => s.p(u + Math.cos((i / 12) * TURN) * 1.7, v + Math.sin((i / 12) * TURN) * 1.7, yp + 2.3);
    s.fb.tri(rim(k), rim(k + 1), s.p(u, v, yp + 2.9), k % 2 ? RED : '#d9283f');
  }
  s.box(u, v + 0.2, yp + 0.1, 2, 0.8, 0.4, RED);
}

function stoneLanterns(fb: FlatBuilder, points: P[], h: number, ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    const [y, yaw, k] = [ctx.groundAt(x, z), hash2(i, 91) * TURN, h / 2.4];
    for (const [at, w, tall, c] of [[-0.3, 0.95, 0.55, STONE], [0.25, 0.4, 0.95, '#9d998f'], [1.2, 0.85, 0.2, STONE], [1.4, 0.58, 0.45, '#f2dfa0'], [1.85, 1.15, 0.18, '#7d7a72'], [2.03, 0.65, 0.18, '#7d7a72'], [2.2, 0.22, 0.3, STONE]] as [number, number, number, string][]) fb.box(x, y + at * k, z, yaw, w * k, tall * k, w * k, c);
  });
}

// --- The street and the festival ----------------------------------------------------------------

const CLOTH = ['#1f3f77', '#c8102e', '#5b2a6b', '#2c6b4f', '#1c1c20', '#d97a1e'];

/** Old wooden shops side by side: lattice fronts, cloth over the doors, tiled roofs, lanterns under the eaves and people upstairs. */
function machiya(s: Site, length: number, depth: number, ground: Ground, signs: Pictures, crowd: CrowdSpot[], rng: () => number) {
  const n = Math.max(1, Math.round(length / 8.6));
  const w = length / n;
  for (let k = 0; k < n; k++) {
    const [u0, u1, um] = [k * w, (k + 1) * w, (k + 0.5) * w];
    const g = ground(u0, u1, 0, depth);
    const y = g.hi + 0.25;
    const tall = hash2(k, 15) > 0.4;
    const wood = [TIMBER, DARK_TIMBER, '#6b4a30'][k % 3];
    const upper = tall ? 3.2 : 2.7;
    s.box(um, depth / 2 + 0.4, g.lo - 0.5, w - 0.15, depth - 0.8, y - g.lo + 0.5 + 3.1, wood);
    s.box(um, depth / 2 + 0.9, y + 3.1, w - 0.15, depth - 1.8, upper, k % 2 ? PLASTER : '#e4d6b6');
    // Ground floor: an open shop with a lit back wall, a lattice beside it and the cloth over the door.
    s.box(um - w * 0.18, 0.74, y + 0.1, w * 0.5, 0.1, 2.5, '#f0c878');
    s.box(um - w * 0.18, 0.62, y + 0.1, w * 0.5, 0.2, 0.75, '#8a5d38', '#b98a55');
    for (let u = um + w * 0.12; u < u1 - 0.4; u += 0.32) s.box(u, 0.72, y + 0.2, 0.12, 0.12, 2.5, '#2a1f17');
    const cloth = CLOTH[(k * 5 + 1) % CLOTH.length];
    for (let j = 0; j < 4; j++) {
      const c = um - w * 0.18 + (j - 1.5) * w * 0.122;
      s.box(c, 0.45, y + 1.75, w * 0.112, 0.05, 1.05, cloth);
      if (j === 1 || j === 2) s.box(c, 0.41, y + 2.1, w * 0.05, 0.03, 0.38, '#f6f2e6');
    }
    // The low roof between the floors.
    const eave = (v0: number, v1: number, y0: number, y1: number) => {
      s.fb.quad(s.p(u0 - 0.1, v0, y0), s.p(u1 + 0.1, v0, y0), s.p(u1 + 0.1, v1, y1), s.p(u0 - 0.1, v1, y1), shade(SLATE, k, 0.08));
      s.box(um, v0, y0 - 0.14, w + 0.2, 0.16, 0.18, '#39414a');
    };
    eave(-0.7, 1.9, y + 2.95, y + 3.8);
    // Upstairs: a gallery with a rail, screens behind, and spectators.
    s.box(um, 1.75, y + 3.85, w - 0.5, 0.1, upper - 1.1, '#f3e6c4');
    for (let u = u0 + 0.5; u <= u1 - 0.4; u += (w - 1) / 6) s.box(u, 1.68, y + 3.8, 0.12, 0.12, upper - 0.8, wood);
    s.box(um, 1.2, y + 4.45, w - 0.4, 0.1, 0.12, wood);
    for (let u = u0 + 0.8; u < u1 - 0.6; u += 0.8) if (rng() < 0.55) {
      const [x, z] = s.at(u, 1.45);
      crowd.push({ x, y: y + 3.62, z, yaw: s.yaw });
    }
    // The main roof, ridge along the street, with its raised lines of tiles.
    const [ye, yr, vm] = [y + 3.1 + upper, y + 3.1 + upper + 2.3, depth / 2 + 0.6];
    eave(0.1, vm, ye, yr);
    s.fb.quad(s.p(u1 + 0.1, depth + 0.6, ye), s.p(u0 - 0.1, depth + 0.6, ye), s.p(u0 - 0.1, vm, yr), s.p(u1 + 0.1, vm, yr), SLATE);
    for (const u of [u0 + 0.05, u1 - 0.05]) s.fb.tri(s.p(u, 0.9, ye), s.p(u, depth, ye), s.p(u, vm, yr - 0.1), PLASTER);
    for (let u = u0 + 0.3; u < u1; u += 0.75) s.beam(u, 0.1, ye + 0.02, u, vm, yr + 0.02, 0.1, '#5d6873');
    s.box(um, vm, yr - 0.1, w + 0.2, 0.45, 0.45, '#39414a');
    // Lanterns under the eaves and a hanging sign.
    for (let u = u0 + 0.9; u < u1 - 0.4; u += 1.45) lantern(s.fb, s.p(u, -0.55, y + 2.3), 0.33, (Math.round(u * 7) + k) % 3 ? '#e23a26' : '#f7f0dc');
    const [a, h] = [((k * 3) % SIGNS.length) / SIGNS.length, 2.6];
    const us = u1 - 1.4;
    s.box(us, 1.02, y + 3.75, 1.2, 0.08, h + 0.12, wood);
    signs.add([s.p(us + 0.5, 0.95, y + 3.82), s.p(us - 0.5, 0.95, y + 3.82), s.p(us - 0.5, 0.95, y + 3.82 + h), s.p(us + 0.5, 0.95, y + 3.82 + h)], a, a + 1 / SIGNS.length);
  }
}

/** Festival stalls: a counter, goods, and an awning in broad stripes with a front flap. */
function yatai(s: Site, length: number, ctx: LandmarkContext) {
  const awning: [string, string][] = [['#d8262f', '#f7f3e8'], ['#f2b21c', '#d8262f'], ['#2360a8', '#f7f3e8'], ['#3b8f4a', '#f7f3e8'], ['#e4572e', '#f7d13d']];
  for (let u = 0, k = 0; u + 3.4 <= length; u += 4.4, k++) {
    const y = ctx.groundAt(...s.at(u + 1.7, 1.5));
    const [a, b] = awning[k % awning.length];
    for (const du of [0.1, 3.3]) for (const v of [0.1, 2.7]) s.box(u + du, v, y - 0.3, 0.1, 0.1, 2.8, '#c9b48a');
    s.box(u + 1.7, 0.5, y - 0.3, 3.2, 0.8, 1.25, a, '#e9dfc6');
    for (let j = 0; j < 5; j++) blob(s.fb, s.p(u + 0.5 + j * 0.6, 0.5, y + 1.1), [0.2, 0.18, 0.2], 0, ['#f08c2e', '#e6426f', '#f5e04b', '#8fc04a', '#f7f3e8'][(j + k) % 5], 5, 3);
    for (let j = 0; j < 7; j++) {
      const [p, q, c] = [u - 0.2 + (j * 3.8) / 7, u - 0.2 + ((j + 1) * 3.8) / 7, j % 2 ? b : a];
      s.fb.quad(s.p(p, -0.5, y + 2.2), s.p(q, -0.5, y + 2.2), s.p(q, 3, y + 3), s.p(p, 3, y + 3), c);
      s.fb.quad(s.p(p, -0.5, y + 1.75), s.p(q, -0.5, y + 1.75), s.p(q, -0.5, y + 2.2), s.p(p, -0.5, y + 2.2), c);
    }
    for (const du of [0.3, 3.1]) lantern(s.fb, s.p(u + du, -0.6, y + 1.5), 0.24, '#e23a26');
  }
}

/** The summer festival: a drum tower in red and white with lantern lines running out from it, stalls round the square and people dancing. */
function festival(s: Site, length: number, depth: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const [um, vm] = [length / 2, depth / 2];
  const y = ctx.groundAt(...s.at(um, vm));
  for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(um + a * 2.2, vm + b * 2.2, y - 0.5, 0.3, 0.3, 9.2, TIMBER);
  for (const [h, w] of [[2.6, 5.2], [5.2, 5]]) {
    s.box(um, vm, y + h, w, w, 0.25, TIMBER, '#c39a62');
    // The cloth round each deck, in red and white.
    for (let k = 0; k < 8; k++) for (const [du, dv, along] of [[0, -1, 1], [0, 1, 1], [-1, 0, 0], [1, 0, 0]]) {
      const t = ((k + 0.5) / 8 - 0.5) * w;
      s.box(um + (along ? t : (du * w) / 2), vm + (along ? (dv * w) / 2 : t), y + h + 0.25, along ? w / 8 : 0.07, along ? 0.07 : w / 8, 0.85, k % 2 ? '#f7f3e8' : RED);
    }
  }
  blob(s.fb, s.p(um, vm, y + 6.6), [0.8, 0.95, 0.95], s.yaw, '#8c3b1f', 10, 6); // the big drum
  roof(s, um - 3.4, um + 3.4, vm - 3.4, vm + 3.4, y + 8.6, 2.6, '#c8102e', { gable: false, lift: 0.5 });
  const posts: P[] = [[0, 0], [um, -1], [length, 0], [length + 1, vm], [length, depth], [um, depth + 1], [0, depth], [-1, vm]];
  for (const [u, v] of posts) {
    const g = ctx.groundAt(...s.at(u, v));
    s.box(u, v, g - 0.4, 0.16, 0.16, 5.2, TIMBER);
    lanternLine(s.fb, s.p(um + Math.sign(u - um) * 2.4, vm + Math.sign(v - vm) * 2.4, y + 8.5), s.p(u, v, g + 4.7), 1, 2, ['#e23a26', '#f7f0dc', '#f2b21c'], 0.36);
  }
  for (const [frame, len] of [[{ u: 2, v: -3.5, du: 1, dv: 0 }, length - 4], [{ u: length - 2, v: depth + 3.5, du: -1, dv: 0 }, length - 4]] as [{ u: number; v: number; du: number; dv: number }, number][]) {
    // Stalls turned to face the square.
    const [x, z] = s.at(frame.u, frame.v);
    const { dirX, dirZ } = s.f;
    yatai(s.withFrame({ x, z, dirX: -frame.du * dirX, dirZ: -frame.du * dirZ, length: len } as Site['f']), 0, ctx);
    const [x2, z2] = s.at(frame.u + frame.du * len, frame.v);
    yatai(s.withFrame({ x: x2, z: z2, dirX: -frame.du * dirX, dirZ: -frame.du * dirZ, length: len } as Site['f']), len, ctx);
  }
  for (let ring = 0; ring < 3; ring++)
    for (let a = 0; a < TURN; a += 1.5 / (6 + ring * 2.6)) {
      if (rng() < 0.2) continue;
      const [x, z] = s.at(um + Math.cos(a) * (6 + ring * 2.6), vm + Math.sin(a) * (6 + ring * 2.6));
      crowd.push({ x, y: ctx.groundAt(x, z), z, yaw: rng() * TURN });
    }
}

// --- Streamers and banners -------------------------------------------------------------------

/** Families of carp on tall poles: black, red, blue, green and orange, swimming in the wind. They move with the clock only. */
function koinobori(group: THREE.Group, s: Site, length: number, ctx: LandmarkContext) {
  const [N, RINGS] = [8, 9];
  const fish: { pole: V3; y: number; size: number; colour: string; phase: number }[] = [];
  const colours = ['#2b2f38', '#d8262f', '#2766b0', '#3b8f4a', '#ee7f22'];
  for (let u = 0, p = 0; u <= length; u += 12.5, p++) {
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.2, 0.2, 15.5, '#e9e6dc');
    s.box(u, 0, y + 15, 0.55, 0.55, 0.55, GOLD);
    [0, 1, 2, 3, 4].forEach((k) => fish.push({ pole: s.p(u, 0, 0), y: y + 13.4 - k * 1.95, size: 1 - k * 0.12, colour: colours[(k + (k ? p : 0)) % 5], phase: p * 1.7 + k * 0.9 }));
  }
  // The body: widest behind the mouth, then narrowing to a forked tail. Shares of the length and the radius.
  const body: P[] = [[0, 0.62], [0.05, 0.9], [0.18, 1], [0.36, 0.95], [0.55, 0.75], [0.72, 0.5], [0.84, 0.3], [0.9, 0.42], [1, 0.85]];
  const pos = new Float32Array(fish.length * (RINGS - 1) * N * 18);
  const col = new Float32Array(pos.length);
  const c = new THREE.Color();
  const paint = (o: number, colour: string) => {
    c.set(colour);
    for (let i = 0; i < 6; i++) col.set([c.r, c.g, c.b], o + i * 3);
  };
  const [wx, wz] = [s.f.dirX * 0.7 - s.f.dirZ * 0.7, s.f.dirZ * 0.7 + s.f.dirX * 0.7]; // where the wind blows
  const swim = (t: number) => {
    let o = 0;
    for (const f of fish) {
      const at = (r: number, k: number): V3 => {
        const [along, wide] = body[r];
        const [L, R] = [6.2 * f.size, 0.72 * f.size];
        const a = (k / N) * TURN;
        const wave = Math.sin(t * 3.1 + f.phase - along * 5) * along * 0.75 * f.size;
        const q = 0.35 + along * L;
        const side = Math.cos(a) * R * wide * (r > 6 ? 0.18 : 0.85) + wave;
        const up = Math.sin(a) * R * wide - along * along * 0.7 + Math.sin(t * 2.3 + f.phase * 1.3 - along * 4) * along * 0.35;
        return [f.pole[0] + wx * q - wz * side, f.y + up, f.pole[2] + wz * q + wx * side];
      };
      for (let r = 0; r + 1 < RINGS; r++)
        for (let k = 0; k < N; k++) {
          const [a, b, d, e] = [at(r, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k)];
          pos.set([...a, ...b, ...d, ...a, ...d, ...e], o);
          o += 18;
        }
    }
  };
  let o = 0;
  for (const f of fish)
    for (let r = 0; r + 1 < RINGS; r++)
      for (let k = 0; k < N; k++) {
        // A white face with a dark eye, scales in two tones, a pale belly.
        const eye = r === 1 && (k === 0 || k === 3);
        paint(o, eye ? '#1a1a1a' : r < 2 ? '#fbf8ef' : k === 5 || k === 6 ? '#f1eadb' : (r + k) % 2 ? f.colour : `#${new THREE.Color(f.colour).offsetHSL(0, 0, 0.12).getHexString()}`);
        o += 18;
      }
  swim(0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide }));
  m.name = 'CarpStreamers';
  m.onBeforeRender = () => {
    swim((performance.now() / 1000) % 3600);
    geo.attributes.position.needsUpdate = true;
  };
  group.add(m);
}

/** What the banners say: victory, Japan, festival, full power, good luck, Ebisu, rallycross, do your best. */
const BANNERS: [string, string, string][] = [
  ['必勝', '#c8102e', '#ffffff'], ['日本', '#ffffff', '#c8102e'], ['祭', '#1f3f77', '#ffffff'], ['全力', '#f2b21c', '#1c1c20'],
  ['大吉', '#5b2a6b', '#ffffff'], ['恵比寿', '#1c1c20', '#f2d27a'], ['ラリー', '#e2582a', '#ffffff'], ['頑張れ', '#2c7a57', '#ffffff'],
];
/** What the shops sell: ramen, sushi, tea, soba, sake, eel, sweets, hot spring. */
const SIGNS = ['拉麺', '寿司', '御茶', '蕎麦', '日本酒', '鰻', '和菓子', '温泉'];

/** Panels side by side, each with its characters written downwards. */
const writing = (panels: [string, string, string][], cell: number, h: number, band: boolean) =>
  texture(panels.length * cell, h, (g, _w, high) => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    panels.forEach(([text, back, ink], k) => {
      g.fillStyle = back;
      g.fillRect(k * cell, 0, cell, high);
      if (band) {
        g.fillStyle = ink;
        g.fillRect(k * cell, 0, cell, high * 0.04);
        g.fillRect(k * cell, high * 0.93, cell, high * 0.03);
      }
      const chars = [...text];
      const size = Math.min(cell * 0.78, (high * 0.82) / chars.length);
      g.font = `900 ${size}px ${FONT}`;
      g.fillStyle = ink;
      chars.forEach((ch, i) => {
        const y = high / 2 + (i - (chars.length - 1) / 2) * size * 1.06;
        // The long mark stands upright when written downwards.
        if (ch === 'ー') g.fillRect((k + 0.5) * cell - size * 0.06, y - size * 0.36, size * 0.12, size * 0.72);
        else g.fillText(ch, (k + 0.5) * cell, y);
      });
    });
  });

/** Tall banners on poles, one design after another. */
function nobori(s: Site, points: P[], h: number, banners: Pictures, ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    const y = ctx.groundAt(x, z);
    const yaw = Math.atan2(s.f.dirX, s.f.dirZ) + (hash2(i, 47) - 0.5) * 0.9;
    const [dx, dz] = [Math.sin(yaw) * 1.05, Math.cos(yaw) * 1.05];
    s.fb.box(x, y - 0.4, z, yaw, 0.08, h + 0.5, 0.08, '#efece2');
    s.fb.wall(x, z, y + h, x + dx, z + dz, y + h, 0.06, 0.06, '#efece2', '#efece2', 0);
    const k = (i * 3 + (Math.round(Math.abs(s.f.dirX) * 100) % 8)) % BANNERS.length;
    // One cloth for each side, so it reads the right way round from both.
    for (const side of [-1, 1]) {
      const at = (t: number, up: number): V3 => [x + dx * t + dz * 0.025 * side, y + up, z + dz * t - dx * 0.025 * side];
      const [a, b] = side > 0 ? [1, 0.06] : [0.06, 1];
      banners.add([at(a, h * 0.2), at(b, h * 0.2), at(b, h - 0.02), at(a, h - 0.02)], k / BANNERS.length, (k + 1) / BANNERS.length);
    }
  });
}

// --- Trees -----------------------------------------------------------------------------------

/** A spreading tree with a dark, leaning trunk and flat clouds of leaves: cherry or maple, by its tints. */
function spreading(group: THREE.Group, name: string, points: P[], h: number, tints: string[], ctx: LandmarkContext) {
  const trunk = new FlatBuilder();
  const crown = new FlatBuilder();
  const limb = (a: V3, b: V3, t0: number, t1: number) => {
    const ring = ([x, y, z]: V3, r: number) => [0, 1, 2, 3, 4].map((k): V3 => [x + Math.cos((k / 5) * TURN) * r, y, z + Math.sin((k / 5) * TURN) * r]);
    const [p, q] = [ring(a, t0), ring(b, t1)];
    for (let k = 0; k < 5; k++) trunk.quad(p[k], p[(k + 1) % 5], q[(k + 1) % 5], q[k], k % 2 ? '#4a382f' : '#54423a');
  };
  limb([0, -0.4, 0], [0.25, 2.3, 0.1], 0.36, 0.24);
  limb([0.25, 2.2, 0.1], [1.7, 4.2, 0.4], 0.2, 0.1);
  limb([0.25, 2.2, 0.1], [-1.5, 4.1, 0.9], 0.2, 0.1);
  limb([0.25, 2.2, 0.1], [0.1, 4.6, -1.5], 0.18, 0.1);
  for (const [x, y, z, r, t] of [[1.9, 4.6, 0.5, 1.75, 1], [-1.8, 4.4, 1.1, 1.8, 0.95], [0.1, 4.8, -1.8, 1.7, 0.97], [0.2, 5.9, 0.1, 2, 1], [0.6, 4, 2.1, 1.2, 0.92]]) blob(crown, [x, y, z], [r, r * 0.62, r], x, new THREE.Color().setScalar(t).getStyle(), 7, 4);
  const spots = points.map(([x, z], i) => {
    const k = (h / 7) * (0.8 + hash2(i, 131) * 0.45);
    return { x, y: ctx.groundAt(x, z), z, w: k * (0.95 + hash2(i, 133) * 0.25), h: k, tint: tints[Math.floor(hash2(i, 137) * tints.length)] };
  });
  plantOut(group, `${name}Trunks`, trunk, spots.map((p) => ({ ...p, tint: undefined })));
  plantOut(group, `${name}Crowns`, crown, spots);
}

/** Petals drifting down round the cherry trees. They move with the clock only. */
function petals(group: THREE.Group, points: P[], ctx: LandmarkContext) {
  const EACH = 9;
  const n = points.length * EACH;
  const base = points.flatMap(([x, z], i) => Array.from({ length: EACH }, (_, k) => [x + (hash2(i, k + 201) - 0.5) * 11, ctx.groundAt(x, z), z + (hash2(i, k + 221) - 0.5) * 11, hash2(i, k + 241)]));
  const pos = new Float32Array(n * 3);
  const move = (t: number) => {
    base.forEach(([x, y, z, f], i) => {
      const fall = (f + t * (0.07 + f * 0.05)) % 1;
      pos[i * 3] = x + fall * 7 + Math.sin(t * 1.4 + f * 40) * 0.6;
      pos[i * 3 + 1] = y + 5.6 * (1 - fall);
      pos[i * 3 + 2] = z + Math.cos(t * 1.1 + f * 60) * 0.7;
    });
  };
  move(0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffd9e6', size: 0.2, sizeAttenuation: true }));
  m.name = 'Petals';
  m.frustumCulled = false;
  m.onBeforeRender = () => {
    move((performance.now() / 1000) % 7200);
    geo.attributes.position.needsUpdate = true;
  };
  group.add(m);
}

/** Bamboo: clumps of tall jointed stems with light leaves near the top. */
function bamboo(group: THREE.Group, points: P[], h: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  for (let k = 0; k < 5; k++) {
    const [x, z, tall] = [(hash2(k, 301) - 0.5) * 3.4, (hash2(k, 303) - 0.5) * 3.4, 0.75 + hash2(k, 305) * 0.3];
    const [lx, lz] = [(hash2(k, 307) - 0.5) * 0.16, (hash2(k, 309) - 0.5) * 0.16];
    for (let j = 0; j < 3; j++) {
      const [a, b] = [(j / 3) * tall * 12, ((j + 1) / 3) * tall * 12 - 0.1];
      fb.box(x + lx * a, a - (j ? 0 : 0.4), z + lz * a, 0, 0.17, b - a + (j ? 0 : 0.4), 0.17, j % 2 ? '#7f9f45' : '#8dae4e', '#d3d9a0');
    }
    for (let j = 0; j < 3; j++) {
      const y = tall * 12 * (0.62 + j * 0.17);
      blob(fb, [x + lx * y + (hash2(k, j + 311) - 0.5) * 1.4, y, z + lz * y + (hash2(k, j + 317) - 0.5) * 1.4], [1.15 - j * 0.2, 0.75, 1.15 - j * 0.2], k + j, j % 2 ? '#7fa546' : '#94b957', 5, 3);
    }
  }
  plantOut(group, 'Bamboo', fb, points.map(([x, z], i) => {
    const k = (h / 12) * (0.8 + hash2(i, 331) * 0.4);
    return { x, y: ctx.groundAt(x, z), z, w: k, h: k };
  }));
}

// --- The valley ------------------------------------------------------------------------------

/** A farmhouse under a steep thatched roof, the gable ends open with rows of windows. */
function minka(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length, 0, depth);
  const y = g.hi + 0.3;
  s.box(length / 2, depth / 2, g.lo - 0.5, length, depth, y - g.lo + 0.5 + 2.8, TIMBER);
  for (let u = 1.2; u < length - 0.6; u += 2.1) s.box(u, -0.04, y + 0.4, 1.6, 0.1, 1.8, '#efe5cb');
  const [o, h, vm] = [1.1, 8.6, depth / 2];
  const top = y + 2.5;
  const thatch = (k: number) => shade('#8a7350', k, 0.06);
  for (const side of [-1, 1]) {
    const v = vm + side * (depth / 2 + o);
    const n = 5;
    for (let j = 0; j < n; j++) {
      const at = (u: number, t: number) => s.p(u, v + (vm - v) * t, top + h * t);
      s.fb.quad(at(-o, j / n), at(length + o, j / n), at(length + o, (j + 1) / n), at(-o, (j + 1) / n), thatch(j + (side + 1) * 7));
    }
  }
  for (const [u, out] of [[-0.2, -1], [length + 0.2, 1]]) {
    s.fb.tri(s.p(u, -0.4, top), s.p(u, depth + 0.4, top), s.p(u, vm, top + h - 0.8), '#6f5237');
    for (const [k, v] of [[1.2, -1.5], [1.2, 0], [1.2, 1.5], [3.6, -0.7], [3.6, 0.7]]) s.box(u + out * 0.08, vm + v, top + k, 0.12, 1, 1.2, '#f1ead6');
  }
  s.box(length / 2, vm, top + h - 0.35, length + 2 * o, 0.9, 0.55, '#6d5a3e');
}

/** Rice terraces: level strips of water and young rice, each held up by a bank of earth, following the slope. */
function riceTerraces(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const [CELL, STEP] = [2.6, 0.8];
  const [n, m] = [Math.round(length / CELL), Math.round(depth / CELL)];
  const level = (i: number, j: number) => {
    // The outline wanders, so it doesn't end in a straight cut.
    const [u, v] = [(i + 0.5) * CELL, (j + 0.5) * CELL];
    const inset = 5 + 5 * Math.sin(u / 11) + 3 * Math.sin(u / 4.7 + 2);
    if (v < inset || v > depth - inset * 0.8 || u < 4 + 4 * Math.sin(v / 7) || u > length - 4 - 4 * Math.sin(v / 6)) return null;
    const hs = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => ctx.groundAt(...s.at((i + a) * CELL, (j + b) * CELL)));
    return Math.ceil((Math.max(...hs) + 0.15) / STEP) * STEP;
  };
  const grid = Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => level(i, j)));
  const field = ['#8fbf52', '#86b84b', '#7fc0b8', '#9cc65c', '#79b9bd'];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const y = grid[i][j];
      if (y === null) continue;
      const [a, b, c, d] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => s.p(p * CELL, q * CELL, y));
      s.fb.quad(a, b, c, d, shade(field[Math.floor(hash2(Math.round(y / STEP), Math.floor(i / 14 + Math.round(y / STEP) * 0.37)) * field.length)], i * 50 + j, 0.02));
      for (const [di, dj, p, q] of [[0, -1, a, b], [1, 0, b, c], [0, 1, c, d], [-1, 0, d, a]] as [number, number, V3, V3][]) {
        const next = grid[i + di]?.[j + dj] ?? null;
        if (next !== null && next >= y) continue;
        const foot = next ?? y - 3;
        s.fb.quad([p[0], foot, p[2]], [q[0], foot, q[2]], [q[0], y + 0.22, q[2]], [p[0], y + 0.22, p[2]], next === null ? '#7d8a45' : '#6f8a3d');
      }
    }
}

/** The bullet train on its viaduct, `deck` m up. It runs by, and comes back the other way. It depends on the clock only. */
function shinkansen(group: THREE.Group, s: Site, points: P[], deck: number, ctx: LandmarkContext) {
  const line = new TrackPath({ closed: false, width: 10, points });
  const step = 26;
  const [CONCRETE, PALE] = ['#c2c0b8', '#d6d4cc'];
  for (let q = 0; q < line.length - 1; q += step) {
    const [a, b] = [line.pointAt(q), line.pointAt(Math.min(line.length, q + step))];
    const [ga, gb] = [ctx.groundAt(...a), ctx.groundAt(...b)];
    if (ga > deck + 5 && gb > deck + 5) continue; // in the hill
    s.fb.wall(a[0], a[1], deck - 1.9, b[0], b[1], deck - 1.9, 1.9, 9.6, CONCRETE, PALE, 0);
    for (const v of [-4.7, 4.7]) {
      const [c, d] = [line.pointAt(q, v), line.pointAt(Math.min(line.length, q + step), v)];
      s.fb.wall(c[0], c[1], deck, d[0], d[1], deck, 1.1, 0.25, PALE, PALE, 0);
    }
    if (ga < deck - 2) {
      const p = line.sample(q);
      const yaw = Math.atan2(p.tx, p.tz);
      s.fb.box(a[0], ga - 1.5, a[1], yaw, 5, deck - 1.9 - ga + 1.5, 2, CONCRETE);
      s.fb.box(a[0], deck - 3.1, a[1], yaw, 8.6, 1.2, 2.4, CONCRETE);
    }
    // A mast with its arms, over both lines.
    if (Math.round(q / step) % 2 === 0) {
      const c = line.pointAt(q, 5);
      s.fb.box(c[0], deck, c[1], 0, 0.3, 7.5, 0.3, '#8d9296');
      const e = line.pointAt(q, -5);
      s.fb.wall(c[0], c[1], deck + 6.9, e[0], e[1], deck + 6.9, 0.25, 0.2, '#8d9296', '#8d9296', 0);
      s.fb.box(e[0], deck, e[1], 0, 0.3, 7.5, 0.3, '#8d9296');
    }
  }
  // The portal, where the line leaves the hill.
  for (let q = 0; q < line.length - 1; q += 2) {
    const a = line.pointAt(q);
    if (ctx.groundAt(...a) > deck + 6) continue;
    if (!q) break;
    const p = line.sample(q);
    const yaw = Math.atan2(p.tx, p.tz);
    for (const v of [-6.6, 6.6]) s.fb.box(...([line.pointAt(q, v)[0], deck - 6, line.pointAt(q, v)[1]] as V3), yaw, 3.4, 15, 3, CONCRETE);
    s.fb.box(a[0], deck + 7.4, a[1], yaw, 16.6, 3.4, 3, CONCRETE, PALE);
    s.fb.box(a[0] - p.tx * 1.2, deck, a[1] - p.tz * 1.2, yaw, 10, 7.6, 0.3, '#1d1e20');
    break;
  }
  // Green above, white below, a pink line between: the trains of the line to the north.
  const [GREEN, IVORY, PINK, CARS, LONG, SPEED] = ['#1f8a78', '#eef0ec', '#e8478b', 8, 25, 72];
  const section: [number, number][] = [[-1.5, 0.35], [-1.68, 1.5], [-1.68, 1.62], [-1.62, 2.6], [-1.1, 3.55], [1.1, 3.55], [1.62, 2.6], [1.68, 1.62], [1.68, 1.5], [1.5, 0.35]];
  const tone = [IVORY, PINK, GREEN, GREEN, GREEN, GREEN, GREEN, PINK, IVORY];
  const shell = (fb: FlatBuilder, rows: [number, number, number][]) => {
    for (let r = 0; r + 1 < rows.length; r++)
      for (let k = 0; k + 1 < section.length; k++) {
        const at = (i: number, j: number): V3 => {
          const [z, wide, high] = rows[i];
          return [section[j][0] * wide, 0.35 + (section[j][1] - 0.35) * high, z];
        };
        fb.quad(at(r, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k), tone[k]);
      }
  };
  const windows = (fb: FlatBuilder, z0: number, z1: number) => {
    for (let z = z0; z < z1; z += 1.5) for (const x of [-1.68, 1.68]) fb.box(x, 1.95, z, 0, 0.06, 0.55, 0.95, '#22303a');
  };
  const nose = new FlatBuilder();
  shell(nose, [[-12.4, 1, 1], [0, 1, 1], [4, 0.97, 0.9], [8, 0.8, 0.55], [11, 0.55, 0.32], [12.5, 0.2, 0.16]]);
  windows(nose, -11.5, -1);
  nose.quad([-1.05, 3.3, 3.2], [1.05, 3.3, 3.2], [0.95, 2.45, 5.9], [-0.95, 2.45, 5.9], '#1a2228');
  const middle = new FlatBuilder();
  shell(middle, [[-12.4, 1, 1], [12.4, 1, 1]]);
  windows(middle, -11.5, 11.6);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, side: THREE.DoubleSide });
  const [ends, cars] = [new THREE.InstancedMesh(nose.build(), mat, 2), new THREE.InstancedMesh(middle.build(), mat, CARS - 2)];
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const place = (t: number) => {
    // One way, a pause out of sight, then the other way on the other line.
    const run = line.length + CARS * LONG;
    const lap = (run + 500) / SPEED;
    const back = Math.floor(t / lap) % 2 === 1;
    const head = (t % lap) * SPEED;
    for (let k = 0; k < CARS; k++) {
      const along = head - (k + 0.5) * LONG;
      const q = Math.max(0, Math.min(line.length, back ? line.length - along : along));
      const p = line.sample(q);
      const [x, z] = line.pointAt(q, back ? 2.2 : -2.2);
      const hidden = along < 0 || along > line.length;
      const flip = (k === CARS - 1 ? Math.PI : 0) + (back ? Math.PI : 0);
      m4.compose(new THREE.Vector3(x, hidden ? -600 : deck + 0.1, z), quat.setFromAxisAngle(up, Math.atan2(p.tx, p.tz) + flip), one);
      if (k === 0 || k === CARS - 1) ends.setMatrixAt(k ? 1 : 0, m4);
      else cars.setMatrixAt(k - 1, m4);
    }
    ends.instanceMatrix.needsUpdate = cars.instanceMatrix.needsUpdate = true;
  };
  const now = () => 9 + ((performance.now() / 1000) % 7200);
  place(now());
  for (const [m, name] of [[ends, 'BulletTrainNoses'], [cars, 'BulletTrainCars']] as [THREE.InstancedMesh, string][]) {
    m.name = name;
    m.frustumCulled = false;
    group.add(m);
  }
  ends.onBeforeRender = () => place(now());
}

/** Akabeko, the red cow of Fukushima, the size of a lorry: white and black spots, a gold bell, and a head that nods. */
function akabeko(group: THREE.Group, s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length, 0, depth);
  const [um, vm, k] = [length / 2, depth / 2, length / 12];
  s.box(um, vm, g.lo - 0.6, length * 0.92, depth * 0.8, g.hi - g.lo + 1.3, STONE, '#b8b3a6');
  const y = g.hi + 0.7;
  const CRIMSON = '#cf1f24';
  for (const u of [-3, 2.4]) for (const v of [-1.35, 1.35]) {
    s.box(um + u * k, vm + v * k, y, 1.4 * k, 1.3 * k, 2.6 * k, CRIMSON);
    s.box(um + u * k, vm + v * k, y, 1.46 * k, 1.36 * k, 0.5 * k, BLACK);
  }
  // The body lies along u; blob's x axis is turned to match.
  const yaw = -Math.atan2(s.f.dirZ, s.f.dirX);
  blob(s.fb, s.p(um - 0.4 * k, vm, y + 4 * k), [4.9 * k, 2.3 * k, 2.3 * k], yaw, CRIMSON, 14, 8);
  for (const v of [-1, 1]) for (const [u, h, r] of [[-2.2, 4.3, 0.95], [0.6, 4.6, 0.75]]) {
    const out = v * 2.05 * k;
    blob(s.fb, s.p(um + u * k, vm + out, y + h * k), [r * 1.3 * k, r * 1.3 * k, 0.3 * k], yaw, '#f6f2e6', 9, 6);
    blob(s.fb, s.p(um + u * k, vm + out + v * 0.12 * k, y + h * k), [r * 0.75 * k, r * 0.75 * k, 0.3 * k], yaw, BLACK, 9, 6);
  }
  s.box(um - 0.4 * k, vm, y + 6.1 * k, 3.4 * k, 2.2 * k, 0.35 * k, GOLD, '#e8c04e');
  s.beam(um - 5.1 * k, vm, y + 4.6 * k, um - 5.6 * k, vm, y + 2.4 * k, 0.35 * k, BLACK);
  // The head hangs in the neck and nods. Built round its own pivot, facing along u.
  const head = new FlatBuilder();
  blob(head, [1.2 * k, 0.1 * k, 0], [1.9 * k, 1.35 * k, 1.35 * k], 0, CRIMSON, 11, 7);
  blob(head, [2.6 * k, -0.35 * k, 0], [0.75 * k, 0.75 * k, 0.95 * k], 0, '#f6f2e6', 9, 6);
  for (const v of [-1, 1]) {
    blob(head, [1.9 * k, 0.45 * k, v * 1.02 * k], [0.42 * k, 0.42 * k, 0.24 * k], 0, '#ffffff', 8, 5);
    blob(head, [2.02 * k, 0.45 * k, v * 1.12 * k], [0.22 * k, 0.24 * k, 0.24 * k], 0, BLACK, 7, 5);
    head.wall(0.7 * k, v * 0.7 * k, 1.15 * k, 1 * k, v * 1.35 * k, 2.1 * k, 0.35 * k, 0.35 * k, GOLD, GOLD, 0);
    blob(head, [0.4 * k, 0.75 * k, v * 1.5 * k], [0.3 * k, 0.3 * k, 0.65 * k], 0, '#a81519', 6, 4);
  }
  blob(head, [0.2 * k, -1.35 * k, 0], [0.5 * k, 0.5 * k, 0.5 * k], 0, GOLD, 8, 5);
  const m = new THREE.Mesh(head.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, side: THREE.DoubleSide }));
  m.name = 'AkabekoHead';
  m.castShadow = true;
  m.position.set(...s.p(um + 4.3 * k, vm, y + 5 * k));
  m.rotation.order = 'YXZ';
  m.rotation.y = yaw;
  m.onBeforeRender = () => {
    const t = (performance.now() / 1000) % 3600;
    m.rotation.z = Math.sin(t * 2.1) * 0.13;
    m.rotation.x = Math.sin(t * 1.3) * 0.08;
  };
  group.add(m);
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function japanLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  const banners = new Pictures();
  const signs = new Pictures();
  const build = (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    const points = l.points ?? [];
    if (l.style === 'fuji') fuji(group, s);
    else if (l.style === 'castle') castle(s, l.length, depth, ground);
    else if (l.style === 'pagoda') pagoda(s, l.length, depth, ground);
    else if (l.style === 'shrine') shrine(s, l.length, depth, ground);
    else if (l.style === 'great-torii') {
      // Over the road, with a straw rope and the name of the place.
      const y = torii(s, 0, l.length, 0, (u) => ctx.groundAt(...s.at(u, 0)), 13);
      rope(s, 2, l.length - 2, 0, y + 9.6, 0.42);
      s.box(l.length / 2, 0, y + 10.7, 2.3, 1.3, 2.7, BLACK);
      for (const side of [-1, 1]) {
        const at = (du: number, up: number) => s.p(l.length / 2 + side * du, side * 0.67, y + up);
        banners.add([at(-0.95, 10.9), at(0.95, 10.9), at(0.95, 13.2), at(-0.95, 13.2)], 5 / 8, 6 / 8);
      }
    } else if (l.style === 'water-torii') torii(s, 0, l.length, 0, (u) => ctx.groundAt(...s.at(u, 0)), 6.4);
    else if (l.style === 'torii-path') toriiPath(s, points, l.length, ctx);
    else if (l.style === 'red-bridge') redBridge(s, l.length, depth, ctx);
    else if (l.style === 'tea-house') teaHouse(s, l.length, depth, ground, ctx);
    else if (l.style === 'stone-lanterns') stoneLanterns(s.fb, points, l.length, ctx);
    else if (l.style === 'machiya') machiya(s, l.length, depth, ground, signs, crowd, rng);
    else if (l.style === 'yatai') yatai(s, l.length, ctx);
    else if (l.style === 'festival') festival(s, l.length, depth, ctx, crowd, rng);
    else if (l.style === 'koinobori') koinobori(group, s, l.length, ctx);
    else if (l.style === 'nobori') nobori(s, points, l.length, banners, ctx);
    else if (l.style === 'sakura') {
      spreading(group, 'Cherry', points, l.length, ['#f7bfd2', '#fbd3e0', '#f4aec7', '#fce3ea'], ctx);
      petals(group, points, ctx);
    } else if (l.style === 'momiji') spreading(group, 'Maple', points, l.length, ['#c8321f', '#dd5a22', '#b3221f', '#e88a2a'], ctx);
    else if (l.style === 'bamboo') bamboo(group, points, l.length, ctx);
    else if (l.style === 'minka') minka(s, l.length, depth, ground);
    else if (l.style === 'rice-terraces') riceTerraces(s, l.length, depth, ctx);
    else if (l.style === 'shinkansen') shinkansen(group, s, points, l.length, ctx);
    else if (l.style === 'akabeko') akabeko(group, s, l.length, depth, ground);
    else return false;
    return true;
  };
  /** The written banners and shop signs share one picture each, so they go in together at the end. */
  const finish = () => {
    if (!banners.empty) banners.build(group, 'Banners', writing(BANNERS, 128, 512, true));
    if (!signs.empty) signs.build(group, 'ShopSigns', writing(SIGNS.map((t, k): [string, string, string] => [t, k % 2 ? '#f0e4c4' : '#2a1f17', k % 2 ? '#1c1c20' : '#f2d27a']), 100, 260, false));
  };
  return { build, finish };
}
