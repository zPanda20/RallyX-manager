/**
 * The USA track's own pieces (track 17): the canyon walls, sandstone buttes,
 * the row of school buses the lap jumps over, and a state fair with a wooden
 * roller coaster, a circus tent, a carousel and stalls. Render only, and all of
 * it made up for the game: no real ride, brand or sign. The landmarks are called
 * from landmarks.ts, in the same frame: `u` runs along the front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { ShelfTag } from './scenery';
import type { TrackPath } from './trackPath';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const RED = '#c62f34';
const CREAM = '#f7f1e3';
const NAVY = '#24407a';
const GOLD = '#f2b32c';
const TURN = Math.PI * 2;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// --- Shelves: the canyon's rims, and the drop beside the bus jump ------------------------

/** Land beside a stretch of road that has a height of its own. Returns the new height for the land at (x, z). */
export function readShelf(tag: ShelfTag, paths: Record<string, TrackPath>): (x: number, z: number, land: number) => number {
  const road = paths[tag.path];
  const others = Object.entries(paths).filter(([id]) => id !== tag.path).map(([, p]) => p);
  const out = tag.foot + tag.wall + tag.reach + tag.fade;
  const half = road.width / 2;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let s = tag.from; s <= tag.to; s += 2) {
    const [x, z] = road.pointAt(s, 0);
    [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x), Math.min(box[1], z), Math.max(box[2], x), Math.max(box[3], z)];
  }
  const pad = half + out;
  return (x, z, land) => {
    if (x < box[0] - pad || x > box[2] + pad || z < box[1] - pad || z > box[3] + pad) return land;
    const p = road.project(x, z);
    const d = p.dist - half;
    if (d > out) return land;
    const ends = tag.under ? (p.s >= tag.from && p.s <= tag.to ? 1 : 0) : smooth(tag.from, tag.from + 16, p.s) * (1 - smooth(tag.to - 16, tag.to, p.s));
    if (ends === 0) return land;
    const beside = tag.under ? 1 : smooth(tag.foot, tag.foot + tag.wall, d);
    const near = Math.min(...others.map((o) => o.project(x, z).dist - o.width / 2));
    const apart = tag.under ? 1 : smooth(3, 13, near);
    return land + (tag.level - land) * beside * ends * apart * (1 - smooth(out - tag.fade, out, d));
  };
}

// --- Rock ----------------------------------------------------------------------------------

const STRATA = ['#a9512f', '#b9623a', '#9a4529', '#c4744a', '#a64d2e'];

/** Sandstone buttes `height` m tall or so: a skirt of fallen rock, then a sheer banded tower with a flat top. */
function buttes(fb: FlatBuilder, points: P[], height: number, ctx: LandmarkContext) {
  const N = 14;
  const rings: [number, number][] = [[1.9, 0], [1.35, 0.2], [1.02, 0.36], [0.97, 0.55], [0.99, 0.6], [0.92, 0.8], [0.95, 0.84], [0.88, 1]];
  points.forEach(([x, z], i) => {
    const h = height * (0.75 + hash2(i, 3) * 0.5);
    const [rx, rz] = [h * (0.42 + hash2(i, 5) * 0.5), h * (0.36 + hash2(i, 6) * 0.25)];
    const turn = hash2(i, 8) * TURN;
    const y0 = Math.min(ctx.groundAt(x, z), ctx.groundAt(x + rx, z), ctx.groundAt(x - rx, z), ctx.groundAt(x, z + rz), ctx.groundAt(x, z - rz));
    const at = (k: number, r: number): V3 => {
      const a = ((k % N) / N) * TURN;
      const rough = 0.84 + hash2(k % N, i * 9 + 1) * 0.3;
      const [px, pz] = [Math.cos(a) * rx * rings[r][0] * rough, Math.sin(a) * rz * rings[r][0] * rough];
      return [x + px * Math.cos(turn) - pz * Math.sin(turn), y0 - (r ? 0 : h * 0.06) + rings[r][1] * h, z + px * Math.sin(turn) + pz * Math.cos(turn)];
    };
    const top: V3 = [x, y0 + h * 1.01, z];
    for (let k = 0; k < N; k++) {
      for (let r = 0; r + 1 < rings.length; r++) {
        const c = new THREE.Color(r < 2 ? '#b8683f' : STRATA[(r + i) % STRATA.length]).offsetHSL(0, 0, (hash2(k, r + i * 11) - 0.5) * 0.06);
        fb.quad(at(k + 1, r), at(k, r), at(k, r + 1), at(k + 1, r + 1), c);
      }
      fb.tri(at(k + 1, rings.length - 1), at(k, rings.length - 1), top, '#c98457');
    }
  });
}

