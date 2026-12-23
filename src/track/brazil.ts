/**
 * The Brazil track's own pieces (track 18), all lit for a night race: the falls
 * the joker runs behind, the stone bridge below them, a town of painted houses
 * on the hill, white aqueduct arches over the climb, tiled steps beside the
 * descent, and a carnival avenue with its stands, arch, floats and the workshop
 * they are built in. Render only. Called from landmarks.ts, in the same frame:
 * `u` runs along the front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { FallsTag } from './scenery';
import type { NightKit } from './yas';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const GREEN = '#129a4a';
const YELLOW = '#f9cf1d';
const BLUE = '#1c55b8';
const PINK = '#e23a8c';
const ORANGE = '#f2762a';
const TEAL = '#17a8a2';
const PURPLE = '#7b45b4';
const WHITE = '#f3f0e8';
const CONCRETE = '#c4c0b6';
const LAMP = '#fff4d8';
const WARM = '#ffd49a';
const CARNIVAL = [PINK, YELLOW, GREEN, ORANGE, BLUE, TEAL, PURPLE];
const TURN = Math.PI * 2;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// --- The falls -------------------------------------------------------------------------------

export interface Falls {
  /** The land with the plateau raised north of the cliff's edge. */
  terrain(x: number, z: number, land: number, roadDist: number): number;
}

export function readFalls(tag: FallsTag): Falls {
  const { edge, top } = tag;
  const [first, last] = [edge[0], edge[edge.length - 1]];
  const edgeZ = (x: number) => {
    if (x <= first[0]) return first[1];
    for (let i = 1; i < edge.length; i++) if (x <= edge[i][0]) return edge[i - 1][1] + ((edge[i][1] - edge[i - 1][1]) * (x - edge[i - 1][0])) / (edge[i][0] - edge[i - 1][0]);
    return last[1];
  };
  return {
    terrain: (x, z, land, roadDist) => {
      const d = edgeZ(x) - z;
      if (d <= 0) return land;
      // The plateau runs out gently at its two ends and far behind the cliff.
      const ends = smooth(first[0], first[0] + 90, x) * (1 - smooth(last[0] - 90, last[0], x));
      const up = smooth(0, 9, d) * ends * (1 - smooth(170, 420, d)) * smooth(2, 8, roadDist);
      return land + Math.max(0, top - land) * up;
    },
  };
}

const CURTAIN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
// Streaks of falling water: solid at the lip, breaking into threads and spray lower down, so the cars show through.
const CURTAIN_FRAG = /* glsl */ `
varying vec2 vUv;         // metres along the lip, metres down from it
uniform float time;
uniform float drop;
uniform float width;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float down = vUv.y / drop;
  // Water passes each height a fixed time after it left the lip, so the streaks stretch out as it speeds up.
  float fall = sqrt(vUv.y / 4.9) - time;
  float broad = noise(vec2(vUv.x * 0.5, fall * 1.3));
  float fine = noise(vec2(vUv.x * 2.4 + broad, fall * 2.6));
  float streak = 0.45 * broad + 0.55 * fine;
  float foot = smoothstep(0.86, 1.0, down);
  float a = mix(0.95, 0.12 + 0.78 * smoothstep(0.36, 0.7, streak), smoothstep(0.0, 0.3, down));
  a = max(a, foot * 0.8);
  // The two edges fray.
  float edge = min(vUv.x, width - vUv.x);
  a *= smoothstep(0.0, 1.0, edge / (0.4 + 3.2 * down * noise(vec2(3.0, fall * 1.9 + step(width * 0.5, vUv.x) * 17.0))));
  // Lit from the pool: blue-green at the foot, white on the threads.
  vec3 c = mix(vec3(0.10, 0.34, 0.42), vec3(0.78, 0.90, 0.94), smoothstep(0.3, 0.8, streak) * 0.85 + foot * 0.3);
  gl_FragColor = vec4(c * (0.62 + 0.3 * down), a);
  #include <colorspace_fragment>
}
`;

