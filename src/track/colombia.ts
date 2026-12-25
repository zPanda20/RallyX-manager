/**
 * The Colombia track's own pieces (track 24): a street of painted houses with
 * decorated skirtings (zócalos) and its white church, coffee rows and the
 * farmhouse that grows them, wax palms, a race control under a giant sombrero
 * vueltiao, flower displays, greenhouses, flags, and the highway to Bogotá with
 * its chiva buses, Willys jeeps, lorries and taxis. Render only. Called from
 * landmarks.ts, in the same frame: `u` runs along the front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { TrackPath } from './trackPath';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const YELLOW = '#fcd116';
const BLUE = '#1b479c';
const RED = '#ce1126';
const WHITE = '#f4f0e6';
const TILE = ['#b8583a', '#a94e33', '#c4673f'];
const WOOD = '#6b452c';
const TURN = Math.PI * 2;
const FONT = '"Titillium Web", "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

// --- Shared bits ---------------------------------------------------------------------

function texture(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Quads that share one picture. Corners as you read it: bottom left, bottom right, top right, top left. */
class Pictures {
  private pos: number[] = [];
  private uv: number[] = [];
  add([a, b, c, d]: [V3, V3, V3, V3], u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  build(group: THREE.Group, name: string, map: THREE.Texture) {
    if (!this.pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide }));
    m.name = name;
    m.receiveShadow = true;
    group.add(m);
  }
}

/** A round lump of a few flat faces. */
function lump(fb: FlatBuilder, [x, y, z]: V3, r: number, h: number, colour: string, N = 6, M = 3) {
  const at = (i: number, j: number): V3 => {
    const b = (j / M) * Math.PI;
    const a = (i / N) * TURN + j * 0.4;
    return [x + Math.cos(a) * Math.sin(b) * r, y - Math.cos(b) * h, z + Math.sin(a) * Math.sin(b) * r];
  };
  for (let j = 0; j < M; j++)
    for (let i = 0; i < N; i++) {
      const c = new THREE.Color(colour).offsetHSL(0, 0, (hash2(i, j + 7) - 0.5) * 0.09 + (j - 1) * 0.02);
      if (j > 0) fb.tri(at(i, j), at(i, j + 1), at(i + 1, j), c);
      if (j < M - 1) fb.tri(at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), c);
    }
}

/** Copies of one shape, each with its own place, turn and size. */
function plantOut(group: THREE.Group, name: string, fb: FlatBuilder, spots: { x: number; y: number; z: number; w: number; h: number; tint?: string }[], shadow = true) {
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
    inst.setColorAt(i, new THREE.Color(p.tint ?? '#ffffff').offsetHSL(0, 0, -hash2(i, 503) * 0.16));
  });
  inst.name = name;
  inst.castShadow = shadow;
  inst.receiveShadow = true;
  group.add(inst);
}

/** A tiled roof with its ridge along the front, overhanging all round, with raised lines of tiles. */
function gableRoof(s: Site, u0: number, u1: number, v0: number, v1: number, y: number, h: number, k: number, gable: string) {
  const vm = (v0 + v1) / 2;
  const tile = TILE[k % TILE.length];
  const [a, b] = [s.p(u0, vm, y + h), s.p(u1, vm, y + h)];
  const [c00, c10, c11, c01] = [s.p(u0, v0, y), s.p(u1, v0, y), s.p(u1, v1, y), s.p(u0, v1, y)];
  s.fb.quad(c00, c10, b, a, tile);
  s.fb.quad(c11, c01, a, b, tile);
  s.fb.tri(c00, a, c01, gable);
  s.fb.tri(c10, c11, b, gable);
  const dark = new THREE.Color(tile).multiplyScalar(0.8);
  for (let u = u0 + 0.35; u < u1; u += 0.9) for (const v of [v0, v1]) s.fb.wall(...flat(s.p(u, v, y)), ...flat(s.p(u, vm, y + h)), 0.09, 0.24, dark, dark, 0.02);
  s.fb.wall(...flat(a), ...flat(b), 0.18, 0.4, dark, dark, 0.05);
}
/** [x, y, z] as wall() wants it: x, z, y. */
const flat = ([x, y, z]: V3): [number, number, number] => [x, z, y];

// --- The painted street --------------------------------------------------------------------

/** Wall, skirting, and woodwork colours that sit well together. */
const PAINT: [string, string, string][] = [
  ['#f4b92f', '#1f7a8c', '#c8322b'], ['#1fa3a0', '#f2c230', '#f4f0e6'], ['#e8563f', '#23407a', '#f2c230'], ['#f3ead6', '#2f8f4e', '#c8322b'],
  ['#3f7fd0', '#f08a2c', '#f4f0e6'], ['#e35d93', '#4b2e83', '#f2c230'], ['#7cc04b', '#b8312f', '#fbe9a8'], ['#f28a2e', '#17607d', '#f4f0e6'],
  ['#8a5bbd', '#f2c230', '#f4f0e6'], ['#f3ead6', '#c8322b', '#1f5fae'],
];
const MOTIFS = 8;