// --- The buses -----------------------------------------------------------------------------

/** School buses side by side for `length` m under a wooden deck `depth` m wide: noses out in front, tails out behind. `points` holds the deck's height above the ground at each end. */
function schoolBuses(s: Site, length: number, depth: number, heights: P, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(length / 2, depth / 2));
  const n = 14;
  const pitch = length / n;
  const w = pitch - 0.24;
  const OUT = 5.4; // how much of each bus shows beside the deck
  const [yellow, shade, black, glass] = ['#f4b31a', '#e2a212', '#22242a', '#3d4c59'];
  const deck = (u: number) => y + heights[0] + ((heights[1] - heights[0]) * u) / length;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * pitch;
    const body = k % 2 ? yellow : shade;
    // The body, from side to side below the deck, and rub rails.
    s.box(u, depth / 2, y + 0.55, w, depth + 2 * (OUT - 1.7), 2.35, body, '#f8efd8');
    for (const h of [1.05, 1.55]) s.box(u, depth / 2, y + h, w + 0.06, depth + 2 * (OUT - 1.75), 0.09, black);
    // The nose, with its grille and headlights, and the windscreen above it.
    s.box(u, -OUT + 0.85, y + 0.55, w - 0.3, 1.75, 1.15, body, '#e8ab1c');
    s.box(u, -OUT - 0.06, y + 0.75, w * 0.5, 0.1, 0.7, '#c9ccd0');
    s.box(u, -OUT - 0.1, y + 0.45, w, 0.25, 0.28, black);
    for (const e of [-1, 1]) s.box(u + e * w * 0.36, -OUT - 0.06, y + 0.95, 0.3, 0.1, 0.3, '#fff6d8');
    s.box(u, -OUT + 1.68, y + 1.8, w * 0.84, 0.08, 0.68, glass);
    s.box(u, -OUT + 1.66, y + 2.55, w * 0.62, 0.1, 0.26, black);
    for (const e of [-1, 1]) s.box(u + e * w * 0.42, -OUT + 1.64, y + 2.56, 0.24, 0.12, 0.24, RED);
    // The tail: an emergency door and two lights.
    const back = depth + OUT - 1.7;
    s.box(u, back + 0.04, y + 0.75, w * 0.36, 0.08, 1.95, shade);
    s.box(u, back + 0.07, y + 1.75, w * 0.28, 0.08, 0.72, glass);
    for (const e of [-1, 1]) {
      s.box(u + e * w * 0.33, back + 0.05, y + 1.8, w * 0.2, 0.08, 0.62, glass);
      s.box(u + e * w * 0.4, back + 0.05, y + 1.2, 0.26, 0.1, 0.26, RED);
    }
    s.box(u, back + 0.08, y + 0.45, w, 0.25, 0.28, black);
    // Windows down both sides, where they show.
    for (const e of [-1, 1]) for (const v of [-OUT + 2.6, -OUT + 3.9, depth + 0.7, depth + 2.1]) s.box(u + e * (w / 2 + 0.01), v, y + 1.8, 0.05, 1, 0.62, glass);
    for (const e of [-1, 1]) for (const v of [-OUT + 1.1, depth + 1.6]) s.box(u + e * (w / 2 - 0.16), v, y, 0.34, 0.95, 0.95, black);
  }
  // The deck the lap would land on: a timber edge, a red, white and blue skirt, and posts between the buses.
  for (const v of [-0.35, depth + 0.35]) {
    const m = 28;
    for (let k = 0; k < m; k++) {
      const u = (k + 0.5) * (length / m);
      s.box(u, v, deck(u) - 0.5, length / m, 0.3, 0.62, [RED, CREAM, NAVY][k % 3], CREAM);
    }
    for (let k = 0; k <= n; k += 2) s.box(k * pitch, v, y - 0.3, 0.2, 0.3, deck(k * pitch) - y, '#7b5a3c');
  }
  // Solid ends under the ramps.
  for (const u of [-0.1, length + 0.1]) s.box(u, depth / 2, y - 0.5, 0.4, depth + 1, deck(u) - y + 0.1, '#7b5a3c');
}