/** The rock roof over the joker with the river running over it, and the curtain of water off its lip. */
export function buildFalls(group: THREE.Group, tag: FallsTag, kit: NightKit) {
  const { x0, x1, z: lipZ, under } = tag.lip;
  const xm = (x0 + x1) / 2;
  const half = (x1 - x0) / 2;
  const top = tag.top;
  const back = lipZ - 33;
  const rock = new FlatBuilder();
  const shades = ['#5d4a40', '#6d574a', '#53423a', '#7a6353', '#64503f'];
  /** How far south the roof reaches: the full way behind the water, drawing back to the cliff on both sides. */
  const lip = (x: number) => back + 9 + (lipZ - back - 9) * (1 - smooth(half + 1, half + 19, Math.abs(x - xm)));
  const [NX, NZ] = [26, 9];
  const at = (i: number, j: number, upper: boolean): V3 => {
    const x = xm - half - 20 + ((half + 20) * 2 * i) / NX;
    const f = j / NZ;
    const z = back + (lip(x) - back) * f;
    const rough = hash2(i * 3 + (upper ? 1 : 0), j + 60);
    const wet = Math.abs(x - xm) < half + 1;
    if (upper) return [x + (hash2(i, j + 5) - 0.5), top - (wet ? 1 : 0) + (wet ? 0 : rough * 1.5 - 0.2), z];
    return [x + (hash2(i, j + 9) - 0.5), under + rough * 1.6 + (j === NZ ? 1.6 : 0) - 5 * (1 - smooth(0, 0.35, f)), z - (j === NZ ? 0.8 : 0)];
  };
  const tone = (i: number, j: number, k: number) => new THREE.Color(shades[Math.floor(hash2(i + k * 31, j) * shades.length)]);
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NZ; j++) {
      rock.quad(at(i, j, false), at(i + 1, j, false), at(i + 1, j + 1, false), at(i, j + 1, false), tone(i, j, 0));
      rock.quad(at(i, j, true), at(i, j + 1, true), at(i + 1, j + 1, true), at(i + 1, j, true), Math.abs(at(i, j, true)[0] - xm) > half + 2 ? new THREE.Color('#33552c').offsetHSL(0, 0, (hash2(i, j) - 0.5) * 0.05) : tone(i, j, 1));
    }
    // The front of the ledge, in three bands of rock.
    const [a, b, c, d] = [at(i, NZ, false), at(i + 1, NZ, false), at(i + 1, NZ, true), at(i, NZ, true)];
    const mix = (p: V3, q: V3, t: number, k: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + (t > 0 && t < 1 ? (hash2(k, t * 9) - 0.6) * 1.2 : 0)];
    for (const [t0, t1] of [[0, 0.35], [0.35, 0.7], [0.7, 1]]) rock.quad(mix(a, d, t0, i), mix(b, c, t0, i + 1), mix(b, c, t1, i + 1), mix(a, d, t1, i), tone(i, t0 * 10, 2));
  }
  const stone = new THREE.Mesh(rock.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }));
  stone.name = 'FallsRock';
  stone.castShadow = true;
  stone.receiveShadow = true;
  group.add(stone);

  // The river over the ledge.
  const flow = new FlatBuilder();
  const cols = 14;
  const rows = 16;
  const wave = (i: number, j: number): V3 => [x0 + ((x1 - x0) * i) / cols, top - 0.45 + (hash2(i, j + 90) - 0.5) * 0.12, back - 4 + ((lipZ + 0.25 - back + 4) * j) / rows];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) flow.quad(wave(i, j), wave(i, j + 1), wave(i + 1, j + 1), wave(i + 1, j), hash2(i, j + 33) < 0.1 + (j / rows) * 0.45 ? '#cfe6ec' : new THREE.Color('#5fa3b5').offsetHSL(0, 0, (hash2(i, j) - 0.5) * 0.08));
  const river = new THREE.Mesh(flow.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.25, side: THREE.DoubleSide }));
  river.name = 'FallsRiver';
  group.add(river);

  // The curtain, thrown out a little by its speed.
  const y0 = top - 0.4;
  const drop = y0 - tag.pool;
  const [pos, uv, index]: number[][] = [[], [], []];
  const [CX, CY] = [28, 12];
  for (let j = 0; j <= CY; j++)
    for (let i = 0; i <= CX; i++) {
      const f = j / CY;
      const x = x0 + ((x1 - x0) * i) / CX;
      pos.push(x, y0 - f * drop, lipZ + 0.2 + 2.4 * Math.sqrt(f) + (hash2(i, 44) - 0.5) * 0.9 * f);
      uv.push(x - x0, f * drop);
      if (i < CX && j < CY) {
        const k = j * (CX + 1) + i;
        index.push(k, k + CX + 1, k + 1, k + 1, k + CX + 1, k + CX + 2);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const time = { value: 0 };
  const water = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: CURTAIN_VERT, fragmentShader: CURTAIN_FRAG, uniforms: { time, drop: { value: drop }, width: { value: x1 - x0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  water.name = 'FallsWater';
  water.renderOrder = 2;
  water.onBeforeRender = () => {
    time.value = (performance.now() / 1000) % 3600;
  };
  group.add(water);

  // Lamps in the pool shine up the water, and warm ones light the road behind it.
  for (let k = 0; k <= 4; k++) {
    const x = x0 + ((x1 - x0) * k) / 4;
    kit.flood.pool(x, lipZ + 9, 13, k % 2 ? '#3fd0c4' : '#5aa8ff', 0.5);
    kit.flood.pool(x, lipZ - 12, 11, WARM, 0.55);
    const y = under - 0.1;
    kit.unlit.quad([x - 1.2, y, lipZ - 3], [x + 1.2, y, lipZ - 3], [x + 1.2, y, lipZ - 2.6], [x - 1.2, y, lipZ - 2.6], LAMP);
    kit.glows.add(x, y - 0.2, lipZ - 2.8, 4, WARM, 0.8);
  }
}

// --- The bridge over the pool --------------------------------------------------------------------

/** Stone walls down both sides of the road at `points` (its centre line), with dark arches over the water. `length` is how far apart they stand. */
function stoneBridge(s: Site, points: P[], width: number, ctx: LandmarkContext, kit: NightKit) {
  const { fb } = s;
  const n = points.length - 1;
  const side = (i: number, o: number, y: number): V3 => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [points[i][0] - ((b[1] - a[1]) / l) * o, y, points[i][1] + ((b[0] - a[0]) / l) * o];
  };
  for (const e of [-1, 1])
    for (let i = 0; i < n; i++) {
      const y = [i, i + 1].map((k) => ctx.groundAt(...points[k]));
      const [a, b] = [side(i, (e * width) / 2, y[0]), side(i + 1, (e * width) / 2, y[1])];
      // The joker leaves and rejoins at the two ends: no wall across it.
      if ([a, b].some((p) => ctx.drivableDist(p[0], p[2]) < 1.6)) continue;
      const stone = new THREE.Color('#bfae90').offsetHSL(0, 0, (hash2(i, e + 70) - 0.5) * 0.06);
      fb.wall(a[0], a[2], a[1], b[0], b[2], b[1], 1.05, 0.7, stone, '#e6dac2', 3.4);
      if (i % 4 === 0) {
        fb.box(a[0], y[0] - 3.4, a[2], 0, 1.3, 5.1, 1.3, '#cdbd9f', '#efe5cf');
        kit.unlit.quad([a[0] - 0.3, y[0] + 2.2, a[2]], [a[0] + 0.3, y[0] + 2.2, a[2]], [a[0] + 0.3, y[0] + 1.75, a[2]], [a[0] - 0.3, y[0] + 1.75, a[2]], LAMP);
        kit.glows.add(a[0], y[0] + 2, a[2], 3.4, WARM, 0.9);
        kit.flood.pool(a[0], a[2], 7, WARM, 0.25);
      } else if (i % 4 < 3 && i + 1 < n) {
        // The arch: a dark opening on the outer face, just above the water.
        const f = (t: number, h: number): V3 => {
          const [p, q] = [side(i, e * (width / 2 + 0.4), 0), side(i + 1, e * (width / 2 + 0.4), 0)];
          return [p[0] + (q[0] - p[0]) * t, y[0] + h, p[2] + (q[2] - p[2]) * t];
        };
        const [h0, h1] = i % 4 === 1 ? [-0.95, -0.35] : [-0.35, -0.95];
        fb.quad(f(0, -3.2), f(1, -3.2), f(1, h1), f(0, h0), '#1c1a19');
      }
    }
}

// --- The town on the hill -------------------------------------------------------------------------

const PLASTER = ['#e9726a', '#f2c14e', '#6fb7c9', '#8fc48a', '#e58bb0', '#a58ccb', '#f3e8d2', '#f08a5d', '#5fa8d3', '#d9d36a'];

/** One to three floors of brightly painted blocks, some windows lit, a water tank on many a roof. */
function paintedHouses(fb: FlatBuilder, points: P[], ctx: LandmarkContext, kit: NightKit) {
  points.forEach(([x, z], k) => {
    const r = (n: number) => hash2(k, n + 200);
    const [w, d] = [5.5 + r(1) * 3.2, 5.5 + r(2) * 2.6];
    // Houses face down the slope.
    const slope: P = [ctx.groundAt(x + 4, z) - ctx.groundAt(x - 4, z), ctx.groundAt(x, z + 4) - ctx.groundAt(x, z - 4)];
    const yaw = Math.atan2(-slope[0], -slope[1]) + (r(3) - 0.5) * 0.35;
    const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (a: number, b: number): P => [x + a * c + b * sn, z - a * sn + b * c];
    const hs = [-1, 1].flatMap((a) => [-1, 1].map((b) => ctx.groundAt(...at((a * w) / 2, (b * d) / 2))));
    const [lo, hi] = [Math.min(...hs), Math.max(...hs)];
    const floors = 1 + Math.floor(r(4) * 2.6);
    fb.box(x, lo - 0.6, z, yaw, w, hi - lo + 0.9, d, '#a89a86');
    let y = hi + 0.2;
    let [ox, oz, fw, fd] = [0, 0, w, d];
    for (let f = 0; f < floors; f++) {
      const colour = PLASTER[Math.floor(hash2(k * 5 + f * (r(5) > 0.6 ? 3 : 0), 211) * PLASTER.length)];
      const [cx, cz] = at(ox, oz);
      fb.box(cx, y, cz, yaw, fw, 2.9, fd, colour, '#b7a893');
      fb.box(cx, y + 2.9, cz, yaw, fw + 0.4, 0.22, fd + 0.4, '#d9cfbd');
      // Windows on the four sides, and a door below.
      for (let q = 0; q < 4; q++) {
        const [along, out] = q % 2 ? [fd, fw / 2] : [fw, fd / 2];
        const sg = q < 2 ? 1 : -1;
        const pt = (a: number, h: number): V3 => {
          const [px, pz] = q % 2 ? at(ox + sg * (out + 0.05), oz + a) : at(ox + a, oz + sg * (out + 0.05));
          return [px, y + h, pz];
        };
        const n = along > 7 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const a = (((i + 0.5) / n) * along - along / 2) * 0.92;
          const door = f === 0 && q === 0 && i === 0;
          const lit = hash2(k * 17 + q * 5 + i, f + 230) < 0.42;
          const [h0, h1, hw] = door ? [0, 2.1, 0.5] : [1, 2.15, 0.52];
          (lit && !door ? kit.unlit : fb).quad(pt(a - hw, h0), pt(a + hw, h0), pt(a + hw, h1), pt(a - hw, h1), door ? CARNIVAL[k % 7] : lit ? (hash2(k, i + q) > 0.3 ? '#e8b061' : '#cfd8b0') : '#2f3a44');
        }
      }
      y += 3.1;
      if (f + 1 < floors) {
        // The next floor is a little smaller, pushed to one side, with a terrace left over.
        const [nw, nd] = [fw * (0.72 + 0.28 * r(f + 6)), fd * (0.75 + 0.25 * r(f + 8))];
        ox += (r(f + 10) > 0.5 ? 1 : -1) * ((fw - nw) / 2);
        oz -= (fd - nd) / 2;
        [fw, fd] = [nw, nd];
      }
    }
    if (r(12) > 0.45) {
      const [tx, tz] = at(ox + fw * 0.22, oz - fd * 0.2);
      fb.box(tx, y, tz, yaw + 0.5, 1.3, 1.25, 1.3, '#2f6fb5', '#4a8bcc');
    }
    if (k % 3 === 0) {
      const [lx, lz] = at(0, d / 2 + 0.7);
      kit.glows.add(lx, hi + 2.9, lz, 3.4, '#ffc277', 0.85);
      kit.flood.pool(lx, lz, 8, WARM, 0.3);
    }
  });
}

/** Steps down a hillside with a different tile on every riser; `width` m wide, following the ground from one point to the next. */
function paintedSteps(fb: FlatBuilder, points: P[], width: number, ctx: LandmarkContext, kit: NightKit) {
  const tiles = ['#c8262c', '#d8342f', YELLOW, GREEN, '#c8262c', BLUE, '#f1f1ee'];
  let n = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < l; d += 1, n++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
      const y = ctx.groundAt(x, z);
      const across = 5;
      for (let c = 0; c < across; c++) {
        const o = ((c + 0.5) / across - 0.5) * width;
        fb.box(x + Math.cos(yaw) * o, y - 1.2, z - Math.sin(yaw) * o, yaw, width / across, 1.65, 1.06, tiles[Math.floor(hash2(n, c + 300) * tiles.length)], hash2(n, c + 310) > 0.4 ? '#b7332c' : tiles[Math.floor(hash2(n, c + 320) * tiles.length)]);
      }
      for (const e of [-1, 1]) {
        const o = e * (width / 2 + 0.3);
        fb.box(x + Math.cos(yaw) * o, y - 1.2, z - Math.sin(yaw) * o, yaw, 0.5, 2.3, 1.06, '#b7332c', YELLOW);
      }
      if (n % 14 === 7) {
        const o = width / 2 + 0.3;
        const [lx, lz] = [x + Math.cos(yaw) * o, z - Math.sin(yaw) * o];
        fb.box(lx, y, lz, 0, 0.16, 5, 0.16, '#33363b');
        kit.glows.add(lx, y + 5.1, lz, 4, '#ffd9a0', 1);
        kit.flood.pool(x, z, 9, WARM, 0.45);
      }
    }
  }
}