/** Eight zócalo panels side by side: what is moulded and painted along the foot of the houses. */
const zocalos = () =>
  texture(2048, 256, (g, w, h) => {
    const cell = w / MOTIFS;
    const ground = ['#f7e3a1', '#d9eef0', '#fbd6c4', '#e6f0cf', '#f7e3a1', '#dfd6f0', '#fbe0ea', '#d9eef0'];
    const disc = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, TURN);
      g.fill();
    };
    for (let k = 0; k < MOTIFS; k++) {
      g.save();
      g.translate(k * cell, 0);
      g.beginPath();
      g.rect(0, 0, cell, h);
      g.clip();
      g.fillStyle = ground[k];
      g.fillRect(0, 0, cell, h);
      g.strokeStyle = ['#b8312f', '#1f5fae', '#2f8f4e', '#e07b1f'][k % 4];
      g.lineWidth = 22;
      g.strokeRect(11, 11, cell - 22, h - 22);
      const [cx, cy] = [cell / 2, h / 2];
      if (k === 0 || k === 6) {
        // A flower.
        for (let i = 0; i < 10; i++) disc(cx + Math.cos((i / 10) * TURN) * 52, cy + Math.sin((i / 10) * TURN) * 52, 24, k ? '#d8398a' : '#f0a81c');
        disc(cx, cy, 36, k ? '#f2c230' : '#6b3d1e');
      } else if (k === 1) {
        // A Willys jeep.
        g.fillStyle = '#c8322b';
        g.fillRect(cx - 80, cy - 6, 160, 46);
        g.fillRect(cx - 60, cy - 52, 84, 50);
        g.fillStyle = '#bfe3ee';
        g.fillRect(cx - 14, cy - 42, 30, 32);
        disc(cx - 46, cy + 46, 25, '#25272b');
        disc(cx + 50, cy + 46, 25, '#25272b');
      } else if (k === 2 || k === 7) {
        // Mountains and the sun.
        disc(cx + 40, cy - 34, 32, '#f2a51c');
        g.fillStyle = k === 2 ? '#2f8f4e' : '#1f5fae';
        g.beginPath();
        g.moveTo(24, h - 26);
        g.lineTo(cx - 40, cy - 46);
        g.lineTo(cx + 12, cy + 34);
        g.lineTo(cx + 56, cy - 14);
        g.lineTo(cell - 24, h - 26);
        g.fill();
      } else if (k === 3) {
        // A branch of coffee.
        g.strokeStyle = '#3c6b2c';
        g.lineWidth = 12;
        g.beginPath();
        g.moveTo(36, cy + 40);
        g.lineTo(cell - 36, cy - 40);
        g.stroke();
        for (let i = 0; i < 5; i++) {
          disc(64 + i * 32, cy + 46 - i * 18, 17, '#c8202b');
          g.fillStyle = '#2f8f4e';
          g.beginPath();
          g.ellipse(58 + i * 34, cy - 8 - i * 16, 26, 12, -0.9, 0, TURN);
          g.fill();
        }
      } else if (k === 4) {
        // A hat.
        g.fillStyle = '#efe2bd';
        g.beginPath();
        g.ellipse(cx, cy + 34, 92, 24, 0, 0, TURN);
        g.fill();
        g.fillRect(cx - 44, cy - 42, 88, 76);
        g.fillStyle = '#25221f';
        for (const y of [-20, 6]) g.fillRect(cx - 44, cy + y, 88, 11);
      } else {
        // Diamonds.
        for (let i = 0; i < 3; i++) {
          g.fillStyle = ['#c8322b', '#f2c230', '#1f5fae'][i];
          g.save();
          g.translate(cx - 62 + i * 62, cy);
          g.rotate(Math.PI / 4);
          g.fillRect(-28, -28, 56, 56);
          g.restore();
        }
      }
      g.restore();
    }
  });

/** One house of the street: its front along u, painted skirting, shutters, and a balcony with flowers upstairs. */
function streetHouse(s: Site, length: number, depth: number, ground: Ground, k: number, pictures: Pictures, crowd: CrowdSpot[]) {
  const g = ground(0, length);
  const [wall, skirt, wood] = PAINT[k % PAINT.length];
  const two = hash2(k, 31) > 0.35;
  const y = g.hi + 0.15;
  const H = two ? 6.2 : 3.6;
  s.box(length / 2, depth / 2, g.lo - 0.6, length, depth, y - g.lo + 0.6 + H, wall);
  // The skirting: a painted band all round, with a moulded panel between the doors.
  s.box(length / 2, depth / 2, g.lo - 0.6, length + 0.14, depth + 0.14, y - g.lo + 0.6 + 1.05, skirt, wood);
  const bays = Math.max(3, Math.round(length / 3.4));
  const doorBay = Math.floor(hash2(k, 33) * bays);
  for (let i = 0; i < bays; i++) {
    const u = ((i + 0.5) / bays) * length;
    if (i === doorBay) {
      s.box(u, -0.08, y, 1.7, 0.16, 2.55, wood);
      s.box(u, -0.14, y + 0.05, 1.3, 0.14, 2.3, skirt);
    } else {
      const m = Math.floor(hash2(k * 7 + i, 35) * MOTIFS);
      const e = 0.004;
      // The front is read from the street, so its left is the far end of u.
      pictures.add([s.p(u + 1.15, -0.1, y + 0.02), s.p(u - 1.15, -0.1, y + 0.02), s.p(u - 1.15, -0.1, y + 0.98), s.p(u + 1.15, -0.1, y + 0.98)], m / MOTIFS + e, (m + 1) / MOTIFS - e);
      s.box(u, -0.05, y + 1.3, 1.25, 0.14, 1.5, wood);
      s.box(u, -0.09, y + 1.42, 0.9, 0.14, 1.26, '#38444c');
      for (const o of [-0.92, 0.92]) s.box(u + o, -0.08, y + 1.3, 0.52, 0.12, 1.5, skirt);
    }
    if (two) {
      s.box(u, -0.05, y + 3.6, 1.15, 0.14, 2.05, wood);
      s.box(u, -0.09, y + 3.7, 0.8, 0.14, 1.85, i % 2 ? '#38444c' : skirt);
    }
  }
  if (two) {
    // A wooden balcony along the front, with flowers on its rail.
    const [b0, b1] = [length * 0.08, length * 0.92];
    s.box((b0 + b1) / 2, -0.65, y + 3.15, b1 - b0, 1.4, 0.16, WOOD);
    s.box((b0 + b1) / 2, -1.3, y + 4.2, b1 - b0, 0.12, 0.12, wood);
    for (let u = b0; u <= b1 + 0.01; u += (b1 - b0) / Math.round((b1 - b0) / 0.5)) s.box(u, -1.3, y + 3.3, 0.07, 0.07, 0.9, wood);
    for (let u = b0 + 0.6, i = 0; u < b1 - 0.4; u += 1.15, i++) {
      s.box(u, -1.45, y + 3.95, 0.95, 0.28, 0.24, WOOD);
      s.box(u, -1.47, y + 4.17, 1, 0.42, 0.3, ['#d8398a', '#e8402f', '#f2c230', '#ffffff', '#b04bc0'][Math.floor(hash2(k, i + 40) * 5)], '#4f9a3f');
      if (hash2(k * 3, i) > 0.62) {
        const [x, z] = s.at(u, -0.65);
        crowd.push({ x, y: y + 3.31, z, yaw: s.yaw });
      }
    }
  }
  gableRoof(s, -0.35, length + 0.35, two ? -1.7 : -1, depth + 0.7, y + H, 1.9, k, wall);
}

