/**
 * Istanbul Park's landmarks (track 6): the Formula 1 pit building with its two
 * tent-roofed towers, the grandstands, the Türkiye hillside and the gantry.
 * Render only. Called from landmarks.ts, in the same frame: `u` runs along the
 * front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };
type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;

const CREAM = '#e4dcc9';
const TRIM = '#f4eee0';
const SHADE = '#cfc6b1';
const GLASS = ['#2a6cb4', '#2f77c2', '#2563a6', '#3a83cc'];
const FRAME = '#1d3f6b';
const NAVY = '#18233a';
const TERRACOTTA = '#a4553b';
const TENT = '#f6f6f3';
const RAIL = '#e9ebec';
const RED = '#e30a17';
const TURQUOISE = '#1fa9b8';

/** Where a part gets its spectators, textures and ground from. */
export interface IstanbulContext {
  group: THREE.Group;
  ctx: LandmarkContext;
  crowd: CrowdSpot[];
  rng: () => number;
}

// --- Painted panels (logos, flags, banners) ---------------------------------------------

/** A flat painted panel: `origin` is its bottom left corner as you look at it. */
export function panel(group: THREE.Group, name: string, origin: V3, right: V3, up: V3, px: [number, number], paint: Paint, backs = false) {
  const map = texture(px, paint);
  const add = (a: V3, b: V3, c: V3, d: V3) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
    m.name = name;
    group.add(m);
  };
  const plus = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
  const [a, b, c, d] = [origin, plus(origin, right), plus(plus(origin, right), up), plus(origin, up)];
  add(a, b, c, d);
  if (backs) add(b, a, d, c);
}

function texture([w, h]: [number, number], paint: Paint): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = '"Titillium Web", "Eurostile", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

/** The dark panelled screen both logos sit on. */
function darkScreen(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = NAVY;
  g.fillRect(0, 0, w, h);
  const [nx, ny] = [8, 7];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      g.fillStyle = `rgba(${hash2(i, j) > 0.5 ? '90,130,190' : '0,0,0'},${0.05 + hash2(i, j + 9) * 0.1})`;
      g.fillRect((i * w) / nx + 1, (j * h) / ny + 1, w / nx - 2, h / ny - 2);
    }
}

/** The left-hand screen: a red slanted F1 mark over the words. */
const formula1: Paint = (g, w, h) => {
  darkScreen(g, w, h);
  g.save();
  g.translate(w * 0.5, h * 0.4);
  const k = w / 100;
  g.scale(k, k);
  g.fillStyle = '#f0443a';
  const poly = (pts: [number, number][]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };
  // The F's sweeping top bar, its lower bar, and the 1.
  poly([[-38, 13], [-23, -6], [-16, -11], [-8, -13], [20, -13], [14, -5.5], [-7, -5.5], [-13, -3], [-26, 13]]);
  poly([[-20, 13], [-11, 2], [-6, -1.5], [11, -1.5], [6, 5], [-3, 5], [-9.5, 13]]);
  poly([[13, 13], [34, -13], [45, -13], [24, 13]]);
  g.restore();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = `600 ${h * 0.17}px ${FONT}`;
  g.fillText('Formula 1', w / 2, h * 0.78, w * 0.8);
};