/** A white aqueduct in two rows of arches, `span` m wide where the road goes through the middle. */
function whiteArches(s: Site, length: number, ground: Ground, kit: NightKit) {
  const T = 3.2;
  const span = 24;
  const mid = length / 2;
  const road = ground(mid - 6, mid + 6, 0, T).hi;
  const lo = ground(0, length, 0, T).lo;
  const [springs, crown] = [road + 5.2, road + 10.6];
  const deck = road + 12.6;
  const top = deck + 7.4;
  const wall = (u0: number, u1: number, y0: number, y1: number) => u1 > u0 && s.box((u0 + u1) / 2, T / 2, y0, u1 - u0, T, y1 - y0, WHITE, '#ffffff');
  /** The wall above an arch: its soffit follows half an ellipse. */
  const arch = (u0: number, u1: number, y0: number, rise: number, yt: number, n: number) => {
    const at = (k: number): P => {
      const a = Math.PI * (1 - k / n);
      return [(u0 + u1) / 2 + (Math.cos(a) * (u1 - u0)) / 2, y0 + Math.sin(a) * rise];
    };
    for (let k = 0; k < n; k++) {
      const [[a, ya], [b, yb]] = [at(k), at(k + 1)];
      for (const v of [0, T]) s.fb.quad(s.p(a, v, ya), s.p(b, v, yb), s.p(b, v, yt), s.p(a, v, yt), WHITE);
      s.fb.quad(s.p(a, 0, ya), s.p(b, 0, yb), s.p(b, T, yb), s.p(a, T, ya), '#d9d3c5');
    }
  };
  // Below: the road's wide arch, narrow ones either side of it.
  arch(mid - span / 2, mid + span / 2, springs, crown - springs, deck, 14);
  const pier = 2.2;
  for (const e of [-1, 1]) {
    const x = (o: number) => mid + e * o;
    const put = (a: number, b: number, y0: number, y1: number) => wall(Math.min(x(a), x(b)), Math.max(x(a), x(b)), y0, y1);
    let o = span / 2;
    put(o, o + pier, lo - 1, deck);
    o += pier;
    while (o + 6 + pier <= length / 2 + 0.1) {
      arch(Math.min(x(o), x(o + 6)), Math.max(x(o), x(o + 6)), road + 6.4, 3, deck, 8);
      put(o + 6, o + 6 + pier, lo - 1, deck);
      o += 6 + pier;
    }
  }
  // Above: a row of small arches, and the channel the water used to run in.
  const n = Math.round(length / 5);
  const w = length / n;
  for (let k = 0; k < n; k++) {
    wall(k * w, k * w + 0.8, deck, top);
    wall((k + 1) * w - 0.8, (k + 1) * w, deck, top);
    arch(k * w + 0.8, (k + 1) * w - 0.8, deck + 3.6, 1.8, top, 6);
  }
  s.box(mid, T / 2, deck - 0.3, length + 0.6, T + 0.6, 0.5, '#e4ddcc');
  s.box(mid, T / 2, top, length + 0.6, T + 0.6, 0.7, '#ffffff');
  for (let k = 0; k <= 6; k++) {
    const u = (length * k) / 6;
    for (const v of [-3.5, T + 3.5]) kit.flood.pool(...s.at(u, v), 8, '#ffe2b0', 0.5);
  }
}

