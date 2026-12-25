/**
 * The Thirsty Roo, the roadhouse on the Australia track: a two-storey outback
 * pub with a crowded balcony all the way round, an old ute on its roof, a fuel
 * stop and a giant fibreglass kangaroo in boxing gloves, like the "big things"
 * beside Australian highways. The name and signs are invented. Render only.
 *
 * Its front (v = 0) looks at the lap, its back at the joker. The fuel stop is on
 * the side cars come from (u < 0).
 */
import * as THREE from 'three';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const CREAM = '#f6e8cc';
const TEAL = '#1f8f8c';
const TEAL_DARK = '#17605f';
const RED = '#d63a22';
const GOLD = '#f7b733';
const TIN = '#c1583a';
const TIN_DARK = '#a4482c';
const TIMBER = '#5b3a28';
const GLASS = '#33454f';
const PARTY = [RED, GOLD, '#ffffff', TEAL, '#e56fa0'];
/** How far the balcony stands out (m). */
const DECK = 3;
const FLOOR = 4;
const UPPER = 3.5;

/** Round, faceted shapes in the building's frame, always facing outwards. */
class Shapes {
  constructor(private s: Site) {}
  private face(points: V3[], inside: V3, colour: string) {
    const w = points.map(([u, v, y]) => this.s.p(u, v, y));
    const c = this.s.p(...inside);
    for (let i = 1; i + 1 < w.length; i++) {
      const [a, b, d] = [new THREE.Vector3(...w[0]), new THREE.Vector3(...w[i]), new THREE.Vector3(...w[i + 1])];
      const out = b.clone().sub(a).cross(d.clone().sub(a)).dot(a.clone().sub(new THREE.Vector3(...c))) > 0;
      if (out) this.s.fb.tri(w[0], w[i], w[i + 1], colour);
      else this.s.fb.tri(w[0], w[i + 1], w[i], colour);
    }
  }
  /** An egg shape: centre and half sizes along u, v and y. */
  egg([cu, cv, cy]: V3, [ru, rv, ry]: V3, colour: string) {
    const N = 9;
    const M = 6;
    const at = (k: number, i: number): V3 => {
      const [a, b] = [(k / N) * Math.PI * 2, (i / M - 0.5) * Math.PI];
      return [cu + Math.cos(a) * Math.cos(b) * ru, cv + Math.sin(a) * Math.cos(b) * rv, cy + Math.sin(b) * ry];
    };
    for (let k = 0; k < N; k++) for (let i = 0; i < M; i++) this.face([at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)], [cu, cv, cy], colour);
  }
  /** A round limb from a to b, r0 thick at a and r1 at b. */
  limb(a: V3, b: V3, r0: number, r1: number, colour: string, N = 7) {
    const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const along = B.clone().sub(A).normalize();
    const side = new THREE.Vector3(...(Math.abs(along.z) > 0.9 ? [1, 0, 0] : [0, 0, 1])).cross(along).normalize();
    const up = along.clone().cross(side);
    const ring = (c: THREE.Vector3, r: number, k: number): V3 => {
      const t = (k / N) * Math.PI * 2;
      return c.clone().addScaledVector(side, Math.cos(t) * r).addScaledVector(up, Math.sin(t) * r).toArray() as V3;
    };
    const mid = A.clone().add(B).multiplyScalar(0.5).toArray() as V3;
    for (let k = 0; k < N; k++) this.face([ring(A, r0, k), ring(A, r0, k + 1), ring(B, r1, k + 1), ring(B, r1, k)], mid, colour);
    this.face(Array.from({ length: N }, (_, k) => ring(A, r0, k)), mid, colour);
    this.face(Array.from({ length: N }, (_, k) => ring(B, r1, k)), mid, colour);
  }
}