/** The right-hand screen: a globe badge and the championship's name. */
const worldChampionship: Paint = (g, w, h) => {
  darkScreen(g, w, h);
  const r = h * 0.2;
  const y = h * 0.36;
  g.strokeStyle = '#e9edf2';
  g.lineWidth = h * 0.014;
  for (const x of [w * 0.5 - r * 0.28, w * 0.5 + r * 0.28]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
    for (const f of [0.35, 0.72]) {
      g.beginPath();
      g.ellipse(x, y, r * f, r, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.fillStyle = NAVY;
  g.fillRect(w * 0.5 - r * 1.15, y - r * 0.36, r * 2.3, r * 0.72);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `italic 800 ${r * 0.9}px ${FONT}`;
  g.fillText('FIA', w * 0.5, y + r * 0.04);
  g.textBaseline = 'alphabetic';
  g.font = `600 ${h * 0.085}px ${FONT}`;
  g.fillText('FIA Formula 1', w / 2, h * 0.73, w * 0.85);
  g.fillText('World Championship', w / 2, h * 0.84, w * 0.85);
};

/** The Turkish flag, to its official proportions (2:3, or longer to the fly). */
function turkishFlag(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = RED;
  g.fillRect(x, y, w, h);
  const cx = x + h * 0.5 + Math.max(0, w - h * 1.5) * 0.3;
  const cy = y + h / 2;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx, cy, h * 0.25, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = RED;
  g.beginPath();
  g.arc(cx + h * 0.0625, cy, h * 0.2, 0, Math.PI * 2);
  g.fill();
  // The star, one point towards the crescent.
  const sx = cx + h * 0.0625 - h * 0.2 + h / 3 + h * 0.125;
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI + (i * Math.PI) / 5;
    const r = h * 0.125 * (i % 2 ? 0.382 : 1);
    g.lineTo(sx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}

// --- The pit building ----------------------------------------------------------------------

/** One arched window: panes in a frame, under a half-ellipse. */
function archWindow(s: Site, u: number, v: number, y: number, w: number, h: number, spring: number, seed: number) {
  const n = 12;
  const rise = h - spring;
  const top = (f: number) => spring + rise * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2));
  const cols = 5;
  // Cream surround standing proud, then the glass in panes.
  for (let k = 0; k < n; k++) {
    const [f0, f1] = [k / n, (k + 1) / n];
    const [a, b] = [u - w / 2 + w * f0, u - w / 2 + w * f1];
    s.fb.quad(s.p(a, v, y), s.p(b, v, y), s.p(b, v, y + top(f1)), s.p(a, v, y + top(f0)), GLASS[Math.floor(hash2(Math.floor((k / n) * cols), seed) * GLASS.length)]);
    s.beam(a, v - 0.12, y + top(f0) - 0.1, b, v - 0.12, y + top(f1) - 0.1, 0.5, TRIM);
  }
  for (let c = 1; c < cols; c++) s.box(u - w / 2 + (w * c) / cols, v - 0.06, y, 0.16, 0.14, top(c / cols) - 0.1, FRAME);
  s.box(u, v - 0.06, y + spring * 0.62, w, 0.14, 0.16, FRAME);
  for (const e of [-1, 1]) s.box(u + (e * w) / 2, v - 0.12, y, 0.45, 0.3, spring, TRIM);
  s.box(u, v - 0.2, y - 0.4, w + 0.8, 0.5, 0.4, TRIM);
}

/** A plain blue window with a mullion cross and a sill. */
function window(s: Site, u: number, v: number, y: number, w: number, h: number, seed: number) {
  s.box(u, v, y, w, 0.16, h, GLASS[Math.floor(hash2(Math.round(u * 3), seed) * GLASS.length)]);
  s.box(u, v - 0.06, y, 0.12, 0.14, h, FRAME);
  s.box(u, v - 0.06, y + h * 0.62, w, 0.14, 0.12, FRAME);
  s.box(u, v - 0.12, y - 0.25, w + 0.3, 0.3, 0.25, TRIM);
}

/** A white railing along the front at depth v. */
function railing(s: Site, u0: number, u1: number, v: number, y: number) {
  for (const h of [0.35, 0.7, 1.05]) s.box((u0 + u1) / 2, v, y + h, u1 - u0, 0.06, 0.06, RAIL);
  const n = Math.max(1, Math.round((u1 - u0) / 2.2));
  for (let k = 0; k <= n; k++) s.box(u0 + ((u1 - u0) * k) / n, v, y, 0.08, 0.08, 1.12, RAIL);
}

/** Spectators in a row, looking out over the front. */
function people(o: IstanbulContext, s: Site, u0: number, u1: number, v: number, y: number, fill: number) {
  for (let u = u0; u < u1; u += 0.62) {
    if (o.rng() > fill) continue;
    const [x, z] = s.at(u, v + (o.rng() - 0.5) * 0.3);
    o.crowd.push({ x, y, z, yaw: s.yaw });
  }
}

const TOWER = { w: 38, d: 34, ground: 5.6, arch: 16, top: 27 };

/**
 * One face of a tower, `w` wide: a middle bay standing forward with its own
 * terrace, big arched windows either side, and the dark screen above with a
 * logo on each half.
 */
function towerFace(o: IstanbulContext, s: Site, w: number, y: number, logos: boolean, seed: number) {
  const { ground, arch, top } = TOWER;
  const mid = w / 2;
  const mw = w * 0.36;
  const side = (w - mw) / 2;
  // Ground floor: tall glazing between piers.
  for (let u = 2.4; u < w - 1.5; u += 3.7) window(s, u, -0.1, y + 0.6, 2.7, ground - 1.6, seed);
  s.box(mid, -0.15, y + ground - 0.5, w + 0.5, 0.6, 0.5, TRIM);
  for (const c of [side / 2, w - side / 2]) archWindow(s, c, -0.12, y + ground + 1.2, side - 2.6, arch - ground - 2.4, 4.2, seed + Math.round(c));
  s.box(mid, -0.2, y + arch - 0.6, w + 0.7, 0.7, 0.6, TRIM);
  // The dark screens (they frame the middle bay, which rises half-way up them).
  s.box(mid, -0.3, y + arch, w - 0.6, 0.5, top - arch - 0.8, NAVY);
  if (logos) {
    const dir = (a: V3, b: V3): V3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // Looking at the front, u runs right to left.
    for (const [right, left, paint] of [[side - 0.2, 0.5, worldChampionship], [w - 0.5, w - side + 0.2, formula1]] as [number, number, Paint][]) {
      const [lo, hi] = [Math.min(right, left), Math.max(right, left)];
      const a = s.p(hi, -0.62, y + arch + 0.3);
      panel(o.group, 'TowerLogo', a, dir(a, s.p(lo, -0.62, y + arch + 0.3)), [0, top - arch - 1.4, 0], [768, Math.round((768 * (top - arch - 1.4)) / (hi - lo))], paint);
    }
  }
  // The middle bay.
  const out = 2.6;
  const mTop = arch + 5.4;
  s.box(mid, -out / 2, y, mw, out, mTop, CREAM, SHADE);
  for (const f of [-1, 0, 1]) {
    window(s, mid + f * mw * 0.3, -out - 0.06, y + 0.6, mw * 0.24, ground - 1.6, seed + 3);
    window(s, mid + f * mw * 0.3, -out - 0.06, y + ground + 1.4, mw * 0.2, arch - ground - 3.4, seed + 5);
    window(s, mid + f * mw * 0.3, -out - 0.06, y + arch + 0.9, mw * 0.2, 3.4, seed + 7);
  }
  for (const h of [ground - 0.5, arch - 0.6]) s.box(mid, -out - 0.1, y + h, mw + 0.4, 0.5, 0.5, TRIM);
  s.box(mid, -out / 2 - 0.2, y + mTop, mw + 1, out + 0.9, 0.6, TRIM, SHADE);
  railing(s, mid - mw / 2, mid + mw / 2, -out - 0.4, y + mTop + 0.6);
  people(o, s, mid - mw / 2 + 0.5, mid + mw / 2 - 0.4, -out + 0.1, y + mTop + 0.6, 0.8);
  // Corner piers and the cornice.
  for (const u of [0.35, w - 0.35]) s.box(u, -0.25, y, 0.9, 0.8, top, TRIM);
  s.box(mid, -0.3, y + top - 0.8, w + 1.4, 1.2, 0.8, TRIM);
  railing(s, 0, w, 0.1, y + top + 0.3);
  people(o, s, 0.8, w - 0.6, 0.7, y + top + 0.3, 0.9);
  people(o, s, 1.4, w - 1.2, 1.5, y + top + 0.3, 0.6);
}

/** A tower, its front-left corner at (0, v0) of the frame, under the tensioned white tent. */
function tower(o: IstanbulContext, s: Site, v0: number, y: number, lo: number, logos: boolean) {
  const { w, d, top } = TOWER;
  s.box(w / 2, v0 + d / 2, lo - 0.6, w, d, y - lo + 0.6 + top, CREAM, '#b9b4a8');
  // The four faces, each in a frame of its own with the building behind it.
  const { x, z, dirX: ux, dirZ: uz } = s.f;
  const [vx, vz] = [-uz, ux];
  const corner = (u: number, v: number) => ({ x: x + ux * u + vx * v, z: z + uz * u + vz * v });
  const face = (u: number, v: number, dirX: number, dirZ: number) => s.withFrame({ ...corner(u, v), dirX, dirZ });
  towerFace(o, face(0, v0, ux, uz), w, y, logos, 11);
  towerFace(o, face(0, v0 + d, -vx, -vz), d, y, logos, 23);
  towerFace(o, face(w, v0, vx, vz), d, y, logos, 37);
  towerFace(o, face(w, v0 + d, -ux, -uz), w, y, logos, 41);

  // The glazed lookout on the roof, and the drum that carries the tent.
  const [cu, cv, ty] = [w / 2, v0 + d / 2, y + top + 0.3];
  s.box(cu, cv, ty, 17, 15, 5.2, CREAM, SHADE);
  for (const [dv, sz] of [[-7.56, 1], [7.56, -1]]) for (let k = -2; k <= 2; k++) s.box(cu + k * 3.2, cv + dv - 0.02 * sz, ty + 1, 2.7, 0.12, 3.2, GLASS[(k + 2) % 4]);
  for (const du of [-8.56, 8.56]) for (let k = -1; k <= 1; k++) s.box(cu + du, cv + k * 4.2, ty + 1, 0.12, 3.4, 3.2, GLASS[(k + 3) % 4]);
  s.box(cu, cv, ty + 5.2, 9, 9, 4, '#d9d4c8');

  // The tent: eight points pulled out wide, scalloped between, swept up to a peak and a finial.
  const [R, H, base] = [25, 11.5, ty + 5.4];
  const sub = 4;
  const n = 8 * sub;
  const ring = (k: number, f: number): V3 => {
    const a = ((k + sub / 2) / n) * Math.PI * 2;
    const t = Math.abs(((k % sub) + sub) % sub - 0) / sub; // 0 at a point, 0.5 half-way to the next
    const mid = 4 * t * (1 - t);
    const r = R * f * (1 - 0.17 * mid * f);
    const h = H * Math.pow(1 - f, 2.1) + 1.5 * Math.pow(f, 5) * (1 - 1.5 * mid);
    return s.p(cu + Math.cos(a) * r, cv + Math.sin(a) * r * 0.94, base + h);
  };
  const rings = [0.05, 0.16, 0.3, 0.46, 0.64, 0.82, 1];
  for (let k = 0; k < n; k++) {
    for (let i = 0; i + 1 < rings.length; i++) {
      const shade = new THREE.Color(TENT).offsetHSL(0, 0, -0.035 * (Math.floor(k / sub) % 2) - 0.012 * (i % 2));
      s.fb.quad(ring(k, rings[i]), ring(k + 1, rings[i]), ring(k + 1, rings[i + 1]), ring(k, rings[i + 1]), shade);
    }
  }
  // Steel booms from the drum out to each point, with a strut below.
  for (let c = 0; c < 8; c++) {
    const a = ((c * sub + sub / 2) / n) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a) * 0.94];
    s.beam(cu + ca * 5, cv + sa * 5, base + 0.4, cu + ca * (R + 1), cv + sa * (R + 1), base + 0.9, 0.5, '#e4e6e7');
    s.beam(cu + ca * 8, cv + sa * 8, ty + 1.8, cu + ca * 17, cv + sa * 17, base + 0.2, 0.32, '#cfd2d4');
  }
  s.box(cu, cv, base + H - 1.6, 2.2, 2.2, 1.6, '#dfe2e3');
  s.box(cu, cv, base + H, 0.35, 0.35, 6, '#dfe2e3');
}