// --- The fair --------------------------------------------------------------------------------

/** A big striped tent: `length` x `depth` m, on two king poles with flags. */
function circusTent(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const [cu, cv] = [length / 2, depth / 2];
  const N = 28;
  const ridge = length * 0.17;
  const y = g.lo - 0.3;
  const [eave, top] = [g.hi + 4.2, g.hi + depth * 0.42];
  const rim = (k: number, f: number, h: number): V3 => {
    const a = (k / N) * TURN;
    const u = Math.cos(a) * (cu - ridge) * f + Math.sign(Math.round(Math.cos(a) * 1e6)) * ridge;
    return s.p(cu + u, cv + Math.sin(a) * cv * f, h);
  };
  for (let k = 0; k < N; k++) {
    const [a, b] = k % 2 ? [RED, '#b3282d'] : [CREAM, '#ebe3d2'];
    s.fb.quad(rim(k + 1, 0.97, y), rim(k, 0.97, y), rim(k, 0.97, eave), rim(k + 1, 0.97, eave), b);
    // The roof sags between the eave and the poles.
    s.fb.quad(rim(k + 1, 1, eave), rim(k, 1, eave), rim(k, 0.45, eave + (top - eave) * 0.42), rim(k + 1, 0.45, eave + (top - eave) * 0.42), a);
    s.fb.quad(rim(k + 1, 0.45, eave + (top - eave) * 0.42), rim(k, 0.45, eave + (top - eave) * 0.42), rim(k, 0.05, top), rim(k + 1, 0.05, top), a);
    // A scalloped edge in gold.
    s.fb.tri(rim(k, 1.01, eave + 0.1), rim(k + 1, 1.01, eave + 0.1), rim(k + 0.5, 1.01, eave - 0.9), GOLD);
  }
  for (const e of [-1, 1]) {
    s.box(cu + e * ridge, cv, top - 0.4, 0.22, 0.22, 4.6, CREAM);
    s.fb.tri(s.p(cu + e * ridge, cv, top + 4.1), s.p(cu + e * ridge, cv, top + 2.7), s.p(cu + e * ridge + 3, cv, top + 3.4), NAVY);
  }
  // The way in, at the front.
  s.box(cu, 0.2, y, 7, 2.2, 5, NAVY, GOLD);
  s.box(cu, -0.95, y, 4.4, 0.2, 3.9, '#2a1d22');
  s.box(cu, -1, y + 4.2, 7.6, 0.4, 1.4, GOLD, CREAM);
}

