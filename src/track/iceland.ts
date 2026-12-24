/**
 * The Iceland track's own pieces (track 15): the glacier and its ice blocks,
 * the hot lake and the ice lagoon, the river with the ford, steam vents and the
 * geyser, turf houses, a black church, flags, ponies and basalt columns.
 * Render only.
 */
import * as THREE from 'three';
import { createRng, hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { LandmarkContext, Site } from './landmarks';
import type { TrackPath } from './trackPath';
import type { GlacierTag, PoolTag, RiverTag } from './scenery';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Nearest spot on a line: how far away it is and how far along, as point index plus a fraction. */
function alongLine(line: P[], x: number, z: number): { d: number; at: number } {
  let best = { d: Infinity, at: 0 };
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i];
    const [dx, dz] = [line[i + 1][0] - ax, line[i + 1][1] - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best.d) best = { d, at: i + t };
  }
  return best;
}

// --- The glacier -------------------------------------------------------------------------

export interface Glacier {
  /** Metres in from the edge of the ice; negative outside it. */
  depth(x: number, z: number): number;
  /** The ground here, given the land without ice and the distance to the nearest road's edge. */
  terrain(x: number, z: number, land: number, roadDist: number): number;
  /** Colour of the ice; `steep` is how much the surface rises per metre. */
  colour(x: number, z: number, steep: number, n: number): THREE.Color;
}

/** Everything north of the edge is ice. The edge runs from west to east, each point further east than the last. */
export function readGlacier(tag: GlacierTag): Glacier {
  const edge = tag.edge;
  const last = edge.length - 1;
  const zAt = (x: number) => {
    if (x <= edge[0][0]) return edge[0][1];
    if (x >= edge[last][0]) return edge[last][1];
    const i = edge.findIndex((p) => p[0] > x);
    const [a, b] = [edge[i - 1], edge[i]];
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  };
  const depth = (x: number, z: number) => {
    const d = alongLine(edge, x, z).d;
    return z < zAt(x) ? (x < edge[0][0] || x > edge[last][0] ? edge[0][1] - z : d) : -d;
  };
  const swell = (x: number, z: number) => 2.2 * Math.sin(x / 31 + 0.6 * Math.sin(z / 27)) + 1.4 * Math.sin(z / 13 + x / 47);
  return {
    depth,
    terrain: (x, z, land, roadDist) => {
      const d = depth(x, z);
      if (d <= 0) return land;
      const top = Math.max(land, tag.foot) + tag.height * (0.32 * smooth(0, 16, d) + 0.68 * (1 - Math.exp(-d / 230))) + swell(x, z) * smooth(8, 40, d);
      return land + (top - land) * smooth(4, 18, roadDist);
    },
    colour: (x, z, steep, n) => {
      // Snow on top, blue where the ice breaks: at the steep front and along the crevasses.
      const c = new THREE.Color('#eef4f8');
      const d = depth(x, z);
      if (steep > 0.3) c.set('#a9d3e6').lerp(new THREE.Color('#6fb3d3'), Math.min(1, (steep - 0.3) * 1.3));
      else if (d < 150 && Math.sin(d / 5.5 + 1.6 * Math.sin(x / 38)) > 0.86) c.set('#c3dfec');
      else if (d < 34 && n > 0.72) c.set('#c3cbd0'); // grit carried down to the edge
      return c.offsetHSL(0, 0, (n - 0.5) * 0.045);
    },
  };
}