/** The white village church: two towers, a red portal and a clock, its front along u. */
function whiteChurch(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const y = g.hi + 0.2;
  const [um, t] = [length / 2, length * 0.27];
  s.box(um, depth / 2 + 1, g.lo - 0.6, length * 0.86, depth, y - g.lo + 0.6 + 8, WHITE);
  gableRoof(s.withFrame(turned(s, length * 0.07, depth + 1.4)), 0, depth + 0.4, 0, length * 0.86, y + 8, 3.2, 1, WHITE);
  // The front wall, stepped up to a cross.
  s.box(um, 0.6, y, length * 0.6, 1.2, 11.4, WHITE);
  s.box(um, 0.6, y + 11.4, length * 0.34, 1.2, 1.7, WHITE);
  s.box(um, 0.6, y + 13.1, 0.22, 0.22, 2, '#c9a24a');
  s.box(um, 0.6, y + 14.2, 1.1, 0.22, 0.22, '#c9a24a');
  s.box(um, 0.15, y, 3, 0.7, 4.6, RED);
  s.box(um, -0.15, y, 2.1, 0.5, 4, WOOD);
  s.box(um, -0.05, y + 6.2, 1.9, 0.2, 1.9, RED);
  s.box(um, -0.12, y + 6.45, 1.4, 0.2, 1.4, '#fbf8ec');
  for (const u of [t / 2, length - t / 2]) {
    s.box(u, t / 2, g.lo - 0.6, t, t, y - g.lo + 0.6 + 13, WHITE);
    for (const h of [4.6, 9.2, 13]) s.box(u, t / 2, y + h - 0.2, t + 0.5, t + 0.5, 0.4, RED);
    s.box(u, t / 2, y + 13.2, t * 0.82, t * 0.82, 3.6, WHITE);
    for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) s.box(u + a * t * 0.41, t / 2 + b * t * 0.41, y + 13.7, a ? 0.12 : 1.1, a ? 1.1 : 0.12, 2.3, '#3b4148');
    s.hipRoof(u - t * 0.5, u + t * 0.5, 0, t, y + 16.8, 3.8, 0, RED);
    s.box(u, t / 2, y + 20.4, 0.16, 0.16, 1.5, '#c9a24a');
  }
}
/** A frame that runs back from the front at u, for a ridge along v. */
function turned(s: Site, u: number, v: number) {
  const [x, z] = s.at(u, v);
  return { x, z, dirX: s.f.dirZ, dirZ: -s.f.dirX };
}

// --- Coffee -------------------------------------------------------------------------------

/** Coffee bushes in rows that wave along the slope, with banana plants for shade and room for a yard at each clearing. */
function coffeeRows(group: THREE.Group, s: Site, length: number, depth: number, clearings: P[], ctx: LandmarkContext) {
  const bush = new FlatBuilder();
  lump(bush, [0, 0.75, 0], 1, 0.8, '#2f6b2a', 6, 3);
  lump(bush, [0.1, 1.4, 0], 0.62, 0.45, '#3f8534', 5, 2);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const h = 0.45 + (i % 4) * 0.3;
    const r = 0.98 - Math.abs(h - 0.7) * 0.4;
    const at = (w: number, y: number): V3 => [Math.cos(a) * (r + 0.06) - Math.sin(a) * w, h + y, Math.sin(a) * (r + 0.06) + Math.cos(a) * w];
    bush.quad(at(-0.13, 0), at(0, -0.13), at(0.13, 0), at(0, 0.15), i % 3 ? '#d42a24' : '#e8a020');
  }
  const banana = new FlatBuilder();
  banana.box(0, 0, 0, 0, 0.3, 2.6, 0.3, '#7d8f45');
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TURN;
    const at = (r: number, y: number, w: number): V3 => [Math.cos(a) * r - Math.sin(a) * w, y, Math.sin(a) * r + Math.cos(a) * w];
    const up = k % 2 ? 3.7 : 4.4;
    const c = ['#6fb043', '#5a9c3a', '#83bf4e'][k % 3];
    banana.quad(at(0.05, 2.5, 0.1), at(0.05, 2.5, -0.1), at(1.2, up, -0.42), at(1.2, up, 0.42), c);
    banana.quad(at(1.2, up, 0.42), at(1.2, up, -0.42), at(2.4, up - 1, -0.08), at(2.4, up - 1, 0.08), c);
  }
  const bushes: { x: number; y: number; z: number; w: number; h: number }[] = [];
  const shade: typeof bushes = [];
  let row = 0;
  for (let v = 1.5; v < depth; v += 3.6, row++)
    for (let u = 1, i = 0; u < length; u += 2.4, i++) {
      const [x, z] = s.at(u, v + 2.6 * Math.sin(u / 21 + v / 60));
      if (ctx.drivableDist(x, z) < 7 || hash2(i, row + 60) < 0.03 || clearings.some((c) => Math.hypot(c[0] - x, c[1] - z) < 21)) continue;
      const w = 0.95 + hash2(i, row + 61) * 0.3;
      bushes.push({ x, y: ctx.groundAt(x, z) - 0.15, z, w, h: 0.9 + hash2(i, row + 62) * 0.35 });
      if (hash2(i + 7, row + 63) < 0.018) {
        const [bx, bz] = s.at(u, v + 1.6);
        shade.push({ x: bx, y: ctx.groundAt(bx, bz) - 0.1, z: bz, w: 1 + hash2(i, 64) * 0.4, h: 1 + hash2(i, 65) * 0.5 });
      }
    }
  plantOut(group, 'Coffee', bush, bushes, false);
  plantOut(group, 'BananaPlants', banana, shade);
}