/** A wooden roller coaster: a long out-and-back of white timber hills with a red rail and a train at the top. */
function coaster(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const [r, half] = [depth / 2, depth / 2];
  const straight = length - 2 * r;
  const total = 2 * straight + Math.PI * depth;
  /** Position and height of the rail, q metres round it. */
  const at = (q0: number): { u: number; v: number; y: number } => {
    const q = ((q0 % total) + total) % total;
    const hill = (from: number, to: number, h: number) => (q > from && q < to ? h * Math.sin(((q - from) / (to - from)) * Math.PI) ** 2 : 0);
    const f = straight / 4;
    const y = g.hi + 3 + hill(-f, 2 * f, 0) + hill(0, f * 1.7, 17) + hill(f * 1.7, f * 2.9, 11) + hill(f * 2.9, straight + r, 8) + hill(straight + r * 2, straight + r * 3 + f * 1.4, 10) + hill(straight + r * 3 + f * 1.4, straight + r * 3 + f * 2.6, 7);
    if (q < straight) return { u: r + q, v: 0, y };
    if (q < straight + Math.PI * r) {
      const a = (q - straight) / r;
      return { u: r + straight + Math.sin(a) * r, v: half - Math.cos(a) * r, y };
    }
    if (q < 2 * straight + Math.PI * r) return { u: r + straight - (q - straight - Math.PI * r), v: depth, y };
    const a = (q - 2 * straight - Math.PI * r) / r;
    return { u: r - Math.sin(a) * r, v: half + Math.cos(a) * r, y };
  };
  const step = 3;
  const n = Math.round(total / step);
  const wood = ['#f1ece0', '#e0d9c9'];
  for (let k = 0; k < n; k++) {
    const [a, b] = [at((k * total) / n), at(((k + 1) * total) / n)];
    s.beam(a.u, a.v, a.y - 0.5, b.u, b.v, b.y - 0.5, 0.5, wood[0]);
    s.beam(a.u, a.v, a.y, b.u, b.v, b.y, 0.9, RED);
    // A bent at every joint: a post, and cross-bracing to the next.
    s.box(a.u, a.v, g.lo - 0.4, 0.26, 0.26, a.y - g.lo + 0.2, wood[k % 2]);
    const levels = Math.max(1, Math.round((Math.min(a.y, b.y) - g.lo) / 4));
    for (let j = 0; j < levels; j++) {
      const [ya, yb] = [g.lo + ((a.y - g.lo) * j) / levels, g.lo + ((b.y - g.lo) * (j + 1)) / levels];
      s.beam(a.u, a.v, (k + j) % 2 ? ya : g.lo + ((a.y - g.lo) * (j + 1)) / levels, b.u, b.v, (k + j) % 2 ? yb : g.lo + ((b.y - g.lo) * j) / levels, 0.14, wood[1]);
    }
  }
  for (let c = 0; c < 5; c++) {
    const p = at(straight * 0.21 + c * 2.6);
    s.box(p.u, p.v, p.y + 0.3, 2.2, 1.5, 1, c ? NAVY : GOLD, c ? '#3a5da3' : '#ffd05a');
  }
}

/** A carousel `d` m across: a striped roof over a ring of horses. */
function carousel(s: Site, d: number, ground: Ground) {
  const g = ground(0, d, 0, d);
  const r = d / 2;
  const N = 16;
  const at = (k: number, q: number, y: number): V3 => s.p(r + Math.cos((k / N) * TURN) * q, r + Math.sin((k / N) * TURN) * q, y);
  const y = g.hi + 0.7;
  for (let k = 0; k < N; k++) {
    s.fb.quad(at(k + 1, r, g.lo - 0.3), at(k, r, g.lo - 0.3), at(k, r, y), at(k + 1, r, y), RED);
    s.fb.tri(at(k + 1, r, y), at(k, r, y), at(0, 0, y), '#d9c9a6');
    s.fb.tri(at(k + 1, r * 1.08, y + 4), at(k, r * 1.08, y + 4), at(0, 0, y + 7.4), k % 2 ? CREAM : '#2f8f8a');
    s.fb.quad(at(k + 1, r * 1.08, y + 3.2), at(k, r * 1.08, y + 3.2), at(k, r * 1.08, y + 4), at(k + 1, r * 1.08, y + 4), GOLD);
    const [u, v] = [r + Math.cos((k / N) * TURN) * r * 0.8, r + Math.sin((k / N) * TURN) * r * 0.8];
    s.box(u, v, y, 0.12, 0.12, 4, GOLD);
    const up = y + 0.9 + 0.5 * Math.sin(k * 2.1);
    s.box(u, v, up, 1.1, 0.5, 0.6, [CREAM, '#8a5a3a', '#3a3a40'][k % 3]);
    s.box(u + 0.55, v, up + 0.4, 0.3, 0.3, 0.8, [CREAM, '#8a5a3a', '#3a3a40'][k % 3]);
  }
  s.box(r, r, y, 2.4, 2.4, 4.2, CREAM);
}