/** A lump of ice: a leaning, pointed block about `s` m tall. */
function iceBlock(fb: FlatBuilder, x: number, y: number, z: number, s: number, seed: number) {
  const n = 5;
  const lean = (hash2(seed, 1) - 0.5) * s * 0.5;
  const ring = (f: number, h: number, o: number) => (k: number): V3 => {
    const a = (((k % n) + hash2(seed, (k % n) + o) * 0.55) / n) * Math.PI * 2;
    const r = s * f * (0.8 + hash2(seed + 7, (k % n) + o) * 0.45);
    return [x + Math.cos(a) * r + lean * h, y + s * h * (0.86 + hash2(seed + 3, (k % n) + o) * 0.28), z + Math.sin(a) * r];
  };
  const [foot, waist, top] = [ring(0.55, -0.15, 0), ring(0.5, 0.42, 9), ring(0.26, 0.9, 18)];
  const tint = (k: number, base: string) => new THREE.Color(base).offsetHSL(0, 0, (hash2(seed + 11, k) - 0.5) * 0.09);
  const peak: V3 = [x + lean * 1.1, y + s * 1.08, z];
  for (let k = 0; k < n; k++) {
    fb.quad(foot(k + 1), foot(k), waist(k), waist(k + 1), tint(k, '#7fbcd8'));
    fb.quad(waist(k + 1), waist(k), top(k), top(k + 1), tint(k + 9, '#b5dbea'));
    fb.tri(top(k + 1), top(k), peak, tint(k + 18, '#f2f8fb'));
  }
}