/** The coffee farm: a white house with a veranda and red woodwork, and beans drying on the patio in front. */
function finca(s: Site, length: number, depth: number, ground: Ground, ctx: LandmarkContext) {
  const g = ground(-2, length + 2, -8, depth);
  const y = g.hi + 0.35;
  s.box(length / 2, (depth - 3) / 2, g.lo - 0.6, length + 4, depth + 7, y - g.lo + 0.6, '#b98d62', '#c79b6e');
  s.box(length / 2, depth / 2 + 1.5, y, length, depth - 3, 3.4, WHITE);
  s.box(length / 2, depth / 2 + 1.5, y, length + 0.14, depth - 2.86, 0.95, RED);
  const n = Math.round(length / 3.4);
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * length;
    const door = i % 3 === 1;
    s.box(u, 2.92, y + (door ? 0 : 1.05), 1.35, 0.16, door ? 2.6 : 1.55, door ? '#1f7a4a' : RED);
    if (!door) s.box(u, 2.86, y + 1.2, 0.95, 0.16, 1.25, '#38444c');
  }
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * length;
    s.box(u, 0.2, y, 0.24, 0.24, 3.2, RED);
    if (i < n) {
      s.box(u + length / n / 2, 0.2, y + 0.85, length / n, 0.1, 0.12, '#1f7a4a');
      for (let q = 1; q < 6; q++) s.box(u + (q / 6) * (length / n), 0.2, y + 0.1, 0.07, 0.07, 0.8, '#1f7a4a');
      lump(s.fb, s.p(u + length / n / 2, 0.25, y + 2.45), 0.42, 0.34, ['#d8398a', '#e8402f', '#f2c230', '#b04bc0'][i % 4]);
    }
  }
  gableRoof(s, -0.9, length + 0.9, -0.6, depth + 0.9, y + 3.35, 2.6, 0, WHITE);
  // Coffee drying in the sun, raked into beds, and sacks waiting for the jeep.
  for (let i = 0; i < 4; i++) s.box(length * (0.14 + i * 0.24), -4, y, length * 0.21, 4.6, 0.1, ['#8a5a30', '#c9a45e', '#7a4a28', '#b98a4a'][i]);
  for (let i = 0; i < 9; i++) s.box(length + 0.4 + (i % 3) * 0.75, 1 + Math.floor(i / 3) * 0.55, y + (i > 5 ? 0 : 0), 0.65, 0.5, 0.95, '#cbb282', '#d8c294');
  const [x, z] = s.at(length + 5.5, -3);
  jeep(s.fb, [x, ctx.groundAt(x, z), z], s.yaw + 0.5, '#c8322b');
}

// --- Wax palms ------------------------------------------------------------------------------

/** Quindío wax palms, the tallest palms there are: a bare pale trunk with dark rings, and a small dark crown. `height` is about how tall. */
function waxPalms(group: THREE.Group, points: P[], height: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  const N = 6;
  const ring = (i: number, r: number, y: number): V3 => [Math.cos((i / N) * TURN) * r, y, Math.sin((i / N) * TURN) * r];
  const steps = 14;
  for (let j = 0; j < steps; j++) {
    const [y0, y1] = [j / steps, (j + 1) / steps];
    const r = (y: number) => 0.34 - 0.1 * y;
    for (let i = 0; i < N; i++) {
      fb.quad(ring(i + 1, r(y0), y0), ring(i, r(y0), y0), ring(i, r(y1), y1 - 0.007), ring(i + 1, r(y1), y1 - 0.007), i % 2 ? '#d9d5c6' : '#c9c4b3');
      fb.quad(ring(i + 1, r(y1) + 0.02, y1 - 0.007), ring(i, r(y1) + 0.02, y1 - 0.007), ring(i, r(y1) + 0.02, y1), ring(i + 1, r(y1) + 0.02, y1), '#77705f');
    }
  }
  plantOut(group, 'WaxPalmTrunks', fb, points.map(([x, z], i) => ({ x, y: ctx.groundAt(x, z) - 0.4, z, w: 1, h: tall(height, i) })));
  const crown = new FlatBuilder();
  for (let k = 0; k < 17; k++) {
    const a = k * 2.4;
    const tier = k < 7 ? 0 : k < 13 ? 1 : 2;
    const [up, mid, tip, len] = [[1.9, 2.6, 1.3, 3.6], [0.7, 1.1, -1, 4], [-0.2, -0.6, -2.9, 2.9]][tier];
    const at = (r: number, y: number, w: number): V3 => [Math.cos(a) * r - Math.sin(a) * w, y, Math.sin(a) * r + Math.cos(a) * w];
    const c = tier === 2 ? '#8f8d5c' : ['#2f6b3a', '#3b7a42', '#285c33'][k % 3];
    crown.quad(at(0.1, 0.3, 0.14), at(0.1, 0.3, -0.14), at(len * 0.5, up, -0.62), at(len * 0.5, up, 0.62), c);
    crown.quad(at(len * 0.5, up, 0.62), at(len * 0.5, up, -0.62), at(len * 0.8, (mid + tip) / 2, -0.5), at(len * 0.8, (mid + tip) / 2, 0.5), c);
    crown.tri(at(len * 0.8, (mid + tip) / 2, 0.5), at(len * 0.8, (mid + tip) / 2, -0.5), at(len, tip, 0), c);
  }
  plantOut(group, 'WaxPalmCrowns', crown, points.map(([x, z], i) => ({ x, y: ctx.groundAt(x, z) - 0.5 + tall(height, i), z, w: 1.05 + hash2(i, 73) * 0.3, h: 1.1 })));
}
const tall = (height: number, i: number) => height * (0.62 + hash2(i, 71) * 0.62);