/**
 * The whole building. The frame's front is the end tower's, looking down on the
 * dirt; the pit lane runs along the u = 0 side and the paddock along the other.
 */
export function istanbulPits(o: IstanbulContext, s: Site, length: number, ground: Ground) {
  const { w, d } = TOWER;
  const g = ground(0, w, 0, length);
  const y = g.hi;
  tower(o, s, 0, y, g.lo, true);
  tower(o, s, length - d, y, g.lo, false);

  // The pits between the towers: garages, a glazed floor, a roof terrace.
  const [v0, v1] = [d, length - d];
  const mid = (v0 + v1) / 2;
  const [u0, u1] = [3, 25];
  const H1 = 5;
  const H2 = 10;
  s.box((u0 + u1) / 2, mid, g.lo - 0.6, u1 - u0, v1 - v0, y - g.lo + 0.6 + H2, CREAM, SHADE);
  const { x, z, dirX: ux, dirZ: uz } = s.f;
  const [vx, vz] = [-uz, ux];
  /** The pit lane front as a frame of its own: u runs back along the pits, v into the building. */
  const front = s.withFrame({ x: x + ux * u0 + vx * v1, z: z + uz * u0 + vz * v1, dirX: -vx, dirZ: -vz });
  const len = v1 - v0;
  const bay = len / Math.round(len / 7);
  const teams = ['#c8262c', '#1f5fae', '#f2f2ee', '#f2c230', '#17808a', '#2d2f33', '#e2772b'];
  for (let k = 0; k * bay < len - 1; k++) {
    const u = (k + 0.5) * bay;
    front.box(u, -0.1, y + 0.1, bay - 1.1, 0.3, 3.7, '#23262b');
    front.box(u, -0.2, y + 3.0, bay - 1.1, 0.3, 0.9, hash2(k, 3) > 0.4 ? '#c9ccce' : '#8f979d');
    front.box(u, -0.3, y + 4.05, bay - 0.8, 0.3, 0.6, teams[(k >> 1) % teams.length]);
    front.box(k * bay, -0.35, y, 0.8, 0.8, H2, TRIM);
    for (const f of [0.27, 0.73]) window(front, (k + f) * bay, -0.1, y + H1 + 1, bay * 0.36, 2.9, 51 + (k % 5));
    // The paddock side.
    const back = s.withFrame({ x: x + ux * u1 + vx * v0, z: z + uz * u1 + vz * v0, dirX: vx, dirZ: vz });
    for (const f of [0.27, 0.73]) for (const h of [0.8, H1 + 1]) window(back, (k + f) * bay, -0.1, y + h, bay * 0.34, 3, 61 + (k % 5));
    // A terrace roof: white pyramid tents along the paddock edge.
    if (k % 2 === 0) {
      const tv = -1.5 + v0 + (k + 1) * bay;
      if (tv < v1 - 6) {
        for (const a of [-3.6, 3.6]) for (const b of [-3.6, 3.6]) s.box(17.5 + a, tv + b, y + H2, 0.2, 0.2, 3, '#dfe2e3');
        s.hipRoof(13, 22, tv - 4.5, tv + 4.5, y + H2 + 3, 3.6, 0, TENT);
      }
    }
  }
  front.box(len / 2, -0.4, y + H1 - 0.2, len, 1.4, 0.4, TRIM);
  front.box(len / 2, -0.2, y + H2 - 0.5, len, 1.2, 0.8, TRIM);
  railing(front, 0, len, 0.1, y + H2 + 0.3);
  people(o, front, 1, len - 1, 0.8, y + H2 + 0.3, 0.5);

  // The lower wing beside the end tower, with its own terrace and machinery.
  const wing = (a: number, b: number, va: number, vb: number, h: number, wall: string) => {
    s.box((a + b) / 2, (va + vb) / 2, g.lo - 0.6, b - a, vb - va, y - g.lo + 0.6 + h, wall, SHADE);
    s.box((a + b) / 2, va - 0.1, y + h - 0.6, b - a + 0.8, 0.9, 0.7, TRIM);
  };
  wing(w, w + 24, 5, 29, 15, CREAM);
  for (let u = w + 3; u < w + 23; u += 4.4) for (const [h, t] of [[0.7, 3.6], [5.4, 4], [10.4, 3.2]]) window(s, u, 4.9, y + h, 3, t, 71);
  s.box(w + 9, 4.6, y, 1, 0.9, 15, TRIM);
  railing(s, w, w + 24, 5.2, y + 15);
  s.box(w + 13, 16, y + 15, 9, 6, 2.6, '#b8bcbf', '#cfd2d4');
  people(o, s, w + 1, w + 23, 6, y + 15, 0.45);
  // The terracotta gatehouse with its big arch.
  wing(w + 28, w + 50, 3, 27, 13.5, TERRACOTTA);
  archWindow(s, w + 39, 2.85, y + 0.5, 11, 9.5, 5.5, 81);
  for (const u of [w + 30.8, w + 47.2]) for (const h of [1.2, 6.6]) window(s, u, 2.9, y + h, 2.2, 3.4, 83);
  s.box(w + 26, 16, g.lo - 0.6, 4.4, 14, y - g.lo + 0.6 + 8, CREAM, SHADE);
}