/** Broken blocks along the front of the ice, wherever no road is near. */
export function buildGlacierFront(group: THREE.Group, tag: GlacierTag, groundAt: (x: number, z: number) => number, roadDist: (x: number, z: number) => number) {
  const fb = new FlatBuilder();
  const rng = createRng(1501);
  for (let i = 0; i + 1 < tag.edge.length; i++) {
    const [a, b] = [tag.edge[i], tag.edge[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let u = 0; u < l; u += 4.6) {
      for (const back of [0, 5]) {
        if (rng() < 0.12 + back * 0.05) continue;
        const [x, z] = [a[0] + ((b[0] - a[0]) * u) / l + (rng() - 0.5) * 4, a[1] + ((b[1] - a[1]) * u) / l - back + (rng() - 0.5) * 4];
        const s = 3 + rng() * 5.5;
        if (roadDist(x, z) < 7 + s) continue;
        iceBlock(fb, x, groundAt(x, z) - 0.8, z, s, i * 97 + Math.round(u * 7) + back);
      }
    }
  }
  addMesh(group, fb, 'GlacierFront', { roughness: 0.55, emissive: '#3f6f86', emissiveIntensity: 0.45 }, true);
}

/** The road carved through the glacier: a jagged wall on the outside, a low ledge on the inside, and ice arches overhead. */
export function buildIceCut(group: THREE.Group, cut: NonNullable<GlacierTag['cut']>, path: TrackPath, groundAt: (x: number, z: number) => number) {
  const fb = new FlatBuilder();
  const half = path.width / 2;
  const out = cut.outside === 'left' ? -1 : 1;
  const STEP = 3.4;
  const n = Math.max(2, Math.round((cut.to - cut.from) / STEP));
  const sAt = (i: number) => cut.from + ((cut.to - cut.from) * i) / n;
  /** A spot `off` metres outside the road's edge (inside it when `side` is -1), `up` metres above the ground there. */
  const spot = (s: number, side: number, off: number, up: number): V3 => {
    const [x, z] = path.pointAt(s, side * out * (half + off));
    return [x, groundAt(x, z) + up, z];
  };
  const tint = (seed: number, k: number, base: string) => new THREE.Color(base).offsetHSL(0, 0, (hash2(seed, k) - 0.5) * 0.08);

  // Cross-sections, from the road outwards: [metres from the edge, height as a share of the wall].
  const wall = { side: 1, seed: 1600, rows: [[0.2, 0], [1.9, 0.03], [2.5, 0.38], [3.3, 0.74], [4.6, 1], [6.6, 0.78], [9, 0.55], [12.5, -0.04]], colours: ['#dbeaf2', '#6db4d6', '#86c4df', '#a9d6e8', '#eef5f9', '#cfe5ef', '#9ccde2'] };
  const ledge = { side: -1, seed: 1700, rows: [[0.1, 0], [1.7, 0.22], [2.1, 0.86], [2.9, 1], [3.8, 0.8], [4.2, 0.2], [5.7, 0]], colours: ['#dbeaf2', '#8ac6e0', '#eef5f9', '#e3eff5', '#9fd0e4', '#dbeaf2'] };
  for (const w of [wall, ledge]) {
    const tall = w === wall;
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      // The wall grows out of the rim at both ends.
      const ends = smooth(0, 6, Math.min(i, n - i));
      const h = tall ? (1.2 + 7.8 * ends) * (0.88 + 0.2 * Math.sin(i * 0.9 + 1.4 * Math.sin(i * 0.37)) + 0.3 * (hash2(i, w.seed) - 0.5)) : 1.05 + 0.4 * hash2(i, w.seed);
      return w.rows.map(([off, up], k) => {
        const jag = tall && k > 1 && k < 7 ? (hash2(i, w.seed + k) - 0.5) * (k < 5 ? 0.9 : 2) : 0;
        return spot(sAt(i), w.side, off + jag, h * up);
      });
    });
    for (let i = 0; i < n; i++)
      for (let k = 0; k + 1 < w.rows.length; k++) {
        fb.tri(rows[i][k], rows[i + 1][k], rows[i][k + 1], tint(w.seed + i, k, w.colours[k]));
        fb.tri(rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1], tint(w.seed + i, k + 9, w.colours[k]));
      }
    for (const end of [rows[0], rows[n]]) for (let k = 1; k + 1 < end.length; k++) fb.tri(end[0], end[k], end[k + 1], tint(w.seed, k + 20, w.colours[0]));
  }

  // Arches: a thick, uneven band of ice from the ledge over to the wall.
  cut.arches.forEach((s, a) => {
    const N = 9;
    const foot = spot(s, -1, 2.9, -0.4);
    const far = spot(s, 1, 4.2, 3);
    const road = groundAt(...path.pointAt(s, 0));
    const [tx, tz] = (() => {
      const [p, q] = [path.pointAt(s - 1, 0), path.pointAt(s + 1, 0)];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    })();
    const ring = (k: number): V3[] => {
      const f = k / N;
      const bow = Math.sin(Math.PI * Math.min(1, f * 1.06)) ** 0.55;
      const thick = 1.5 + 0.8 * hash2(a * 31 + k, 1801);
      const long = (3.2 + 1.6 * Math.abs(f - 0.5) * 2) * (0.85 + 0.3 * hash2(a * 31 + k, 1802));
      const y = foot[1] + (far[1] - foot[1]) * f;
      const under = y + (road + 6.6 - y) * bow;
      const at = (along: number, up: number, inwards: number): V3 => {
        const g = f + inwards;
        return [foot[0] + (far[0] - foot[0]) * g + tx * along, under + up, foot[2] + (far[2] - foot[2]) * g + tz * along];
      };
      // Out from the opening at the sides, up over the top.
      const push = (f - 0.5) * 0.16;
      return [at(-long / 2, 0, 0), at(long / 2, 0, 0), at(long / 2.6, thick, push), at(-long / 2.6, thick, push)];
    };
    const colours = ['#5da9cf', '#9fd0e4', '#f1f7fa', '#9fd0e4'];
    for (let k = 0; k < N; k++) {
      const [p, q] = [ring(k), ring(k + 1)];
      for (let c = 0; c < 4; c++) fb.quad(p[c], p[(c + 1) % 4], q[(c + 1) % 4], q[c], tint(1810 + a * 31 + k, c, colours[c]));
    }
  });
  addMesh(group, fb, 'IceCut', { roughness: 0.45, emissive: '#3f6f86', emissiveIntensity: 0.4 }, true);
}

function addMesh(group: THREE.Group, fb: FlatBuilder, name: string, look: THREE.MeshStandardMaterialParameters, shadow = false) {
  if (fb.empty) return;
  const m = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide, ...look }));
  m.name = name;
  m.castShadow = shadow;
  m.receiveShadow = true;
  group.add(m);
}

// --- Lakes and the river -------------------------------------------------------------------