/** A painted board: `lines` of [text, size, colour], with a border and light bulbs round the edge. */
function board(w: number, h: number, back: string, lines: [string, number, string][], bulbs = false): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = CREAM;
  g.lineWidth = 8;
  g.strokeRect(10, 10, w - 20, h - 20);
  if (bulbs) {
    g.fillStyle = '#ffe9a0';
    const dot = (x: number, y: number) => {
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.fill();
    };
    const [nx, ny] = [Math.round(w / 34), Math.round(h / 34)];
    for (let k = 0; k <= nx; k++) for (const y of [10, h - 10]) dot(10 + ((w - 20) * k) / nx, y);
    for (let k = 1; k < ny; k++) for (const x of [10, w - 10]) dot(x, 10 + ((h - 20) * k) / ny);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = lines.reduce((a, l) => a + l[1], 0);
  let y = (h - total * 1.08) / 2;
  for (const [text, size, colour] of lines) {
    g.font = `bold ${size}px Arial, sans-serif`;
    g.fillStyle = colour;
    g.fillText(text, w / 2, y + size * 0.56, w - 60);
    y += size * 1.08;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Hang a board: its left and right ends as read, its foot and its height. */
function hang(group: THREE.Group, s: Site, map: THREE.Texture, left: P, right: P, y: number, h: number, name: string) {
  const [a, b, c, d] = [s.p(...left, y), s.p(...right, y), s.p(...right, y + h), s.p(...left, y + h)];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.8, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35 }));
  m.name = name;
  group.add(m);
}