// --- The sombrero vueltiao over race control ----------------------------------------------------

/** The woven pattern of the hat: cream with dark bands of figures. Read round the hat, from the edge inwards. */
const weave = () =>
  texture(1024, 512, (g, w, h) => {
    g.fillStyle = '#efe3c2';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(150,120,70,0.16)';
    for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3);
    const dark = '#231c18';
    const bands: [number, number, number][] = [[0, 26, 0], [58, 66, 1], [150, 16, 0], [190, 66, 2], [282, 16, 0], [326, 66, 3], [418, 16, 0], [458, 40, 0]];
    for (const [y, t, kind] of bands) {
      g.fillStyle = dark;
      g.fillRect(0, y, w, t);
      if (!kind) continue;
      g.fillStyle = '#efe3c2';
      const n = 32;
      const c = w / n;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * c;
        g.beginPath();
        if (kind === 1) {
          g.moveTo(x, y + 10);
          g.lineTo(x + c * 0.38, y + t / 2);
          g.lineTo(x, y + t - 10);
          g.lineTo(x - c * 0.38, y + t / 2);
        } else if (kind === 2) {
          g.moveTo(x - c * 0.45, y + t - 10);
          g.lineTo(x, y + 10);
          g.lineTo(x + c * 0.45, y + t - 10);
          g.lineTo(x, y + t * 0.55);
        } else g.rect(x - c * 0.3, y + (i % 2 ? 10 : t / 2 + 3), c * 0.6, t / 2 - 13);
        g.fill();
      }
    }
  });

/** Race control: a round glass room on posts under a giant hat, `size` m across the brim. */
function sombrero(group: THREE.Group, s: Site, size: number, ground: Ground, crowd: CrowdSpot[]) {
  const g = ground(0, size, 0, size);
  const [cx, cz] = s.at(size / 2, size / 2);
  const R = size / 2;
  const N = 28;
  const dir = (i: number): P => [Math.cos((i / N) * TURN), Math.sin((i / N) * TURN)];
  const y = g.hi;
  const floor = y + 4;
  const wall = (r: number, y0: number, y1: number, colour: (i: number) => string) => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [dir(i), dir(i + 1)];
      s.fb.quad([cx + b[0] * r, y0, cz + b[1] * r], [cx + a[0] * r, y0, cz + a[1] * r], [cx + a[0] * r, y1, cz + a[1] * r], [cx + b[0] * r, y1, cz + b[1] * r], colour(i));
    }
  };
  const disc = (r: number, h: number, c: string) => {
    for (let i = 0; i < N; i++) s.fb.tri([cx, h, cz], [cx + dir(i + 1)[0] * r, h, cz + dir(i + 1)[1] * r], [cx + dir(i)[0] * r, h, cz + dir(i)[1] * r], c);
  };
  wall(R * 0.3, g.lo - 0.5, floor, (i) => PAINT[i % PAINT.length][0]);
  disc(R * 0.74, floor, '#c9b48c');
  disc(R * 0.74, floor - 0.35, '#8a7350');
  wall(R * 0.74, floor - 0.35, floor, () => RED);
  wall(R * 0.74, floor + 0.95, floor + 1.05, () => WHITE);
  wall(R * 0.5, floor, floor + 3.4, (i) => (i % 4 ? '#4a6b7c' : WHITE));
  for (let i = 0; i < N; i += 2) {
    const [x, z] = dir(i);
    s.fb.box(cx + x * R * 0.72, g.lo - 0.5, cz + z * R * 0.72, 0, 0.26, floor + 4 - g.lo, 0.26, WOOD);
    crowd.push({ x: cx + dir(i + 1)[0] * R * 0.64, y: floor, z: cz + dir(i + 1)[1] * R * 0.64, yaw: Math.atan2(dir(i + 1)[0], dir(i + 1)[1]) + Math.PI / 2 });
  }
  // The hat: a brim that turns up at its edge, a straight crown with a dented top.
  const h0 = floor + 3.6;
  const profile: [number, number][] = [[1, h0 + 1.5], [0.93, h0 + 0.5], [0.72, h0], [0.46, h0 + 0.5], [0.44, h0 + 3], [0.4, h0 + 5.8], [0.36, h0 + 6.5], [0.2, h0 + 6.1], [0.001, h0 + 5.5]];
  const along = [0];
  for (let j = 1; j < profile.length; j++) along.push(along[j - 1] + Math.hypot((profile[j][0] - profile[j - 1][0]) * R, profile[j][1] - profile[j - 1][1]));
  const hat = new Pictures();
  const M = 40;
  for (let j = 0; j + 1 < profile.length; j++)
    for (let i = 0; i < M; i++) {
      const p = (q: number, [r, h]: [number, number]): V3 => [cx + Math.cos((q / M) * TURN) * r * R, h, cz + Math.sin((q / M) * TURN) * r * R];
      const [v0, v1] = [along[j], along[j + 1]].map((v) => 1 - v / along[along.length - 1]);
      hat.add([p(i + 1, profile[j]), p(i, profile[j]), p(i, profile[j + 1]), p(i + 1, profile[j + 1])], (i + 1) / M, i / M, v0, v1);
    }
  hat.build(group, 'SombreroVueltiao', weave());
}