/** How far a lake's shore is from its middle, in a direction. */
const reach = (p: PoolTag, a: number) => {
  const r = 1 / Math.hypot(Math.cos(a) / p.rx, Math.sin(a) / p.rz);
  return r * (1 + 0.05 * Math.sin(3 * a + p.x) + 0.035 * Math.sin(5 * a + p.z));
};
/** Metres out from the shore; negative on the water. */
export const poolDist = (p: PoolTag, x: number, z: number) => Math.hypot(x - p.x, z - p.z) - reach(p, Math.atan2(z - p.z, x - p.x));

export interface Waters {
  terrain(x: number, z: number, land: number, roadDist: number): number;
  /** Colour of the shore here, if this is one. */
  shore(x: number, z: number): string | null;
  /** Distance to the nearest water (m). */
  dist(x: number, z: number): number;
}

export function readWaters(pools: PoolTag[], rivers: RiverTag[]): Waters {
  const river = (r: RiverTag, x: number, z: number) => {
    const { d, at } = alongLine(r.points, x, z);
    const i = Math.min(r.levels.length - 2, Math.floor(at));
    return { d: d - r.width / 2, level: r.levels[i] + (r.levels[i + 1] - r.levels[i]) * (at - i) };
  };
  return {
    terrain: (x, z, land, roadDist) => {
      let h = land;
      // Beside a road the road's own dip takes over.
      const beside = (bank: number) => smooth(0.5, bank, roadDist);
      for (const p of pools) {
        const d = poolDist(p, x, z);
        if (d < 12) h += (Math.min(h, p.level - 1.4) - h) * (1 - smooth(-1, 12, d)) * beside(p.bank ?? 7);
      }
      for (const r of rivers) {
        const { d, level } = river(r, x, z);
        if (d < 9) h += (Math.min(h, level - 0.9) - h) * (1 - smooth(-1.5, 9, d)) * beside(7);
      }
      return h;
    },
    shore: (x, z) => {
      for (const p of pools) if (p.shore && poolDist(p, x, z) < (p.bergs ? 11 : 5)) return p.shore;
      for (const r of rivers) if (river(r, x, z).d < 3) return '#5a5a58';
      return null;
    },
    dist: (x, z) => Math.min(Infinity, ...pools.map((p) => poolDist(p, x, z)), ...rivers.map((r) => river(r, x, z).d)),
  };
}