export function roadhouse(group: THREE.Group, s: Site, length: number, depth: number, ground: Ground, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const g = ground(-DECK, length + DECK, -DECK, depth + DECK);
  const y = g.hi + 0.2;
  const [um, vm] = [length / 2, depth / 2];
  const deck = y + FLOOR;
  const eave = deck + UPPER;
  const shapes = new Shapes(s);
  const FACE = { front: s.yaw, back: s.yaw + Math.PI, left: s.yaw + Math.PI / 2, right: s.yaw - Math.PI / 2 };
  const person = (u: number, v: number, h: number, yaw: number) => {
    const [x, z] = s.at(u, v);
    crowd.push({ x, y: h, z, yaw });
  };

  // --- The pub: teal boards below, cream above, on a stone foot
  s.box(um, vm, g.lo - 0.6, length + DECK * 2, depth + DECK * 2, y - g.lo + 0.6, '#9c6a4c', '#c08a62');
  s.box(um, vm, y, length, depth, FLOOR, TEAL);
  s.box(um, vm, y, length + 0.1, depth + 0.1, 0.9, TEAL_DARK);
  s.box(um, vm, deck, length, depth, UPPER, CREAM);
  for (const [v, out] of [[0, -1], [depth, 1]]) {
    for (let u = 2.2; u < length - 1; u += 3.6) {
      s.box(u, v + out * 0.05, y + 1.2, 2.3, 0.16, 1.7, CREAM);
      s.box(u, v + out * 0.1, y + 1.35, 2, 0.16, 1.4, GLASS);
      s.box(u, v + out * 0.05, deck + 0.1, 1.5, 0.16, 2.4, RED);
      s.box(u, v + out * 0.1, deck + 0.3, 1.15, 0.16, 2, GLASS);
    }
    s.box(um + 0.2, v + out * 0.12, y, 1.9, 0.2, 2.6, TIMBER);
    s.box(um + 0.2, v + out * 0.18, y + 1.2, 1.5, 0.2, 0.9, GOLD);
  }

  // --- The balcony all round, full of people
  s.box(um, vm, deck - 0.3, length + DECK * 2, depth + DECK * 2, 0.3, '#8a5a3c', '#b98358');
  const [u0, u1, v0, v1] = [-DECK + 0.2, length + DECK - 0.2, -DECK + 0.2, depth + DECK - 0.2];
  const nu = Math.round((u1 - u0) / 3.4);
  const nv = Math.round((v1 - v0) / 3.4);
  const posts: P[] = [
    ...Array.from({ length: nu + 1 }, (_, k): P[] => [v0, v1].map((v): P => [u0 + ((u1 - u0) * k) / nu, v])).flat(),
    ...Array.from({ length: nv - 1 }, (_, k): P[] => [u0, u1].map((u): P => [u, v0 + ((v1 - v0) * (k + 1)) / nv])).flat(),
  ];
  for (const [u, v] of posts) s.box(u, v, y - 0.1, 0.22, 0.22, eave - y - 0.4, CREAM);
  for (const h of [0.45, 1]) {
    for (const v of [v0, v1]) s.box(um, v, deck + h, u1 - u0, 0.1, 0.1, h === 1 ? RED : CREAM);
    for (const u of [u0, u1]) s.box(u, vm, deck + h, 0.1, v1 - v0, 0.1, h === 1 ? RED : CREAM);
  }
  for (let u = u0 + 0.5; u < u1 - 0.4; u += 0.72) {
    if (rng() < 0.72) person(u, v0 + 0.5, deck, FACE.front);
    if (rng() < 0.72) person(u, v1 - 0.5, deck, FACE.back);
  }
  for (let v = v0 + 1.2; v < v1 - 1; v += 0.72) {
    if (rng() < 0.7) person(u0 + 0.5, v, deck, FACE.left);
    if (rng() < 0.7) person(u1 - 0.5, v, deck, FACE.right);
  }

  // --- The tin roof, in two pitches, striped like corrugated iron
  const rim = (o: number, h: number): V3[] => [[-o, -o, h], [length + o, -o, h], [length + o, depth + o, h], [-o, depth + o, h]];
  const [low, high] = [rim(DECK + 0.5, eave - 0.5), rim(-0.4, eave + 0.8)];
  for (let k = 0; k < 4; k++) {
    const [a, b, c, d] = [low[k], low[(k + 1) % 4], high[(k + 1) % 4], high[k]];
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1);
    const mix = (p: V3, q: V3, t: number) => s.p(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const tin = i % 2 ? TIN : TIN_DARK;
      s.fb.quad(mix(d, c, t0), mix(d, c, t1), mix(a, b, t1), mix(a, b, t0), tin);
      s.fb.quad(mix(a, b, t0), mix(a, b, t1), mix(d, c, t1), mix(d, c, t0), tin);
    }
  }
  s.box(um, vm, eave + 0.3, length - 0.8, depth - 0.8, 0.6, TIN, TIN);
  const top = eave + 0.9;

  // --- The name, along the front and the back of the roof
  const name = board(1536, 288, RED, [['THE THIRSTY ROO', 160, '#fff4d6'], ['HOT PIES  ·  COLD DRINKS  ·  FAST CARS', 62, '#ffd45c']], true);
  const [w, h] = [length * 0.68, length * 0.128];
  const bm = um - 3; // the ute has the other end of the roof
  for (const [v, l, r] of [[1.2, bm + w / 2, bm - w / 2], [depth - 1.2, bm - w / 2, bm + w / 2]]) {
    const out = v < vm ? -0.16 : 0.16;
    s.box(bm, v, top + 0.5, w + 0.3, 0.24, h + 0.3, TIMBER);
    for (const k of [-0.4, 0, 0.4]) s.box(bm + k * w, v, top - 0.3, 0.2, 0.2, 1, TIMBER);
    // Read from outside: the front is seen looking along +v, so its left is at the high u end.
    hang(group, s, name, [l, v + out], [r, v + out], top + 0.65, h, 'RoadhouseName');
  }

  // --- An old ute parked on the roof, nose up beside the boards
  {
    const [cu, cv, cy] = [length - 3.2, vm - 1.5, top + 0.9];
    const at = (a: number, lift: number): [number, number] => [cu + a * 0.94 - lift * 0.34, cy + 0.9 + a * 0.34 + lift * 0.94];
    const slab = (a0: number, a1: number, l0: number, l1: number, half: number, colour: string) => {
      const q = (a: number, l: number, v: number): V3 => {
        const [uu, yy] = at(a, l);
        return s.p(uu, cv + v, yy);
      };
      const [p000, p100, p110, p010] = [q(a0, l0, -half), q(a1, l0, -half), q(a1, l1, -half), q(a0, l1, -half)];
      const [p001, p101, p111, p011] = [q(a0, l0, half), q(a1, l0, half), q(a1, l1, half), q(a0, l1, half)];
      for (const [a, b, c, d] of [[p000, p010, p110, p100], [p001, p101, p111, p011], [p010, p011, p111, p110], [p000, p100, p101, p001], [p100, p110, p111, p101], [p000, p001, p011, p010]]) {
        s.fb.quad(a, b, c, d, colour);
        s.fb.quad(d, c, b, a, colour);
      }
    };
    slab(-2.4, 2.4, 0.5, 1.2, 0.95, GOLD);
    slab(-0.3, 1, 1.2, 2, 0.85, GLASS);
    slab(-0.4, 1.05, 2, 2.1, 0.9, GOLD);
    slab(-2.4, -0.5, 1.2, 1.4, 0.95, '#c98d1e');
    for (const a of [-1.5, 1.5]) for (const v of [-0.9, 0.9]) {
      const [uu, yy] = at(a, 0.42);
      shapes.limb([uu, cv + v - 0.14, yy], [uu, cv + v + 0.14, yy], 0.45, 0.45, '#1d1d1e', 9);
    }
    for (const [u, up] of [[-1.3, 1], [1.5, 2.1]]) s.box(cu + u, cv, top - 0.3, 0.3, 1.5, up + 0.3, TIMBER);
  }

  // --- The fuel stop: a striped canopy, two pumps and a sign
  {
    const [a0, a1, b0, b1] = [-13.5, -6, 0.5, 7.5];
    const f = ground(a0, a1, b0, b1);
    const roof = f.hi + 4.3;
    s.box((a0 + a1) / 2, (b0 + b1) / 2, f.lo - 0.4, a1 - a0, b1 - b0, f.hi - f.lo + 0.5, '#b9a58c', '#cdbca2');
    for (const [u, v] of [[a0 + 0.7, b0 + 0.7], [a1 - 0.7, b0 + 0.7], [a0 + 0.7, b1 - 0.7], [a1 - 0.7, b1 - 0.7]]) s.box(u, v, f.lo, 0.28, 0.28, roof - f.lo, CREAM);
    const stripes = 8;
    for (let k = 0; k < stripes; k++) s.box(a0 + ((k + 0.5) * (a1 - a0)) / stripes, (b0 + b1) / 2, roof, (a1 - a0) / stripes, b1 - b0 + 0.8, 0.55, k % 2 ? CREAM : RED);
    for (const u of [a0 + 2.5, a1 - 2.5]) {
      s.box(u, (b0 + b1) / 2, f.hi, 1, 0.7, 2, TEAL, CREAM);
      s.box(u, (b0 + b1) / 2, f.hi + 1.2, 0.7, 0.8, 0.5, CREAM);
      shapes.egg([u, (b0 + b1) / 2, f.hi + 2.35], [0.42, 0.42, 0.42], GOLD);
    }
    const fuel = board(768, 160, TEAL_DARK, [['LAST FUEL FOR 412 KM', 74, '#ffe08a']]);
    hang(group, s, fuel, [a1, b0 - 0.5], [a0, b0 - 0.5], roof + 0.6, 1.55, 'RoadhouseFuel');
    hang(group, s, fuel, [a0, b0 - 0.42], [a1, b0 - 0.42], roof + 0.6, 1.55, 'RoadhouseFuel');
  }

  // --- The Big Roo, 11 m tall in sunglasses and boxing gloves, squaring up to the lap
  {
    const [cu, cv] = [length + 9.5, 4];
    const f = ground(cu - 3, cu + 3, cv - 3, cv + 3);
    const base = f.hi + 1.1;
    const at = (u: number, v: number, up: number): V3 => [cu + u, cv + v, base + up];
    s.box(cu, cv + 0.6, f.lo - 0.4, 6.4, 7, base - f.lo + 0.4, TEAL, GOLD);
    const [fur, belly, dark] = ['#c4703a', '#f0cf9c', '#8a4a26'];
    for (const u of [-1.35, 1.35]) {
      shapes.egg(at(u, 0.5, 1.9), [0.85, 1.35, 1.7], fur); // haunch
      shapes.limb(at(u, 1.1, 0.35), at(u, -1.9, 0.3), 0.42, 0.3, dark); // foot
      shapes.limb(at(u * 0.85, 0.1, 6.3), at(u * 1.5, -1.5, 5.5), 0.42, 0.34, fur); // arm
      shapes.limb(at(u * 1.5, -1.5, 5.5), at(u * 1.05, -2.4, 6.5), 0.34, 0.3, fur);
      shapes.limb(at(u * 1.12, -2.25, 6.3), at(u * 1.05, -2.45, 6.65), 0.46, 0.46, '#ffffff'); // cuff
      shapes.egg(at(u, -2.75, 7.15), [0.8, 0.85, 0.85], RED);
      shapes.limb(at(u * 0.36, 0.1, 9.1), at(u * 0.62, 0.35, 10.7), 0.3, 0.1, fur); // ear
    }
    shapes.egg(at(0, 0.5, 3.4), [1.85, 1.7, 2.6], fur);
    shapes.egg(at(0, -0.15, 3.4), [1.4, 1.45, 2.2], belly);
    shapes.limb(at(0, 0.3, 4.8), at(0, 0, 7.6), 1.4, 0.75, fur);
    shapes.egg(at(0, -0.3, 8.5), [0.9, 1.15, 0.95], fur);
    shapes.egg(at(0, -1.35, 8.2), [0.52, 0.85, 0.5], belly);
    shapes.egg(at(0, -2.1, 8.35), [0.24, 0.2, 0.18], '#2a1a14');
    s.box(cu, cv - 1.32, base + 8.62, 1.9, 0.3, 0.16, '#17181b');
    for (const u of [-0.46, 0.46]) s.box(cu + u, cv - 1.4, base + 8.3, 0.78, 0.3, 0.5, '#17181b');
    shapes.limb(at(0, 1.4, 1.9), at(0, 3.4, 0.5), 0.75, 0.42, fur); // tail
    shapes.limb(at(0, 3.4, 0.5), at(0.6, 5.2, 0.35), 0.42, 0.14, fur);
  }

  // --- Tables under bright umbrellas, on the joker's side and the lap's
  [[2, depth + 6.4], [8, depth + 7], [14, depth + 6.4], [20, depth + 7], [5, -4.9], [19, -4.9]].forEach(([u, v], i) => {
    const h = ctx.groundAt(...s.at(u, v));
    s.box(u, v, h - 0.2, 1.9, 1, 0.95, TIMBER);
    for (const o of [-1, 1]) s.box(u, v + o, h - 0.2, 1.9, 0.35, 0.65, TIMBER);
    s.box(u, v, h, 0.09, 0.09, 2.9, '#ffffff');
    const rimAt = (k: number): V3 => [u + Math.cos((k / 8) * Math.PI * 2) * 1.7, v + Math.sin((k / 8) * Math.PI * 2) * 1.7, h + 2.35];
    for (let k = 0; k < 8; k++) {
      const [a, b, tip] = [s.p(...rimAt(k)), s.p(...rimAt(k + 1)), s.p(u, v, h + 3.05)];
      const colour = k % 2 ? '#ffffff' : PARTY[i % 2 ? 1 : 0];
      s.fb.tri(a, b, tip, colour);
      s.fb.tri(b, a, tip, colour);
    }
    const yaw = v < 0 ? FACE.front : FACE.back;
    for (let k = 0; k < 5; k++) if (rng() < 0.8) person(u - 2 + k * 0.95, v + (v < 0 ? -1.5 : 1.7), ctx.groundAt(...s.at(u - 2 + k * 0.95, v + (v < 0 ? -1.5 : 1.7))), yaw);
  });

  // --- Bunting from the roof out to the fuel stop and to the Big Roo
  const string = (a: V3, b: V3) => {
    const n = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.8);
    const q = (t: number, drop = 0): V3 => s.p(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * 0.9 - drop);
    for (let k = 0; k < n; k++) {
      const [c, d, e] = [q(k / n), q((k + 0.8) / n), q((k + 0.4) / n, 0.65)];
      s.fb.tri(c, d, e, PARTY[k % PARTY.length]);
      s.fb.tri(d, c, e, PARTY[k % PARTY.length]);
    }
  };
  const canopy = ground(-13.5, -6, 0.5, 7.5).hi + 4.9;
  string([-DECK - 0.4, -DECK, eave - 0.4], [-6, 0.5, canopy]);
  string([-DECK - 0.4, depth + DECK, eave - 0.4], [-6, 7.5, canopy]);
  for (const v of [-DECK, depth + DECK]) string([length + DECK + 0.4, v, eave - 0.4], [length + 9.5, 4.4, y + 7]);
}