// --- The grandstands -------------------------------------------------------------------------

/** Concrete tiers with orange, blue and grey seats, and (the main one) a long white roof on curved trusses. */
export function istanbulStand(o: IstanbulContext, s: Site, length: number, tiers: number, ground: Ground, roof: boolean) {
  const [pitch, rise] = [0.95, 0.52];
  const depth = tiers * pitch;
  const g = ground(0, length, 0, depth + 4);
  const lo = g.lo - 0.6;
  const front = g.hi + 2.4;
  const bays = Math.round(length / 11);
  const bay = length / bays;
  const seats = ['#d9702b', '#d9702b', '#3767a8', '#c9ccd0', '#3767a8', '#e08a45'];
  for (let t = 0; t < tiers; t++) {
    // A gangway half-way up splits the stand in two.
    const gap = t >= tiers / 2 ? 1.6 : 0;
    const [y, v] = [front + t * rise + gap * 0.9, t * pitch + pitch / 2 + gap];
    s.box(length / 2, v + (gap && t === Math.ceil(tiers / 2) ? -0.8 : 0), y - 0.55, length, pitch + (gap && t === Math.ceil(tiers / 2) ? 1.6 : 0), 0.55, '#b9b7b1', '#c4c2bc');
    for (let b = 0; b < bays; b++) {
      s.box((b + 0.5) * bay, v + 0.2, y, bay - 1.4, 0.45, 0.38, seats[Math.floor(hash2(b >> 1, Math.floor(t / 5) + 3) * seats.length)]);
      // Full near the rallycross, thinner far down the straight.
      const fill = 0.5 - 0.34 * Math.min(1, (b * bay) / 170);
      for (let u = b * bay + 1; u < (b + 1) * bay - 0.8; u += 0.62) {
        if (o.rng() > fill) continue;
        const [x, z] = s.at(u, v);
        o.crowd.push({ x, y: y + 0.12, z, yaw: s.yaw });
      }
    }
  }
  const top = front + tiers * rise + 1.4;
  const D = depth + 1.6;
  s.box(length / 2, -0.15, lo, length, 0.3, front - lo + 0.8, '#d8d5cc', TRIM);
  s.box(length / 2, D + 0.3, front, length, 0.4, top - front + 1, '#a9aeb3');
  // The undercroft: columns, raking beams and dark concourse walls.
  s.box(length / 2, D * 0.6, lo, length - 1, 0.4, front - lo + tiers * rise * 0.5, '#4d5156');
  for (let b = 0; b <= bays; b++) {
    const u = Math.min(length - 0.3, Math.max(0.3, b * bay));
    s.box(u, D, lo, 0.8, 0.9, top - lo, '#c4c2bc');
    s.beam(u, 0.2, front - 1, u, D, top - 1, 0.7, '#a7a59f');
  }
  if (!roof) return;
  // The roof: a shallow arc from the back columns out over the front rows, white on blue steel.
  const seg = 6;
  const arc = (f: number): [number, number] => [D + 5 - (D + 8) * f, top + 7 + Math.sin(f * Math.PI * 0.72) * 5.2];
  for (let i = 0; i < seg; i++) {
    const [[va, ya], [vb, yb]] = [arc(i / seg), arc((i + 1) / seg)];
    for (let b = 0; b < bays; b++) {
      const [a, c] = [b * bay, (b + 1) * bay];
      const shade = new THREE.Color('#f1f3f4').offsetHSL(0, 0, -0.03 * ((b + i) % 2));
      s.fb.quad(s.p(a, va, ya), s.p(c, va, ya), s.p(c, vb, yb), s.p(a, vb, yb), shade);
    }
  }
  const steel = '#6f9fc8';
  for (let b = 0; b <= bays; b++) {
    const u = b * bay;
    for (let i = 0; i < seg; i++) {
      const [[va, ya], [vb, yb]] = [arc(i / seg), arc((i + 1) / seg)];
      s.beam(u, va, ya - 0.7, u, vb, yb - 0.7, 0.4, steel);
      s.beam(u, va, ya - 2.4 + i * 0.25, u, vb, yb - 2.4 + (i + 1) * 0.25, 0.28, steel);
      s.beam(u, va, ya - 2.4 + i * 0.25, u, vb, yb - 0.7, 0.18, steel);
    }
    s.box(u, D + 1.4, lo, 0.7, 0.7, top + 8 - lo, '#e4e7e9');
    s.beam(u, D + 1.4, top + 2, u, D * 0.62, top + 8.6, 0.4, '#e4e7e9');
  }
  const [vf, yf] = arc(1);
  s.box(length / 2, vf, yf - 1.2, length + 1, 0.4, 1.4, '#ffffff');
}