export function buildWaters(group: THREE.Group, pools: PoolTag[], rivers: RiverTag[]) {
  const lakes = new FlatBuilder();
  const ice = new FlatBuilder();
  pools.forEach((p, n) => {
    const N = 40;
    const rings = [0, 0.35, 0.7, 0.9, 1.04];
    const at = (k: number, i: number): V3 => {
      const a = ((k % N) / N) * Math.PI * 2;
      const r = rings[i] * (reach(p, a) + 1.5);
      return [p.x + Math.cos(a) * r, p.level + (rings[i] > 0 && i < 4 ? (hash2(k % N, i + n * 9) - 0.5) * 0.09 : 0), p.z + Math.sin(a) * r];
    };
    // Paler towards the shore, where it is shallow.
    const tint = (k: number, i: number) => new THREE.Color(p.colour).offsetHSL(0, 0, [-0.03, -0.015, 0.01, 0.06][i] + (hash2(k, i + 40) - 0.5) * 0.025);
    for (let k = 0; k < N; k++)
      for (let i = 0; i < 4; i++) {
        lakes.tri(at(k, i), at(k + 1, i + 1), at(k, i + 1), tint(k, i));
        if (i) lakes.tri(at(k, i), at(k + 1, i), at(k + 1, i + 1), tint(k, i));
      }
    for (let k = 0; k < (p.bergs ?? 0); k++) {
      const a = k * 2.4 + 0.5;
      const r = reach(p, a) * (0.3 + 0.5 * hash2(k, 71));
      iceBlock(ice, p.x + Math.cos(a) * r, p.level - 0.5, p.z + Math.sin(a) * r, 1.8 + hash2(k, 73) * 3, 500 + k);
    }
  });
  addMesh(group, lakes, 'Lakes', { roughness: 0.18, metalness: 0.05 });
  addMesh(group, ice, 'Icebergs', { roughness: 0.55, emissive: '#3f6f86', emissiveIntensity: 0.45 }, true);

  const flow = new FlatBuilder();
  for (const r of rivers) {
    const rows: V3[][] = [];
    for (let i = 0; i + 1 < r.points.length; i++) {
      const [a, b] = [r.points[i], r.points[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(l / 1.8));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        // Across the flow, turning gradually from one stretch to the next.
        const next = r.points[Math.min(r.points.length - 1, i + 2)];
        const [dx, dz] = [(b[0] - a[0]) / l + ((next[0] - b[0]) / l) * t * 0.5, (b[1] - a[1]) / l + ((next[1] - b[1]) / l) * t * 0.5];
        const dl = Math.hypot(dx, dz) || 1;
        const y = r.levels[i] + (r.levels[i + 1] - r.levels[i]) * t;
        const w = r.width / 2 + 1 + Math.sin(rows.length * 0.42) * 0.6;
        rows.push([-1, -0.6, -0.2, 0.2, 0.6, 1].map((o): V3 => [a[0] + (b[0] - a[0]) * t - (dz / dl) * w * o, y + (Math.abs(o) < 1 ? (hash2(rows.length, o * 10 + 20) - 0.5) * 0.06 : 0), a[1] + (b[1] - a[1]) * t + (dx / dl) * w * o]));
      }
    }
    for (let i = 0; i + 1 < rows.length; i++)
      for (let c = 0; c < 5; c++) {
        // White water here and there, more of it where the river runs downhill.
        const fall = rows[i][c][1] - rows[i + 1][c][1];
        const foam = hash2(i, c + 5) < 0.07 + fall * 1.6;
        flow.quad(rows[i][c], rows[i + 1][c], rows[i + 1][c + 1], rows[i][c + 1], foam ? '#c9e2e9' : new THREE.Color('#7fb4c4').offsetHSL(0, 0, (hash2(i * 3 + c, 88) - 0.5) * 0.08));
      }
  }
  // Clear enough to see the road through at the ford.
  addMesh(group, flow, 'River', { roughness: 0.2, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
}

// --- Steam and the geyser ----------------------------------------------------------------------

const STEAM_VERT = /* glsl */ `
attribute vec4 seed;   // phase, sideways, sideways, period (s)
attribute vec4 look;   // height, spread, size, 1 for the geyser's jet
uniform float time;
varying float vAlpha;
void main() {
  float f = fract(time / seed.w + seed.x);
  float up = f;
  float show = 1.0;
  if (look.w > 0.5) {
    // The geyser: quiet, then a column of water and steam for a few seconds.
    float c = mod(time, 13.0); // goes up every 13 s
    show = smoothstep(0.0, 0.5, c) * (1.0 - smoothstep(3.4, 6.0, c));
    up = (1.0 - (1.0 - f) * (1.0 - f)) * (0.55 + 0.45 * show);
  }
  vec3 p = position + vec3(seed.y, 0.0, seed.z) * look.y * (0.15 + f);
  p.y += up * look.x;
  p.x += look.x * 0.32 * f * f;   // the wind
  vAlpha = mix(0.26, 0.5, look.w) * show * smoothstep(0.0, 0.12, f) * (1.0 - f);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = min(260.0, look.z * (0.35 + f) * projectionMatrix[1][1] * 420.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}
`;
const STEAM_FRAG = /* glsl */ `
varying float vAlpha;
void main() {
  float a = vAlpha * (1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5)));
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.95, 0.97, 0.98, a);
}
`;

/** Steam rising at [x, z, height] spots, and tall bursts from the geysers. One draw call, moved on the graphics card. */
export function buildSteam(group: THREE.Group, vents: V3[], geysers: V3[], groundAt: (x: number, z: number) => number) {
  const [pos, seed, look]: number[][] = [[], [], []];
  const puff = ([x, z, h]: V3, n: number, spread: number, size: number, period: number, jet: number) => {
    const y = groundAt(x, z);
    for (let k = 0; k < n; k++) {
      const i = pos.length / 3;
      pos.push(x, y, z);
      seed.push(k / n + hash2(i, 1) * 0.1, (hash2(i, 2) - 0.5) * 2, (hash2(i, 3) - 0.5) * 2, period * (0.8 + hash2(i, 4) * 0.4));
      look.push(h, spread, size, jet);
    }
  };
  for (const v of vents) puff(v, 20, v[2] * 0.3, v[2] * 0.85, 7, 0);
  for (const g of geysers) {
    puff(g, 110, 2, 3.4, 1.5, 1);
    puff([g[0], g[1], g[2] * 0.35], 18, 3, 4, 6, 0);
  }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  geo.setAttribute('look', new THREE.Float32BufferAttribute(look, 4));
  const time = { value: 0 };
  const steam = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: STEAM_VERT, fragmentShader: STEAM_FRAG, uniforms: { time }, transparent: true, depthWrite: false }));
  steam.name = 'Steam';
  steam.frustumCulled = false;
  steam.renderOrder = 1;
  steam.onBeforeRender = () => {
    time.value = (performance.now() / 1000) % 7800;
  };
  group.add(steam);
}