// --- The carnival avenue --------------------------------------------------------------------------

/** A concrete carnival stand: boxes at the front, steep steps full of people behind, a fin and a lamp at every bay. */
function sambaStand(s: Site, length: number, tiers: number, ground: Ground, crowd: CrowdSpot[], rng: () => number, kit: NightKit) {
  const [pitch, rise, box] = [0.9, 0.58, 2.6];
  const depth = box + tiers * pitch;
  const g = ground(0, length, 0, depth);
  const y0 = g.hi + 1.1;
  const front = y0 + 2.7;
  const bays = Math.max(1, Math.round(length / 9));
  const bay = length / bays;
  // The boxes: a low terrace behind a painted wall, hung with a strip of light.
  s.box(length / 2, box / 2, g.lo - 0.5, length, box, y0 - g.lo + 0.5, CONCRETE, '#d6d1c5');
  s.box(length / 2, box + 0.1, y0, length, 0.2, front - y0, '#8d867a');
  for (let k = 0; k < bays; k++) {
    const u = (k + 0.5) * bay;
    s.box(u, -0.1, y0 - 1.1, bay - 0.3, 0.16, 2, CARNIVAL[k % 7]);
    s.box(u, -0.2, y0 - 0.5, bay * 0.45, 0.16, 0.8, k % 2 ? WHITE : YELLOW);
    kit.unlit.quad(s.p(k * bay + 0.4, box - 0.25, front - 0.3), s.p((k + 1) * bay - 0.4, box - 0.25, front - 0.3), s.p((k + 1) * bay - 0.4, box - 0.25, front - 0.05), s.p(k * bay + 0.4, box - 0.25, front - 0.05), '#ffe6b4');
    kit.flood.pool(...s.at(u, -4), 10, '#fff1d6', 0.4);
    kit.flood.pool(...s.at(u, depth * 0.55), 9, CARNIVAL[(k + 2) % 7], 0.35);
  }
  for (let u = 0.7; u < length; u += 0.85) {
    if (rng() < 0.4) continue;
    const [x, z] = s.at(u, 0.9 + rng() * 0.9);
    crowd.push({ x, y: y0, z, yaw: s.yaw });
  }
  for (let t = 0; t < tiers; t++) {
    const [v, y] = [box + t * pitch, front + t * rise];
    s.box(length / 2, v + pitch / 2, y - 0.75, length, pitch, 0.75, '#a49e92', t % 2 ? '#cbc6ba' : '#c2bcaf');
    for (let u = 0.5; u < length - 0.3; u += 0.62) {
      if (u % bay < 1 || rng() < 0.2) continue;
      const [x, z] = s.at(u, v + 0.5);
      crowd.push({ x, y, z, yaw: s.yaw });
    }
  }
  const top = front + tiers * rise;
  s.box(length / 2, depth + 0.25, g.lo - 0.5, length, 0.5, top - g.lo + 1.7, WHITE);
  for (const u of [0.2, length - 0.2]) for (let t = 0; t < tiers; t += 2) s.box(u, box + (t + 1) * pitch, g.lo - 0.5, 0.4, pitch * 2, front + t * rise - g.lo + 1.4, WHITE);
  for (let k = 0; k <= bays; k++) {
    const u = Math.min(length - 0.25, Math.max(0.25, k * bay));
    // A leaning fin with a lamp on its tip, over the back rows.
    s.beam(u, depth + 1.6, g.lo - 0.5, u, depth + 0.6, top + 5.5, 0.55, WHITE);
    s.beam(u, depth + 0.6, top + 5.4, u, depth - 5, top + 6.6, 0.35, WHITE);
    const [x, z] = s.at(u, depth - 5);
    kit.unlit.quad(s.p(u - 0.5, depth - 5.3, top + 6.3), s.p(u + 0.5, depth - 5.3, top + 6.3), s.p(u + 0.5, depth - 4.5, top + 6.3), s.p(u - 0.5, depth - 4.5, top + 6.3), LAMP);
    kit.glows.add(x, top + 6.2, z, 6, '#fff1d0', 1);
  }
}