/** A row of fair stalls with striped awnings, and people in front of them. */
function stalls(s: Site, length: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const n = Math.max(1, Math.round(length / 5.5));
  const paints = [RED, NAVY, '#2f8f8a', GOLD, '#d9632b'];
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * 5.5;
    const y = ctx.groundAt(...s.at(u, 2));
    const c = paints[k % paints.length];
    s.box(u, 2.2, y - 0.5, 4.4, 3, 3.3, CREAM, '#e4dccb');
    s.box(u, 0.68, y + 1.1, 3.8, 0.1, 1.4, '#3a2f2c');
    s.box(u, 0.62, y - 0.3, 4.3, 0.2, 1.3, c);
    for (let j = 0; j < 6; j++) {
      const [a, b] = [u - 2.4 + j * 0.8, u - 2.4 + (j + 1) * 0.8];
      s.fb.quad(s.p(a, -0.9, y + 2.5), s.p(b, -0.9, y + 2.5), s.p(b, 0.8, y + 3.2), s.p(a, 0.8, y + 3.2), j % 2 ? CREAM : c);
    }
    s.box(u, 1.4, y + 2.8, 3.4, 0.2, 1.1, c, CREAM);
    for (let j = 0; j < 5; j++) {
      const [du, dv] = [(rng() - 0.5) * 5, -1.6 - rng() * 3];
      const [x, z] = s.at(u + du, dv);
      crowd.push({ x, y: ctx.groundAt(x, z), z, yaw: s.yaw + rng() * 3 });
    }
  }
}

/** The Stars and Stripes on a small canvas. */
function flagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [494, 260];
  const g = c.getContext('2d')!;
  for (let k = 0; k < 13; k++) {
    g.fillStyle = k % 2 ? '#ffffff' : '#b22234';
    g.fillRect(0, k * 20, 494, 20);
  }
  g.fillStyle = '#3c3b6e';
  g.fillRect(0, 0, 198, 140);
  g.fillStyle = '#ffffff';
  for (let row = 0; row < 9; row++)
    for (let col = 0; col < (row % 2 ? 5 : 6); col++) {
      const [x, y] = [16.5 + col * 33 + (row % 2 ? 16.5 : 0), 14 + row * 14];
      g.beginPath();
      for (let p = 0; p < 10; p++) {
        const [a, r] = [(p / 10) * TURN - Math.PI / 2, p % 2 ? 3 : 7.6];
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Flags `height` m up on their poles, streaming in the wind. */
function usaFlags(group: THREE.Group, s: Site, points: P[], height: number, ctx: LandmarkContext) {
  const [w, h] = [height * 0.52, height * 0.274];
  const cloth = new THREE.PlaneGeometry(w, h, 14, 3);
  const pos = cloth.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const f = pos.getX(i) / w + 0.5;
    const down = 0.5 - pos.getY(i) / h;
    pos.setXYZ(i, f * w * 0.96, -down * h - f * f * h * 0.15, Math.sin(f * 7 - down * 0.8) * height * 0.035 * f);
  }
  cloth.computeVertexNormals();
  const flags = new THREE.InstancedMesh(cloth, new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.9 }), points.length);
  points.forEach(([x, z], i) => {
    const y = ctx.groundAt(x, z);
    s.fb.box(x, y - 0.5, z, 0, height * 0.018, height + 0.8, height * 0.018, '#eef0f1');
    flags.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x + height * 0.01, y + height, z));
  });
  flags.name = 'UsaFlags';
  flags.castShadow = true;
  flags.computeBoundingSphere();
  group.add(flags);
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function usaLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'buttes') buttes(s.fb, l.points ?? [], l.length, ctx);
    else if (l.style === 'school-buses') schoolBuses(s, l.length, depth, l.points?.[0] ?? [4, 4], ctx);
    else if (l.style === 'circus-tent') circusTent(s, l.length, depth, ground);
    else if (l.style === 'coaster') coaster(s, l.length, depth, ground);
    else if (l.style === 'carousel') carousel(s, l.length, ground);
    else if (l.style === 'fair-stalls') stalls(s, l.length, ctx, crowd, rng);
    else if (l.style === 'usa-flags') usaFlags(group, s, l.points ?? [], l.length, ctx);
    else return false;
    return true;
  };
}