// --- Buildings, flags, ponies --------------------------------------------------------------------

const TURF = ['#5f8a3a', '#6b9640', '#557d35'];

/** A row of turf houses: white gables with a dark door, and grass over the roofs down to the ground. */
function turfHouses(s: Site, length: number, depth: number, ground: Ground) {
  const n = Math.max(1, Math.round(length / 7));
  const w = length / n;
  for (let k = 0; k < n; k++) {
    const [u0, u1, um] = [k * w, (k + 1) * w, (k + 0.5) * w];
    const g = ground(u0, u1);
    const y = g.hi;
    const top = y + 4.6 + hash2(k, 5) * 0.7;
    const wall = k % 3 === 1 ? '#a8322b' : '#f0efe9';
    const [e0, e1] = [u0 + 0.9, u1 - 0.9];
    // The gable, front and back.
    for (const v of [0, depth]) {
      s.fb.quad(s.p(e0, v, g.lo - 0.5), s.p(e1, v, g.lo - 0.5), s.p(e1, v, y + 2), s.p(e0, v, y + 2), wall);
      s.fb.tri(s.p(e0, v, y + 2), s.p(e1, v, y + 2), s.p(um, v, top), wall);
    }
    s.box(um, -0.06, y - 0.2, 1, 0.14, 2.1, '#3a2a22');
    s.box(um, -0.06, y + 2.5, 0.8, 0.14, 0.8, '#35454f');
    // Grass from the ridge to the ground on each side.
    for (const [o, e] of [[u0 - 0.5, e0], [u1 + 0.5, e1]]) {
      s.fb.quad(s.p(o, -0.4, y + 1), s.p(o, depth + 0.4, y + 1), s.p(um, depth + 0.4, top + 0.45), s.p(um, -0.4, top + 0.45), TURF[k % 3]);
      s.fb.quad(s.p(o, -0.4, g.lo - 0.5), s.p(o, depth + 0.4, g.lo - 0.5), s.p(o, depth + 0.4, y + 1), s.p(o, -0.4, y + 1), TURF[(k + 1) % 3]);
      for (const v of [-0.4, depth + 0.4]) {
        s.fb.quad(s.p(o, v, y + 1), s.p(e, v, y + 1.6), s.p(um, v, top), s.p(um, v, top + 0.45), TURF[(k + 1) % 3]);
        s.fb.quad(s.p(o, v, g.lo - 0.5), s.p(e, v, g.lo - 0.5), s.p(e, v, y + 1.6), s.p(o, v, y + 1), '#6d6a62');
      }
    }
  }
}