/** The tall white arch at the end of the avenue: two humps on splayed legs, astride the road. */
function avenueArch(s: Site, length: number, ground: Ground, kit: NightKit) {
  const y = ground(0, length, 0, 1).lo - 0.6;
  const H = 25;
  const k = length / 2;
  const outline: P[] = [[-1, 0], [-0.985, 0.2], [-0.94, 0.42], [-0.86, 0.64], [-0.74, 0.83], [-0.58, 0.96], [-0.42, 1], [-0.27, 0.94], [-0.13, 0.81], [0, 0.72]];
  const curve = [...outline, ...outline.slice(0, -1).reverse().map(([a, b]): P => [-a, b])].map(([a, b]): P => [k + a * k, y + b * H]);
  const n = curve.length - 1;
  /** Corner of the arch's section at point i: thick at the feet, slim at the top. */
  const ring = (i: number): V3[] => {
    const [a, b] = [curve[Math.max(0, i - 1)], curve[Math.min(n, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = 1.5 - 0.7 * ((curve[i][1] - y) / H);
    const [nu, ny] = [(-(b[1] - a[1]) / l) * t, ((b[0] - a[0]) / l) * t];
    const w = t * 1.3;
    return [[1, -w], [1, w], [-1, w], [-1, -w]].map(([o, v]) => s.p(curve[i][0] + nu * o, 0.5 + v, curve[i][1] + ny * o));
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring(i), ring(i + 1)];
    for (let c = 0; c < 4; c++) s.fb.quad(a[c], a[(c + 1) % 4], b[(c + 1) % 4], b[c], c % 2 ? '#fbf9f3' : '#e6e2d8');
    const [x, z] = s.at(curve[i][0], 0.5);
    kit.glows.add(x, curve[i][1] - 1, z, 3.4, i % 3 === 0 ? YELLOW : i % 3 === 1 ? '#54e08a' : '#6fb0ff', 0.9);
  }
  for (const u of [-2, k, length + 2]) for (const v of [-6, 6]) kit.flood.pool(...s.at(u, v), 11, '#fff2dc', 0.6);
}

/** A ball of flat faces. */
function ball(fb: FlatBuilder, [x, y, z]: V3, r: V3, colour: (i: number, j: number) => string, N = 10, M = 6) {
  const at = (i: number, j: number): V3 => {
    const [a, b] = [(i / N) * TURN, (j / M) * Math.PI];
    return [x + Math.sin(b) * Math.cos(a) * r[0], y + Math.cos(b) * r[1], z + Math.sin(b) * Math.sin(a) * r[2]];
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) fb.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), colour(i, j));
}