// --- The Türkiye hillside --------------------------------------------------------------------

/** Turquoise and white tile patterns on the faces of the letters. */
const tiles: Paint = (g, w, h) => {
  g.fillStyle = '#f7f9f8';
  g.fillRect(0, 0, w, h);
  g.fillStyle = TURQUOISE;
  const n = 8;
  const c = w / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      g.save();
      g.translate((i + 0.5) * c, (j + 0.5) * c);
      const kind = Math.floor(hash2(i >> 1, (j >> 1) + 5) * 4);
      if (kind === 0) for (let k = -2; k < 3; k++) g.fillRect(k * c * 0.2 - c * 0.05, -c / 2, c * 0.1, c);
      else if (kind === 1) {
        // An eight-pointed star.
        for (const a of [0, Math.PI / 4]) {
          g.save();
          g.rotate(a);
          g.fillRect(-c * 0.3, -c * 0.3, c * 0.6, c * 0.6);
          g.restore();
        }
        g.fillStyle = '#f7f9f8';
        g.fillRect(-c * 0.12, -c * 0.12, c * 0.24, c * 0.24);
      } else if (kind === 2) {
        for (const [x, y] of [[-1, -1], [1, 1]]) {
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo((x * c) / 2, 0);
          g.lineTo(0, (y * c) / 2);
          g.fill();
        }
        g.rotate(Math.PI / 4);
        g.fillRect(-c * 0.1, -c * 0.6, c * 0.2, c * 1.2);
      } else {
        g.beginPath();
        g.moveTo(0, -c / 2);
        g.lineTo(c / 2, 0);
        g.lineTo(0, c / 2);
        g.lineTo(-c / 2, 0);
        g.fill();
      }
      g.restore();
    }
};