// --- Flags, flowers, greenhouses, signs ---------------------------------------------------------

/** The flag of Colombia on tall poles, about 11 m apart: yellow over half, then blue and red. */
function colombiaFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 11));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.17, 0.17, 11.6, '#eceeef');
    const wave = (a: number) => a * (0.35 + hash2(k, 21) * 0.5) + Math.sin(a * 5 + k) * 0.25;
    const at = (a: number, h: number) => s.p(u + 0.1 + a * 4.6, wave(a), y + 7.8 + h * 3.1);
    for (let i = 0; i < 5; i++) for (const [h0, h1, c] of [[0.5, 1, YELLOW], [0.25, 0.5, '#003893'], [0, 0.25, RED]] as [number, number, string][]) s.fb.quad(at(i / 5, h0), at((i + 1) / 5, h0), at((i + 1) / 5, h1), at(i / 5, h1), c);
  }
}

/** Silletas: the great round flower displays carried on people's backs at Medellín's flower fair, standing in a row. */
function silletas(s: Site, length: number, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  const petals = ['#d8398a', '#f2c230', '#e8402f', '#ffffff', '#f08a2c', '#8a4bc0', '#ff8fb8'];
  const n = Math.round(length / 5);
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * (length / n);
    const y = ctx.groundAt(...s.at(u, 0)) + 2.5;
    s.beam(u - 0.9, 0.9, y - 2.8, u - 0.3, 0.1, y + 1, 0.14, WOOD);
    s.beam(u + 0.9, 0.9, y - 2.8, u + 0.3, 0.1, y + 1, 0.14, WOOD);
    for (let r = 4; r >= 0; r--) {
      const [R, v] = [(r + 1) * 0.42, -0.05 * (5 - r)];
      const c = petals[Math.floor(hash2(k * 5 + r, 91) * petals.length)];
      const m = 14;
      for (let i = 0; i < m; i++) {
        const p = (q: number, w: number): V3 => s.p(u + Math.cos((q / m) * TURN) * w, v, y + Math.sin((q / m) * TURN) * w);
        const w = R * (i % 2 ? 1 : 0.94);
        s.fb.tri(s.p(u, v, y), p(i, w), p(i + 1, w), new THREE.Color(c).offsetHSL(0, 0, i % 2 ? 0.03 : -0.03));
      }
    }
    if (k % 2) {
      const [x, z] = s.at(u + length / n / 2, 0.6);
      crowd.push({ x, y: y - 2.5, z, yaw: s.yaw });
    }
  }
}

/** Flower greenhouses, as they stand all over the plain round Bogotá: long rows of pale plastic roofs. */
function greenhouses(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  for (let v = 0, k = 0; v + 8 <= depth; v += 8.6, k++) {
    const hs = [0, length / 2, length].map((u) => ctx.groundAt(...s.at(u, v + 4)));
    const [lo, hi] = [Math.min(...hs), Math.max(...hs)];
    s.box(length / 2, v + 4, lo - 0.6, length, 8, hi - lo + 3.4, k % 3 ? '#d5dcd8' : '#c3cdc9', '#e4e9e5');
    const [a, b] = [s.p(0, v + 4, hi + 5), s.p(length, v + 4, hi + 5)];
    const [c00, c10, c11, c01] = [s.p(0, v, hi + 2.8), s.p(length, v, hi + 2.8), s.p(length, v + 8, hi + 2.8), s.p(0, v + 8, hi + 2.8)];
    s.fb.quad(c00, c10, b, a, '#eef1ec');
    s.fb.quad(c11, c01, a, b, '#dfe5e1');
    s.fb.tri(c01, c00, a, '#d5dcd8');
    s.fb.tri(c10, c11, b, '#d5dcd8');
    // The flowers show through the open side.
    for (let u = 3; u < length - 2; u += 6) s.box(u, v - 0.04, hi + 0.5, 4.6, 0.1, 0.9, ['#d8398a', '#e8402f', '#f2c230', '#ffffff'][Math.floor(hash2(k, u) * 4)]);
  }
}