/** One carnival float, 13 m long, heading `yaw`: a skirted base in tiers under a toucan, a jaguar, a sun or a feathered crown. */
function carnivalFloat(fb: FlatBuilder, x: number, y: number, z: number, yaw: number, kind: number, kit: NightKit) {
  const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
  // `a` along the float, `o` across it.
  const at = (a: number, o: number, h: number): V3 => [x + sn * a + c * o, y + h, z + c * a - sn * o];
  const box = (a: number, o: number, h: number, la: number, lo: number, tall: number, col: string, top?: string) => {
    const [px, py, pz] = at(a, o, h);
    fb.box(px, py, pz, yaw, lo, tall, la, col, top);
  };
  const [main, trim, accent] = [[GREEN, YELLOW, BLUE], [PURPLE, ORANGE, PINK], [ORANGE, PINK, YELLOW], [TEAL, PINK, WHITE]][kind % 4];
  box(0, 0, -0.3, 13, 5, 1.6, main, trim);
  for (let k = 0; k < 9; k++) for (const o of [-2.55, 2.55]) box(-5.9 + k * 1.47, o, 0.1, 0.9, 0.14, 0.9, k % 2 ? trim : accent);
  box(-0.8, 0, 1.3, 9.5, 4, 1, trim, accent);
  box(-1.6, 0, 2.3, 6.5, 3.2, 0.9, accent, main);
  /** A fan of feathers standing across the float. */
  const fan = (a: number, h: number, r: number, n: number, cols: string[]) => {
    for (let k = 0; k < n; k++) {
      const q = ((k + 0.5) / n) * Math.PI;
      const tip = (w: number, len: number): V3 => at(a - len * 0.12, Math.cos(q + w) * len, h + Math.sin(q + w) * len);
      const half = (0.42 * Math.PI) / n;
      fb.quad(tip(0, 0.3), tip(half, r * 0.72), tip(0, r), tip(-half, r * 0.72), cols[k % cols.length]);
    }
  };
  if (kind % 4 === 0) {
    // A toucan.
    fan(-4.2, 2.6, 5, 11, [GREEN, BLUE, YELLOW]);
    ball(fb, at(-0.8, 0, 5), [1.7, 2.2, 1.7], (_, j) => (j < 2 ? '#22242a' : '#191b20'));
    ball(fb, at(0.4, 0, 7.4), [1.35, 1.35, 1.35], (_, j) => (j > 3 ? WHITE : '#22242a'));
    for (let k = 0; k < 4; k++) box(1.9 + k * 0.85, 0, 6.8 + 0.12 * k - 0.1 * k * k, 0.9, 1.1 - k * 0.18, 1.25 - k * 0.2, k === 3 ? '#22242a' : [YELLOW, ORANGE, ORANGE][k]);
    for (const o of [-1.25, 1.25]) box(0.9, o, 7.5, 0.5, 0.2, 0.5, '#5ad1ff');
  } else if (kind % 4 === 1) {
    // A jaguar, crouched.
    fan(-4.6, 2.4, 4.4, 9, [PINK, ORANGE, PURPLE]);
    box(-0.8, 0, 3.6, 5.6, 2.2, 1.9, '#e8a33a', '#f0b14a');
    for (let k = 0; k < 14; k++) box(-3.2 + (k % 7) * 0.8, k < 7 ? -1.12 : 1.12, 3.9 + (k % 3) * 0.45, 0.4, 0.1, 0.35, '#3a2618');
    for (const a of [-3, 1.4]) for (const o of [-0.8, 0.8]) box(a, o, 2.9, 0.8, 0.7, 1, '#d8922c');
    box(2.8, 0, 4.4, 1.9, 1.9, 1.8, '#f0b14a');
    box(3.9, 0, 4.4, 0.7, 1.2, 0.8, WHITE);
    for (const o of [-0.65, 0.65]) {
      box(2.5, o, 6.2, 0.5, 0.5, 0.5, '#d8922c');
      box(3.76, o * 0.75, 5.4, 0.12, 0.35, 0.3, '#46e06a');
    }
  } else if (kind % 4 === 2) {
    // The sun, with rays.
    const n = 16;
    for (let k = 0; k < n; k++) {
      const q = (k / n) * TURN;
      const ray = (w: number, r: number): V3 => at(-0.5, Math.cos(q + w) * r, 6.6 + Math.sin(q + w) * r);
      fb.tri(ray(-0.17, 2.1), ray(0.17, 2.1), ray(0, k % 2 ? 3.4 : 4.1), k % 2 ? YELLOW : ORANGE);
    }
    ball(fb, at(-0.5, 0, 6.6), [2.3, 2.3, 2.3], (i, j) => ((i + j) % 2 ? '#ffd83a' : '#ffc72a'));
  } else {
    // A crown of feathers, three deep.
    fan(-3.4, 2.8, 6, 13, [TEAL, PINK, WHITE]);
    fan(-2, 2.8, 4.6, 11, [PINK, YELLOW, TEAL]);
    fan(-0.6, 2.8, 3.2, 9, [YELLOW, WHITE, PINK]);
    ball(fb, at(1.2, 0, 4), [0.9, 1.1, 0.9], () => YELLOW);
  }
  // Bulbs round the skirt.
  for (let k = 0; k < 10; k++) for (const o of [-2.6, 2.6]) kit.glows.add(...at(-6 + k * 1.33, o, 1.35), 1.3, k % 2 ? '#fff0c0' : trim, 0.9);
  kit.flood.pool(x, z, 9, '#fff0d8', 0.5);
}