type Pt = [number, number];
/** A stroke of a letter as a quad, `t` thick. */
const bar = (x0: number, y0: number, x1: number, y1: number, t: number): Pt[] => {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [nx, ny] = [(-(y1 - y0) / l) * (t / 2), ((x1 - x0) / l) * (t / 2)];
  return [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]];
};
/** An arc of a bowl as a thick band, angles in turns. */
const band = (cx: number, cy: number, rx: number, ry: number, t: number, a0: number, a1: number): Pt[] => {
  const n = 14;
  const pts = (e: number) => Array.from({ length: n + 1 }, (_, i): Pt => {
    const a = (a0 + ((a1 - a0) * i) / n) * Math.PI * 2;
    return [cx + Math.cos(a) * (rx + e), cy + Math.sin(a) * (ry + e)];
  });
  return [...pts(t / 2), ...pts(-t / 2).reverse()];
};
const T = 0.24;
/** "Türkiye": each letter's strokes on a unit cap height, and its width. */
const LETTERS: { w: number; parts: Pt[][] }[] = [
  { w: 0.8, parts: [bar(0, 0.88, 0.8, 0.88, T), bar(0.4, 0, 0.4, 0.8, T)] },
  { w: 0.62, parts: [bar(0.12, 0.27, 0.12, 0.7, T), band(0.31, 0.3, 0.19, 0.18, T, 0.5, 1), bar(0.5, 0, 0.5, 0.7, T), bar(0.06, 0.9, 0.24, 0.9, 0.18), bar(0.38, 0.9, 0.56, 0.9, 0.18)] },
  { w: 0.48, parts: [bar(0.12, 0, 0.12, 0.7, T), band(0.38, 0.34, 0.26, 0.25, T, 0.22, 0.45)] },
  { w: 0.66, parts: [bar(0.12, 0, 0.12, 1, T), bar(0.2, 0.3, 0.54, 0.68, T), bar(0.28, 0.4, 0.56, 0.02, T)] },
  { w: 0.26, parts: [bar(0.13, 0, 0.13, 0.7, T), bar(0.03, 0.91, 0.23, 0.91, 0.2)] },
  { w: 0.68, parts: [bar(0.1, 0.7, 0.36, 0.06, T), bar(0.6, 0.7, 0.24, -0.26, T)] },
  { w: 0.68, parts: [band(0.34, 0.35, 0.265, 0.265, 0.18, 0, 0.86), bar(0.12, 0.36, 0.69, 0.36, 0.11)] },
];