/** A small black timber church with white windows and a stubby tower. */
function blackChurch(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(-3, length);
  const y = g.hi;
  const TAR = '#26282b';
  s.box(length / 2, depth / 2, g.lo - 0.5, length + 0.3, depth + 0.3, y - g.lo + 0.8, '#8b8a86');
  s.box(length / 2, depth / 2, y, length, depth, 4, TAR);
  const [e, r] = [y + 4, y + 7.6];
  s.fb.quad(s.p(-0.3, -0.5, e - 0.3), s.p(length + 0.3, -0.5, e - 0.3), s.p(length + 0.3, depth / 2, r), s.p(-0.3, depth / 2, r), '#3a3d42');
  s.fb.quad(s.p(length + 0.3, depth + 0.5, e - 0.3), s.p(-0.3, depth + 0.5, e - 0.3), s.p(-0.3, depth / 2, r), s.p(length + 0.3, depth / 2, r), '#45494e');
  for (const u of [0, length]) s.fb.tri(s.p(u, 0, e), s.p(u, depth, e), s.p(u, depth / 2, r), TAR);
  for (let u = 2.2; u < length - 1; u += 3) for (const v of [-0.04, depth + 0.04]) {
    s.box(u, v, y + 1.3, 1.1, 0.12, 1.7, '#f4f4f0');
    s.box(u, v, y + 1.45, 0.8, 0.18, 1.4, '#46606f');
  }
  s.box(1.2, depth / 2, r - 1.4, 2.2, 2.2, 3, TAR);
  s.hipRoof(-0.2, 2.6, depth / 2 - 1.4, depth / 2 + 1.4, r + 1.6, 2.2, 0, '#3a3d42');
  s.box(1.2, depth / 2, r + 3.7, 0.12, 0.12, 1.5, '#f4f4f0');
  s.box(1.2, depth / 2, r + 4.5, 0.12, 0.8, 0.12, '#f4f4f0');
  s.box(-0.06, depth / 2, y, 0.14, 1.4, 2.4, '#f4f4f0');
}

/** The Icelandic flag on tall poles, about 12 m apart. */
function icelandFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.17, 0.17, 11.3, '#eceeef');
    const sway = 0.3 + hash2(k, 21) * 0.6;
    const [W, H] = [4.1, 2.95];
    // 25 units long and 18 high: 7 of blue, 4 of cross, then 14 more.
    const at = (a: number, h: number, off = 0) => s.p(u + 0.1 + (a / 25) * W, (a / 25) * sway + off, y + 7.6 + (h / 18) * H);
    const patch = (a0: number, a1: number, h0: number, h1: number, off: number, c: string) => s.fb.quad(at(a0, h0, off), at(a1, h0, off), at(a1, h1, off), at(a0, h1, off), c);
    patch(0, 25, 0, 18, 0, '#02529c');
    for (const side of [-1, 1]) {
      patch(7, 11, 0, 18, side * 0.04, '#ffffff');
      patch(0, 25, 7, 11, side * 0.04, '#ffffff');
      patch(8, 10, 0, 18, side * 0.08, '#dc1e35');
      patch(0, 25, 8, 10, side * 0.08, '#dc1e35');
    }
  }
}

/** Icelandic ponies: small and stocky, with thick pale manes. */
function ponies(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    const yaw = hash2(k, 27) * Math.PI * 2;
    const [coat, mane] = [['#7a4a2c', '#e3cfa6'], ['#3a2c26', '#241c1a'], ['#b98a56', '#f0e4c8'], ['#cfc8bc', '#f2eee4']][k % 4];
    const box = (along: number, across: number, h: number, w: number, tall: number, d: number, c: string) =>
      fb.box(x + Math.sin(yaw) * along + Math.cos(yaw) * across, y + h, z + Math.cos(yaw) * along - Math.sin(yaw) * across, yaw, w, tall, d, c);
    box(0, 0, 0.65, 0.6, 0.72, 1.6, coat);
    for (const a of [-0.62, 0.62]) for (const c of [-0.2, 0.2]) box(a, c, -0.2, 0.15, 0.9, 0.15, coat);
    const grazing = hash2(k, 29) > 0.5;
    box(0.98, 0, grazing ? 0.45 : 1.05, 0.28, 0.75, 0.42, coat);
    box(1.28, 0, grazing ? 0.05 : 1.5, 0.24, 0.32, 0.62, coat);
    box(0.85, 0, grazing ? 0.75 : 1.2, 0.34, 0.75, 0.24, mane);
    box(-0.88, 0, 0.3, 0.2, 0.95, 0.18, mane);
  });
}