/** The shed the floats are built in. The lap runs through it from end to end, along `u`, with floats either side. */
function floatWorkshop(s: Site, length: number, depth: number, ctx: LandmarkContext, kit: NightKit) {
  const bays = Math.max(2, Math.round(length / 8));
  const bay = length / bays;
  const mid = depth / 2;
  const road = Array.from({ length: bays + 1 }, (_, k) => ctx.groundAt(...s.at(k * bay, mid)));
  const eaves = (k: number) => road[k] + 9;
  const ridge = (k: number) => road[k] + 13;
  for (let k = 0; k <= bays; k++) {
    const u = k * bay;
    for (const v of [0.4, depth - 0.4]) {
      const y = ctx.groundAt(...s.at(u, v));
      s.box(u, v, y - 0.6, 0.6, 0.6, eaves(k) - y + 0.6, ORANGE);
    }
    s.beam(u, 0, eaves(k), u, mid, ridge(k), 0.5, '#d9dcdf');
    s.beam(u, depth, eaves(k), u, mid, ridge(k), 0.5, '#d9dcdf');
    s.beam(u, 0, eaves(k), u, depth, eaves(k), 0.35, '#d9dcdf');
  }
  for (let k = 0; k < bays; k++) {
    const [a, b] = [k * bay, (k + 1) * bay];
    const strips = 5;
    for (const e of [0, 1])
      for (let q = 0; q < strips; q++) {
        const v = (t: number) => (e ? depth + 0.8 - (mid + 0.8) * t : -0.8 + (mid + 0.8) * t);
        const y = (i: number, t: number) => eaves(i) + 0.3 + (ridge(i) - eaves(i)) * t;
        const [t0, t1] = [q / strips, (q + 1) / strips];
        s.fb.quad(s.p(a, v(t0), y(k, t0)), s.p(b, v(t0), y(k + 1, t0)), s.p(b, v(t1), y(k + 1, t1)), s.p(a, v(t1), y(k, t1)), (k + q) % 2 ? '#8e80b4' : '#a396c4');
      }
    const m = (a + b) / 2;
    for (const v of [mid - 5, mid + 5]) {
      const y = (eaves(k) + eaves(k + 1)) / 2 - 0.3;
      kit.unlit.quad(s.p(m - 2.2, v - 0.25, y), s.p(m + 2.2, v - 0.25, y), s.p(m + 2.2, v + 0.25, y), s.p(m - 2.2, v + 0.25, y), LAMP);
      kit.glows.add(...s.p(m, v, y - 0.1), 4, '#fff6e0', 0.7);
    }
    for (const v of [5, mid, depth - 5]) kit.flood.pool(...s.at(m, v), 10, '#fff4e0', 0.45);
  }
  // Painted gables at both ends, high above the road.
  for (const k of [0, bays]) {
    const u = k ? length + 0.1 : -0.1;
    const n = 12;
    const h = (t: number) => eaves(k) + (ridge(k) - eaves(k)) * (1 - Math.abs(2 * t - 1));
    for (let i = 0; i < n; i++) s.fb.quad(s.p(u, (depth * i) / n, eaves(k) - 1), s.p(u, (depth * (i + 1)) / n, eaves(k) - 1), s.p(u, (depth * (i + 1)) / n, h((i + 1) / n)), s.p(u, (depth * i) / n, h(i / n)), CARNIVAL[i % 7]);
  }
  // Floats being finished on both sides.
  const spots = [0.2, 0.5, 0.8];
  spots.forEach((f, i) => {
    for (const [e, v] of [[0, 4.2], [1, depth - 4.2]]) {
      const [x, z] = s.at(length * f, v);
      carnivalFloat(s.fb, x, ctx.groundAt(x, z), z, s.yaw, i * 2 + e + 1, kit);
    }
  });
}