/** The giant tiled letters lying on the grass bank, with the flag laid out above them. */
export function turkiyeHill(o: IstanbulContext, s: Site, length: number) {
  const gap = 0.13;
  const units = LETTERS.reduce((a, l) => a + l.w + gap, -gap);
  const cap = length / units;
  const face = new THREE.MeshStandardMaterial({ map: texture([512, 512], tiles), roughness: 0.6 });
  face.map!.wrapS = face.map!.wrapT = THREE.RepeatWrapping;
  face.map!.repeat.set(1 / 7, 1 / 7);
  const side = new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.8, flatShading: true });
  const right = new THREE.Vector3(s.f.dirX, 0, s.f.dirZ);
  const height = (u: number, v: number) => o.ctx.groundAt(...s.at(u, v));
  let u = 0;
  for (const l of LETTERS) {
    const w = l.w * cap;
    // Each letter lies flat on the slope under it.
    const [yb, yt] = [height(u + w / 2, 0), height(u + w / 2, -cap)];
    const up = new THREE.Vector3(s.f.dirZ, 0, -s.f.dirX).multiplyScalar(cap).setY(yt - yb).normalize();
    const out = new THREE.Vector3().crossVectors(right, up).normalize();
    const shapes = l.parts.map((p) => new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a * cap, b * cap))));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 1.7, bevelEnabled: false });
    const m = new THREE.Mesh(geo, [face, side]);
    const [px, pz] = s.at(u, 0);
    m.matrixAutoUpdate = false;
    m.matrix.makeBasis(right, up, out).setPosition(px - out.x * 0.7, yb - out.y * 0.7, pz - out.z * 0.7);
    m.name = 'TurkiyeLetters';
    m.castShadow = true;
    m.receiveShadow = true;
    o.group.add(m);
    u += w + gap * cap;
  }
  // The flag, on a white-edged base that follows the slope.
  const [fw, fh] = [length * 0.62, 13];
  const u0 = (length - fw) / 2;
  const v0 = -cap - 1.6;
  const n = 6;
  const uv: number[] = [];
  const pos: number[] = [];
  const lift = 0.75;
  const pt = (i: number, k: number): V3 => {
    const v = v0 - (fh * k) / n;
    return s.p(u0 + (fw * i) / n, v, height(u0 + (fw * i) / n, v) + lift);
  };
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const [a, b, c, d] = [pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(i / n, k / n, (i + 1) / n, k / n, (i + 1) / n, (k + 1) / n, i / n, k / n, (i + 1) / n, (k + 1) / n, i / n, (k + 1) / n);
      const drop = ([x, y, z]: V3): V3 => [x, y - 1.6, z];
      if (k === 0) s.fb.quad(drop(a), drop(b), b, a, '#f7f7f4');
      if (k === n - 1) s.fb.quad(drop(c), drop(d), d, c, '#f7f7f4');
      if (i === 0) s.fb.quad(drop(d), drop(a), a, d, '#f7f7f4');
      if (i === n - 1) s.fb.quad(drop(b), drop(c), c, b, '#f7f7f4');
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const map = texture([1024, Math.round((1024 * fh) / fw)], (g, w, h) => {
    g.fillStyle = '#f7f7f4';
    g.fillRect(0, 0, w, h);
    const e = h * 0.07;
    turkishFlag(g, e, e, w - 2 * e, h - 2 * e);
  });
  const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide }));
  flag.name = 'TurkiyeFlag';
  flag.receiveShadow = true;
  o.group.add(flag);
}