/** Basalt columns: six-sided pillars packed together, stepping up towards the middle of the group. `size` is the tallest. */
function basaltColumns(fb: FlatBuilder, points: P[], size: number, ctx: LandmarkContext) {
  points.forEach(([cx, cz], g) => {
    const R = 1.05;
    const across = 3;
    for (let q = -across; q <= across; q++)
      for (let r = -across; r <= across; r++) {
        const far = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        if (far > across) continue;
        const [x, z] = [cx + R * 1.732 * (q + r / 2), cz + R * 1.5 * r];
        if (ctx.drivableDist(x, z) < 6) continue;
        const y = ctx.groundAt(x, z) - 0.8;
        const h = 0.8 + size * (1 - far / (across + 1)) * (0.65 + 0.35 * hash2(q + g * 13, r + 5));
        const v = (k: number, up: number): V3 => [x + Math.sin((k * Math.PI) / 3) * R, y + up, z + Math.cos((k * Math.PI) / 3) * R];
        for (let k = 0; k < 6; k++) {
          fb.quad(v(k, 0), v(k + 1, 0), v(k + 1, h), v(k, h), ['#3f4146', '#494b50', '#36383c'][(k + g) % 3]);
          fb.tri(v(k, h), v(k + 1, h), [x, y + h, z], '#63666b');
        }
      }
  });
}

/** A low mound of pale mineral with a dark mouth, where a geyser stands. */
function geyserMound(fb: FlatBuilder, [cx, cz]: P, ctx: LandmarkContext) {
  const y = ctx.groundAt(cx, cz);
  const rings: [number, number, string][] = [[9, -0.4, '#b9a98c'], [6.5, 0.35, '#cfc3ab'], [4, 0.75, '#e2dccb'], [2, 1.3, '#d8b98a'], [1.1, 1.1, '#3f7f8c'], [0, 1, '#2f6f80']];
  const N = 16;
  const at = (k: number, i: number): V3 => {
    const a = ((k % N) / N) * Math.PI * 2;
    const r = rings[i][0] * (i < 3 ? 0.88 + hash2(k % N, i) * 0.24 : 1);
    return [cx + Math.cos(a) * r, y + rings[i][1], cz + Math.sin(a) * r];
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < N; k++) {
      const c = new THREE.Color(rings[i][2]).offsetHSL(0, 0, (hash2(k, i + 30) - 0.5) * 0.05);
      fb.tri(at(k, i), at(k + 1, i + 1), at(k + 1, i), c);
      if (rings[i + 1][0] > 0) fb.tri(at(k, i), at(k, i + 1), at(k + 1, i + 1), c);
    }
}

/** Every Icelandic landmark by style; false if this one isn't from here. */
export function icelandLandmark(l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground, ctx: LandmarkContext): boolean {
  if (l.style === 'turf-houses') turfHouses(s, l.length, depth, ground);
  else if (l.style === 'black-church') blackChurch(s, l.length, depth, ground);
  else if (l.style === 'iceland-flags') icelandFlags(s, l.length, ctx);
  else if (l.style === 'ponies') ponies(s.fb, l.points ?? [], ctx);
  else if (l.style === 'basalt-columns') basaltColumns(s.fb, l.points ?? [], l.length, ctx);
  else if (l.style === 'geyser') for (const p of l.points ?? []) geyserMound(s.fb, p, ctx);
  else return false;
  return true;
}