/** Jungle: tall trees with two or three layers of crown, and broad-leaved plants round their feet. `height` is about how tall they are. */
function jungle(group: THREE.Group, points: P[], height: number, ctx: LandmarkContext) {
  const tree = new FlatBuilder();
  for (let k = 0; k < 5; k++) {
    const at = (i: number, r: number, y: number): V3 => [Math.cos((i / 5) * TURN) * r, y, Math.sin((i / 5) * TURN) * r];
    tree.quad(at(k + 1, 0.055, -0.05), at(k, 0.055, -0.05), at(k, 0.03, 0.7), at(k + 1, 0.03, 0.7), k % 2 ? '#7a6248' : '#8a7154');
  }
  const crown = (x: number, y: number, z: number, r: number, h: number, c: string) => ball(tree, [x, y, z], [r, h, r], (i, j) => new THREE.Color(c).offsetHSL(0, 0, (hash2(i, j + 7) - 0.5) * 0.08 - j * 0.012).getStyle(), 7, 4);
  crown(0, 0.88, 0, 0.3, 0.13, '#4c9a3c');
  crown(0.2, 0.7, 0.08, 0.22, 0.1, '#3a8433');
  crown(-0.17, 0.6, -0.12, 0.2, 0.09, '#327a34');
  const plant = new FlatBuilder();
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TURN;
    const up = k % 2 ? 1.5 : 2.3;
    const at = (r: number, y: number, w: number): V3 => [Math.cos(a) * r - Math.sin(a) * w, y, Math.sin(a) * r + Math.cos(a) * w];
    const c = ['#4fa23c', '#3c8a34', '#62b046'][k % 3];
    plant.quad(at(0, 0, 0.08), at(0, 0, -0.08), at(0.9, up, -0.42), at(0.9, up, 0.42), c);
    plant.quad(at(0.9, up, 0.42), at(0.9, up, -0.42), at(2, up * 0.75, -0.06), at(2, up * 0.75, 0.06), c);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const put = (fb: FlatBuilder, name: string, spots: { x: number; z: number; s: number; h: number }[]) => {
    const inst = new THREE.InstancedMesh(fb.build(), mat, spots.length);
    spots.forEach(({ x, z, s, h }, i) => {
      q.setFromAxisAngle(up, hash2(i, 401) * TURN);
      m4.compose(new THREE.Vector3(x, ctx.groundAt(x, z) - 0.2, z), q, new THREE.Vector3(s, h, s));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, new THREE.Color().setHSL(0.25 + hash2(i, 403) * 0.12, 0.25, 0.72 + hash2(i, 405) * 0.2));
    });
    inst.name = name;
    inst.castShadow = true;
    group.add(inst);
  };
  put(tree, 'JungleTrees', points.map(([x, z], i) => ({ x, z, s: height * (0.75 + hash2(i, 407) * 0.5), h: height * (0.7 + hash2(i, 409) * 0.6) })));
  const plants = points.flatMap(([x, z], i) => [0, 1].map((k) => ({ x: x + (hash2(i, 411 + k) - 0.5) * 9, z: z + (hash2(i, 415 + k) - 0.5) * 9, s: 0.7 + hash2(i, 419 + k) * 0.6, h: 0.7 + hash2(i, 421 + k) * 0.6 })));
  put(plant, 'JunglePlants', plants.filter((p) => ctx.drivableDist(p.x, p.z) > 5.5));
}

/** Bulbs on a string between two poles, over the road. */
function lightString(s: Site, length: number, ctx: LandmarkContext, kit: NightKit) {
  const g = [0, length].map((u) => ctx.groundAt(...s.at(u, 0)));
  const y = Math.max(...g) + 9.5;
  [0, length].forEach((u, i) => s.box(u, 0, g[i] - 0.6, 0.22, 0.22, y - g[i] + 0.6, '#3a3d42'));
  const n = Math.round(length / 1.3);
  const at = (t: number): V3 => s.p(t * length, 0, y - 8 * t * (1 - t));
  for (let k = 0; k < n; k++) {
    const [a, b] = [at(k / n), at((k + 1) / n)];
    s.fb.quad(a, b, [b[0], b[1] + 0.05, b[2]], [a[0], a[1] + 0.05, a[2]], '#2a2c30');
    if (k) kit.glows.add(a[0], a[1] - 0.15, a[2], 2, ['#fff0c8', YELLOW, '#58e08c', '#ff7ab4', '#7ab8ff'][k % 5], 1);
  }
  kit.flood.pool(...s.at(length / 2, 0), 10, '#ffe9c0', 0.3);
}

/** The flag of Brazil on tall poles, about 12 m apart. */
function brazilFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.17, 0.17, 11.3, '#eceeef');
    const sway = 0.3 + hash2(k, 21) * 0.6;
    const [W, H] = [4.3, 3];
    const at = (a: number, h: number, off = 0) => s.p(u + 0.1 + a * W, a * sway + off, y + 7.6 + h * H);
    s.fb.quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), '#009c3b');
    for (const e of [-1, 1]) {
      s.fb.quad(at(0.09, 0.5, e * 0.04), at(0.5, 0.12, e * 0.04), at(0.91, 0.5, e * 0.04), at(0.5, 0.88, e * 0.04), '#ffdf00');
      const disc = (q: number, r = 1): V3 => at(0.5 + Math.cos(q) * 0.175 * r, 0.5 + Math.sin(q) * 0.25 * r, e * 0.08);
      for (let i = 0; i < 12; i++) s.fb.tri(at(0.5, 0.5, e * 0.08), disc((i / 12) * TURN), disc(((i + 1) / 12) * TURN), '#002776');
      s.fb.quad(at(0.335, 0.56, e * 0.12), at(0.655, 0.42, e * 0.12), at(0.67, 0.48, e * 0.12), at(0.34, 0.62, e * 0.12), '#ffffff');
    }
  }
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function brazilLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  const kit = ctx.night;
  return (l: { style: string; length: number; tiers?: number; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'samba-stand') sambaStand(s, l.length, l.tiers ?? 14, ground, crowd, rng, kit);
    else if (l.style === 'avenue-arch') avenueArch(s, l.length, ground, kit);
    else if (l.style === 'float-workshop') floatWorkshop(s, l.length, depth, ctx, kit);
    else if (l.style === 'carnival-floats') (l.points ?? []).forEach(([x, z], k) => carnivalFloat(s.fb, x, ctx.groundAt(x, z), z, s.yaw + (hash2(k, 81) - 0.5) * 0.5, k, kit));
    else if (l.style === 'painted-houses') paintedHouses(s.fb, l.points ?? [], ctx, kit);
    else if (l.style === 'painted-steps') paintedSteps(s.fb, l.points ?? [], l.length, ctx, kit);
    else if (l.style === 'white-arches') whiteArches(s, l.length, ground, kit);
    else if (l.style === 'stone-bridge') stoneBridge(s, l.points ?? [], l.length, ctx, kit);
    else if (l.style === 'jungle') jungle(group, l.points ?? [], l.length, ctx);
    else if (l.style === 'light-string') lightString(s, l.length, ctx, kit);
    else if (l.style === 'brazil-flags') brazilFlags(s, l.length, ctx);
    else return false;
    return true;
  };
}