// --- Smaller things -------------------------------------------------------------------------------

/** The truss gantry across the straight: navy and turquoise boards both ways. */
export function rxGantry(o: IstanbulContext, s: Site, length: number, depth: number, ground: Ground, label?: string) {
  const y = ground(0, length, 0, depth).hi;
  const steel = '#7b8087';
  for (const u of [0, length]) {
    for (const du of [-0.7, 0.7]) for (const v of [0, depth]) s.box(u + du, v, y - 0.6, 0.2, 0.2, 12.6, steel);
    for (let k = 0; k < 6; k++) for (const v of [0, depth]) s.beam(u - 0.7, v, y + k * 2, u + 0.7, v, y + k * 2 + 2, 0.12, steel);
  }
  s.box(length / 2, depth / 2, y + 7.6, length + 1.4, depth, 4.2, '#1a2348', '#2a335c');
  const board: Paint = (g, w, h) => {
    g.fillStyle = '#1b2250';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#28c7d9';
    g.beginPath();
    g.moveTo(w * 0.86, h);
    g.lineTo(w * 0.93, 0);
    g.lineTo(w, 0);
    g.lineTo(w, h);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(w * 0.83, h);
    g.lineTo(w * 0.9, 0);
    g.lineTo(w * 0.93, 0);
    g.lineTo(w * 0.86, h);
    g.fill();
    g.textBaseline = 'middle';
    g.font = `800 ${h * 0.6}px ${FONT}`;
    g.fillText('RX', w * 0.04, h * 0.52);
    g.font = `700 ${h * 0.25}px ${FONT}`;
    g.fillText('RALLYCROSS', w * 0.2, h * 0.36);
    g.fillText(label ? `OF ${label.toUpperCase()}` : 'OF TÜRKİYE', w * 0.2, h * 0.68);
    if (!label) turkishFlag(g, w * 0.58, h * 0.22, h * 0.84, h * 0.56);
  };
  const across = (a: V3, b: V3): V3 => [b[0] - a[0], 0, b[2] - a[2]];
  const [a, b] = [s.p(length + 0.7, -0.05, y + 7.7), s.p(-0.7, -0.05, y + 7.7)];
  panel(o.group, 'GantryBoard', a, across(a, b), [0, 4, 0], [1536, 240], board);
  const [c, d] = [s.p(-0.7, depth + 0.05, y + 7.7), s.p(length + 0.7, depth + 0.05, y + 7.7)];
  panel(o.group, 'GantryBoard', c, across(c, d), [0, 4, 0], [1536, 240], board);
}

/** Flags on tall poles in front of the tower. */
export function flagpoles(o: IstanbulContext, s: Site, length: number) {
  const n = 5;
  for (let k = 0; k < n; k++) {
    const u = (length * k) / (n - 1);
    const y = o.ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 13.5, '#e8eaeb');
    const [a, b] = [s.p(u, 0, y + 10.2), s.p(u + 4.1, 0.5, y + 10.2)];
    const plain = ['#1b2250', '', '#28c7d9', '', '#f7f7f4'][k];
    panel(o.group, 'Flag', a, [b[0] - a[0], -0.25, b[2] - a[2]], [0, 2.7, 0], [192, 128], (g, w, h) => {
      if (!plain) return turkishFlag(g, 0, 0, w, h);
      g.fillStyle = plain;
      g.fillRect(0, 0, w, h);
      g.fillStyle = k === 0 ? '#28c7d9' : '#1b2250';
      g.font = `800 ${h * 0.6}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('RX', w / 2, h * 0.53);
    }, true);
  }
}

/** The helicopter pad on the lawn. */
export function helipad(o: IstanbulContext, s: Site) {
  const disc = (r: number, lift: number, colour: string, hole = 0) => {
    const n = 20;
    for (let k = 0; k < n; k++) {
      const p = (i: number, q: number): V3 => {
        const [u, v] = [Math.cos((i / n) * Math.PI * 2) * q, Math.sin((i / n) * Math.PI * 2) * q];
        return s.p(u, v, o.ctx.groundAt(...s.at(0, 0)) + lift);
      };
      s.fb.quad(p(k, hole), p(k + 1, hole), p(k + 1, r), p(k, r), colour);
    }
  };
  const y = o.ctx.groundAt(...s.at(0, 0)) + 0.6;
  disc(7, 0.55, '#a9a8a3');
  disc(6, 0.6, '#f4f4f0', 5.4);
  for (const u of [-1.6, 1.6]) s.box(u, 0, y - 0.1, 0.8, 5.4, 0.12, '#f4f4f0');
  s.box(0, 0, y - 0.1, 3.2, 0.8, 0.12, '#f4f4f0');
}