/** A green road sign on a gantry across the front, read from the side the front faces. */
function roadSign(group: THREE.Group, s: Site, length: number, ground: Ground, lines: string[], colour: string) {
  const g = ground(0, length, 0, 1);
  const top = g.hi + 9.4;
  for (const u of [0, length]) s.box(u, 0, g.lo - 0.5, 0.4, 0.4, top - g.lo + 0.5, '#9aa0a5');
  s.box(length / 2, 0, top - 0.7, length, 0.35, 0.35, '#9aa0a5');
  s.box(length / 2, 0, top - 2.6, length, 0.35, 0.35, '#9aa0a5');
  const w = Math.min(length * 0.72, 13);
  const pics = new Pictures();
  const quad = (v: number, sg: number): [V3, V3, V3, V3] => [s.p(length / 2 + (sg * w) / 2, v, top - 3.6), s.p(length / 2 - (sg * w) / 2, v, top - 3.6), s.p(length / 2 - (sg * w) / 2, v, top), s.p(length / 2 + (sg * w) / 2, v, top)];
  pics.add(quad(-0.3, 1));
  pics.add(quad(0.3, -1));
  pics.build(
    group,
    'RoadSign',
    texture(1024, 284, (c, W, H) => {
      c.fillStyle = colour;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 9;
      c.strokeRect(14, 14, W - 28, H - 28);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${lines.length > 1 ? 96 : 128}px ${FONT}`;
      lines.forEach((t, i) => c.fillText(t, W / 2, H * ((i + 0.5) / lines.length) * 0.86 + H * 0.08, W - 70));
    }),
  );
}

// --- The highway's traffic ------------------------------------------------------------------------

/** A box on a vehicle that points along +Z: centre x, bottom y, centre z, then width, height, length. */
type Part = [number, number, number, number, number, number, string, string?];
const parts = (fb: FlatBuilder, list: Part[], [x, y, z]: V3 = [0, 0, 0], yaw = 0) => {
  const [c, sn] = [Math.cos(yaw), Math.sin(yaw)];
  for (const [px, py, pz, w, h, d, colour, top] of list) fb.box(x + px * c + pz * sn, y + py, z - px * sn + pz * c, yaw, w, h, d, colour, top);
};
const wheels = (half: number, zs: number[], r = 0.48): Part[] => zs.flatMap((z): Part[] => [-half, half].map((x): Part => [x, 0, z, 0.28, r * 2, r * 2, '#1f2022']));

/** A Willys jeep piled high with coffee sacks and bananas, as in the yipao parades. */
function jeep(fb: FlatBuilder, at: V3, yaw: number, paint: string) {
  parts(fb, [
    ...wheels(0.72, [-1.1, 1.15], 0.4), [0, 0.5, 0, 1.5, 0.62, 3.5, paint], [0, 0.72, 1.35, 1.1, 0.5, 0.95, paint],
    [0, 1.12, 0.62, 1.4, 0.7, 0.08, '#a9c6d2'], [0, 1.1, -0.75, 1.75, 0.75, 1.9, '#cbb282', '#d8c294'], [0, 1.85, -0.75, 1.5, 0.6, 1.7, '#bda26e', '#d8c294'],
    [0.2, 2.45, -0.6, 1.1, 0.55, 1.2, '#7fae3a', '#f0cf3a'], [0, 0.72, 1.85, 1.2, 0.35, 0.06, '#e8e4d8'],
  ], at, yaw);
}

/** A chiva: the wooden country bus with open sides, every panel painted, and half a market on its roof. */
function chiva(fb: FlatBuilder) {
  const list: Part[] = [...wheels(1.02, [-2.9, 2.9], 0.5), [0, 0.6, 0, 2.3, 0.55, 9.2, RED], [0, 0.7, 4.1, 1.9, 1.15, 1.5, YELLOW], [0, 0.9, 4.88, 1.4, 0.75, 0.08, '#c9ced2'], [0, 1.15, 3.2, 2.2, 1.8, 0.7, RED], [0, 1.95, 3.58, 1.9, 0.85, 0.06, '#9fc4d4']];
  const band = [YELLOW, BLUE, RED, '#2f8f4e', '#f08a2c'];
  for (let i = 0; i < 6; i++) {
    const z = 2.3 - i * 1.25;
    for (const [j, y] of [1.15, 1.45, 1.75].entries()) list.push([0, y, z, 2.34, 0.3, 1.2, band[(i + j) % 5]]);
    list.push([0, 2.05, z - 0.6, 2.3, 1.1, 0.14, band[(i + 2) % 5]]);
    list.push([0, 1.75, z - 0.2, 2, 0.8, 0.35, ['#d8398a', '#3f7fd0', '#f4f0e6'][i % 3]]);
  }
  list.push([0, 3.1, -0.6, 2.5, 0.2, 8.6, BLUE, YELLOW], [0, 3.3, -0.6, 2.2, 0.1, 7.9, RED]);
  for (let i = 0; i < 7; i++) list.push([((i % 3) - 1) * 0.6, 3.4, 2.6 - i * 1, 0.9, 0.5 + (i % 3) * 0.22, 0.85, ['#cbb282', '#7fae3a', '#b05a2c', '#f0cf3a', '#3f7fd0', '#cbb282', '#d8398a'][i]]);
  list.push([0, 0.95, -4.68, 0.9, 2.1, 0.08, YELLOW]);
  parts(fb, list);
}

const VEHICLES: { name: string; length: number; share: number; tint?: string[]; build(fb: FlatBuilder): void }[] = [
  { name: 'Chivas', length: 10, share: 0.2, build: chiva },
  { name: 'Willys', length: 4, share: 0.22, build: (fb) => jeep(fb, [0, 0, 0], 0, '#c8322b') },
  { name: 'Taxis', length: 4.2, share: 0.2, build: (fb) => parts(fb, [...wheels(0.72, [-1.25, 1.3], 0.32), [0, 0.35, 0, 1.6, 0.62, 4, '#f7c518'], [0, 0.97, -0.25, 1.4, 0.55, 2, '#39444c', '#f7c518'], [0, 1.52, -0.2, 0.5, 0.18, 0.22, '#ffffff']]) },
  {
    name: 'Lorries', length: 11, share: 0.16, tint: ['#ffffff', '#bcd4ff', '#ffd9a0', '#c9f0c4'],
    build: (fb) => parts(fb, [...wheels(1.02, [-3.9, -2.8, 3.6], 0.5), [0, 0.7, 0, 2.2, 0.3, 10.4, '#33363a'], [0, 1, -1.4, 2.5, 2.7, 7.6, '#e6e3da', '#f1efe8'], [0, 0.8, 3.9, 2.4, 2.4, 2.2, '#d8d5cc'], [0, 2, 5.02, 2.1, 0.9, 0.06, '#4a6070']]),
  },
  {
    name: 'CityBuses', length: 18, share: 0.1,
    build: (fb) => parts(fb, [...wheels(1.1, [-6.9, -2.4, 6], 0.48), [0, 0.45, 4.3, 2.55, 2.7, 9, '#c4161c', '#e9e6de'], [0, 0.45, -5, 2.55, 2.7, 8, '#c4161c', '#e9e6de'], [0, 0.6, -0.6, 2.3, 2.4, 1.1, '#2b2d31'], [0, 1.55, 4.3, 2.6, 1, 8.4, '#2c3a44', '#2c3a44'], [0, 1.55, -5, 2.6, 1, 7.4, '#2c3a44', '#2c3a44'], [0, 1.2, 8.82, 2.2, 1.5, 0.06, '#2c3a44']]),
  },
  { name: 'Cars', length: 4.2, share: 0.12, tint: ['#ffffff', '#7ea7d8', '#9a9a9a', '#d86a5a'], build: (fb) => parts(fb, [...wheels(0.72, [-1.25, 1.3], 0.32), [0, 0.35, 0, 1.65, 0.62, 4.1, '#e9e9e6'], [0, 0.97, -0.25, 1.45, 0.55, 2.1, '#39444c', '#e9e9e6']]) },
];

/**
 * Traffic on the two carriageways of a decorative road. It keeps right, runs at
 * a steady speed and comes round again out of sight at the far end. It only
 * depends on the clock, never on the race.
 */
function traffic(group: THREE.Group, roads: TrackPath[], ctx: LandmarkContext) {
  type Car = { road: TrackPath; lat: number; s: number; kind: number; speed: number };
  const cars: Car[] = [];
  roads.forEach((road, r) => {
    for (const [lane, lat] of [-1.9, 1.9].entries()) {
      const speed = lane ? 15 : 20;
      let s = 0;
      for (let k = 0; s < road.length - 24; k++) {
        const pick = hash2(k + r * 90, lane + 300);
        let kind = 0;
        for (let sum = VEHICLES[0].share; pick > sum && kind < VEHICLES.length - 1; ) sum += VEHICLES[++kind].share;
        cars.push({ road, lat, s: s + VEHICLES[kind].length / 2, kind, speed });
        s += VEHICLES[kind].length + 14 + hash2(k + r * 90, lane + 310) * 42;
      }
    }
  });
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  VEHICLES.forEach((v, kind) => {
    const mine = cars.filter((c) => c.kind === kind);
    if (!mine.length) return;
    const fb = new FlatBuilder();
    v.build(fb);
    const inst = new THREE.InstancedMesh(fb.build(), ctx.mat, mine.length);
    inst.name = `Highway${v.name}`;
    inst.frustumCulled = false;
    if (v.tint) mine.forEach((_, i) => inst.setColorAt(i, new THREE.Color(v.tint![i % v.tint!.length])));
    const place = (t: number) => {
      mine.forEach((c, i) => {
        const s = (c.s + t * c.speed) % c.road.length;
        const p = c.road.sample(s);
        const [x, z] = c.road.pointAt(s, c.lat);
        m4.compose(pos.set(x, ctx.groundAt(x, z) + 0.06, z), q.setFromAxisAngle(up, Math.atan2(p.tx, p.tz)), one);
        inst.setMatrixAt(i, m4);
      });
      inst.instanceMatrix.needsUpdate = true;
    };
    place(0);
    inst.onBeforeRender = () => place((performance.now() / 1000) % 7200);
    group.add(inst);
  });
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function colombiaLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  let houses = 0;
  const panels = new Pictures();
  const build = (l: { style: string; length: number; points?: P[]; label?: string; roads?: string[] }, s: Site, depth: number, ground: Ground): boolean => {
    if (l.style === 'street-house') streetHouse(s, l.length, depth, ground, houses++, panels, crowd);
    else if (l.style === 'white-church') whiteChurch(s, l.length, depth, ground);
    else if (l.style === 'coffee') coffeeRows(group, s, l.length, depth, l.points ?? [], ctx);
    else if (l.style === 'finca') finca(s, l.length, depth, ground, ctx);
    else if (l.style === 'wax-palms') waxPalms(group, l.points ?? [], l.length, ctx);
    else if (l.style === 'sombrero') sombrero(group, s, l.length, ground, crowd);
    else if (l.style === 'colombia-flags') colombiaFlags(s, l.length, ctx);
    else if (l.style === 'silletas') silletas(s, l.length, ctx, crowd);
    else if (l.style === 'greenhouses') greenhouses(s, l.length, depth, ctx);
    else if (l.style === 'road-sign') roadSign(group, s, l.length, ground, (l.label ?? '').split('|'), '#0d6b3f');
    else if (l.style === 'jeeps') (l.points ?? []).forEach(([x, z], k) => jeep(s.fb, [x, ctx.groundAt(x, z), z], s.yaw + (hash2(k, 81) - 0.5) * 0.4, ['#c8322b', '#2f7d4f', '#2a62b0', '#e8a020'][k % 4]));
    else if (l.style === 'traffic') traffic(group, (l.roads ?? []).map((id) => ctx.pathById(id)).filter((p): p is TrackPath => !!p), ctx);
    else return false;
    return true;
  };
  /** The painted panels share one picture, so they go in together once every house stands. */
  const finish = () => panels.build(group, 'Zocalos', houses ? zocalos() : new THREE.Texture());
  return { build, finish };
}
