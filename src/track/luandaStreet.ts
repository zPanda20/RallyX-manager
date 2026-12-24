/**
 * Pieces of a Luanda street for the Angola track (track 12), from Luke's photos:
 * the raised kerbstones painted black and white, a two-floor painted pit
 * building under a terracotta roof, and a yellow Cuca bar as the VIP lounge.
 * Render only.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { CurbRun } from './scenery';

type V3 = [number, number, number];
type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const FONT = '"Titillium Web", "Futura", "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

function texture(w: number, h: number, paint: Paint): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** A painted board on a wall. A site's front runs right to left for someone looking at it, so its left end is the far one. Corners: bottom left, bottom right, top right, top left, as you read it. */
function board(group: THREE.Group, name: string, corners: [V3, V3, V3, V3], map: THREE.Texture) {
  const [a, b, c, d] = corners;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide }));
  m.name = name;
  m.receiveShadow = true;
  group.add(m);
}

// --- The kerbstones -----------------------------------------------------------------

/** How far the stones' faces stand from the road's edge, their width and height, and how far the pavement behind them reaches (m). */
const STONE = { out: 1.35, width: 0.6, height: 0.34, pavement: 2.95 };

/**
 * Raised kerbstones along both or either side of a road, just inside its wall,
 * with a strip of pavement behind. They stand clear of the road, so no car
 * touches them, and stop where another road joins.
 */
export function buildCurbs(fb: FlatBuilder, runs: CurbRun[], ctx: LandmarkContext) {
  // Where two routes share a road, the first one's stones do for both.
  const laid = new Map<string, string>();
  const cell = (x: number, z: number) => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
  const taken = (id: string, x: number, z: number) => {
    for (const dx of [-2, 0, 2]) for (const dz of [-2, 0, 2]) if ((laid.get(cell(x + dx, z + dz)) ?? id) !== id) return true;
    return false;
  };
  for (const run of runs) {
    const path = ctx.pathById(run.path);
    if (!path) continue;
    const block = run.block ?? 1.6;
    const from = run.from ?? 0;
    const n = Math.floor(((run.to ?? path.length) - from) / block);
    for (const side of run.side ? [run.side === 'right' ? 1 : -1] : [-1, 1]) {
      const at = (s: number, out: number, h: number): V3 => {
        const [x, z] = path.pointAt(Math.min(path.length, s), side * (path.width / 2 + out));
        return [x, ctx.groundAt(x, z) + h, z];
      };
      for (let k = 0; k < n; k++) {
        const s0 = from + k * block;
        const s1 = s0 + block;
        const [x, , z] = at(s0 + block / 2, STONE.out, 0);
        if (Math.min(ctx.drivableDist(x, z), ctx.drivableDist(at(s0, STONE.out, 0)[0], at(s0, STONE.out, 0)[2])) < (run.clear ?? STONE.out - 0.35) || taken(run.path, x, z)) continue;
        laid.set(cell(x, z), run.path);
        const paint = new THREE.Color(k % 2 ? '#1f2022' : '#efeee8').offsetHSL(0, 0, (hash2(k, side + 5) - 0.5) * 0.04);
        const { out, width, height, pavement } = STONE;
        const strip = (o0: number, h0: number, o1: number, h1: number, colour: THREE.ColorRepresentation) => fb.quad(at(s0, o0, h0), at(s1, o0, h0), at(s1, o1, h1), at(s0, o1, h1), colour);
        strip(out, -0.35, out + 0.03, height - 0.08, paint);
        strip(out + 0.03, height - 0.08, out + 0.13, height, paint);
        strip(out + 0.13, height, out + width, height, paint);
        const slab = new THREE.Color('#a9a297').offsetHSL(0, 0, (hash2(k >> 1, side + 9) - 0.5) * 0.05);
        strip(out + width, height - 0.03, pavement, height - 0.03, slab);
        strip(pavement, height - 0.03, pavement, -0.35, slab);
      }
    }
  }
}

// --- A terracotta roof --------------------------------------------------------------

/** One square of roof, 3.2 m each way: five courses of eight rounded tiles, no two quite the same. */
const tiles = () =>
  texture(256, 256, (g, w, h) => {
    const [nx, ny] = [8, 5];
    const [tw, th] = [w / nx, h / ny];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = new THREE.Color('#cb7446').offsetHSL((hash2(i, j) - 0.5) * 0.02, 0, (hash2(i + 9, j) - 0.5) * 0.09);
        const shade = (f: number) => c.clone().multiplyScalar(f).getStyle();
        const round = g.createLinearGradient(i * tw, 0, (i + 1) * tw, 0);
        round.addColorStop(0, shade(0.5));
        round.addColorStop(0.3, shade(1));
        round.addColorStop(0.6, shade(1.12));
        round.addColorStop(1, shade(0.6));
        g.fillStyle = round;
        g.fillRect(i * tw, j * th, tw + 1, th + 1);
        // The course above throws a shadow on this one.
        g.fillStyle = 'rgba(60,22,10,0.5)';
        g.fillRect(i * tw, j * th, tw + 1, th * 0.13);
      }
  });

/** A hipped roof in terracotta tiles over a rectangle in the site's frame, with ridge tiles along its edges. */
function tiledRoof(group: THREE.Group, s: Site, u0: number, u1: number, v0: number, v1: number, y: number, h: number) {
  const half = (v1 - v0) / 2;
  const vm = v0 + half;
  const [a, b] = [s.p(u0 + half, vm, y + h), s.p(u1 - half, vm, y + h)];
  const [c00, c10, c11, c01] = [s.p(u0, v0, y), s.p(u1, v0, y), s.p(u1, v1, y), s.p(u0, v1, y)];
  const pos: number[] = [];
  const uv: number[] = [];
  const slope = Math.hypot(half, h) / 3.2;
  const face = (corners: V3[], across: number[]) => {
    for (let i = 1; i + 1 < corners.length; i++)
      for (const k of [0, i, i + 1]) {
        pos.push(...corners[k]);
        uv.push(across[k] / 3.2, k < 2 ? 0 : slope);
      }
  };
  const [L, D] = [u1 - u0, v1 - v0];
  face([c00, c10, b, a], [0, L, L - half, half]);
  face([c11, c01, a, b], [0, L, L - half, half]);
  face([c10, c11, b], [0, D, half]);
  face([c01, c00, a], [0, D, half]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const map = tiles();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide }));
  m.name = 'TerracottaRoof';
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  for (const [p, q] of [[c00, a], [c01, a], [c10, b], [c11, b], [a, b]]) s.fb.wall(p[0], p[2], p[1], q[0], q[2], q[1], 0.16, 0.42, '#b9623a', '#c97048', 0.05);
}

// --- The pit building -----------------------------------------------------------------

const BLUE = '#3c93cf';
const BLUE_DEEP = '#2c79b0';
const WHITE = '#efeee8';
const GLASS = '#3b6175';

/** The pit building: garages below, and a floor of glass from floor to ceiling above, on every side. */
export function pitHouse(group: THREE.Group, s: Site, length: number, depth: number, ground: Ground, crowd: CrowdSpot[], rng: () => number) {
  const g = ground(0, length);
  const y = g.hi + 0.15;
  const [F1, F2, over] = [4.3, 4.1, 1.1];
  const top = y + F1 + F2;
  const n = Math.round(length / 5.6);
  const bay = length / n;
  // A concrete slab, the ground floor, and the upper floor standing out over it.
  s.box(length / 2, depth / 2, g.lo - 0.6, length + 5, depth + 7, y - g.lo + 0.6, '#aaa59b');
  s.box(length / 2, depth / 2, y, length, depth, F1, BLUE);
  s.box(length / 2, depth / 2, y + F1 - 0.45, length + over * 2, depth + over * 2, 0.45, BLUE_DEEP);
  s.box(length / 2, depth / 2, y + F1, length + over * 2 - 0.5, depth + over * 2 - 0.5, F2, GLASS);
  s.box(length / 2, depth / 2, top - 0.35, length + over * 2 + 0.1, depth + over * 2 + 0.1, 0.35, BLUE);
  s.box(length / 2, depth / 2, top, length + over * 2 + 1.5, depth + over * 2 + 1.5, 0.3, WHITE);

  /** One face of the upper floor: painted piers, and white frames between tall panes. `at` gives a box along the face. */
  const glazing = (len: number, bays: number, box: (a: number, out: number, y: number, along: number, thick: number, h: number, c: string) => void) => {
    const w = len / bays;
    for (let k = 0; k <= bays; k++) box(k * w, 0, y + F1, 0.55, 0.6, F2, BLUE);
    for (let k = 0; k < bays; k++) {
      for (const f of [1 / 3, 2 / 3]) box((k + f) * w, 0.1, y + F1, 0.09, 0.16, F2 - 0.3, WHITE);
      box((k + 0.5) * w, 0.1, y + F1, w, 0.18, 0.12, WHITE);
      // Sky in the glass: a paler pane here and there, and the lamps inside.
      const pane = Math.floor(hash2(k, bays) * 3);
      box((k + (pane + 0.5) / 3) * w, 0.13, y + F1 + 0.12, w / 3 - 0.1, 0.05, F2 - 0.5, hash2(k, 21) > 0.5 ? '#8fb4c6' : '#5c8aa1');
      box((k + 0.5) * w, 0.09, y + F1 + F2 - 0.75, w * 0.5, 0.06, 0.1, '#ffe9b0');
    }
  };
  const [W, D] = [length + over * 2 - 0.5, depth + over * 2 - 0.5];
  const edge = 0.25 - over;
  glazing(W, n, (a, out, h, along, thick, tall, c) => s.box(edge + a, edge - out, h, along, thick, tall, c));
  glazing(W, n, (a, out, h, along, thick, tall, c) => s.box(edge + a, edge + D + out, h, along, thick, tall, c));
  const m = Math.max(2, Math.round(D / 5.6));
  glazing(D, m, (a, out, h, along, thick, tall, c) => s.box(edge - out, edge + a, h, thick, along, tall, c));
  glazing(D, m, (a, out, h, along, thick, tall, c) => s.box(edge + W + out, edge + a, h, thick, along, tall, c));

  // The garages, front and back: roller doors, some up. The middle bay in front is the way in.
  for (const back of [false, true]) {
    const v = back ? depth + 0.05 : -0.05;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) * bay;
      const open = hash2(k, back ? 61 : 60) > 0.45;
      s.box(u, v, y, bay - 1.1, 0.2, F1 - 1, WHITE);
      s.box(u, v + (back ? 0.05 : -0.05), y, bay - 1.5, 0.2, F1 - 1.25, open ? '#1f2326' : '#d8d3c3');
      if (open) s.box(u, v + (back ? 0.1 : -0.1), y + F1 - 1.85, bay - 1.5, 0.2, 0.6, '#d8d3c3');
      else for (let r = 1; r < 6; r++) s.box(u, v + (back ? 0.08 : -0.08), y + r * 0.5, bay - 1.5, 0.2, 0.06, '#b9b3a2');
    }
  }
  // Air conditioners on the end walls, and clipped shrubs between the garage doors.
  for (const v of [2.5, 6]) for (const u of [-0.3, length + 0.3]) s.box(u, v, y + 2.2, 0.55, 1.1, 0.75, '#e4e5e2');
  for (let k = 0; k <= n; k += 2) {
    const u = Math.min(length - 0.3, Math.max(0.3, k * bay));
    s.box(u, -0.9, y, 0.8, 0.8, 0.55, WHITE);
    s.box(u, -0.9, y + 0.55, 0.75, 0.75, 1.3, '#4c7038', '#5d8244');
    s.box(u, -0.9, y + 1.85, 0.45, 0.45, 0.5, '#5d8244');
  }
  tiledRoof(group, s, -over - 1.1, length + over + 1.1, -over - 1.1, depth + over + 1.1, top + 0.3, 3.6);

  // The name along the front, on a white board under the glass.
  const [c, half] = [length / 2, 11];
  board(
    group,
    'PitHouseSign',
    [s.p(c + half, -over - 0.12, y + F1 - 0.95), s.p(c - half, -over - 0.12, y + F1 - 0.95), s.p(c - half, -over - 0.12, y + F1 + 0.55), s.p(c + half, -over - 0.12, y + F1 + 0.55)],
    texture(1024, 70, (g2, w, h) => {
      g2.fillStyle = '#f4f2ea';
      g2.fillRect(0, 0, w, h);
      g2.fillStyle = '#c8262c';
      g2.fillRect(0, 0, 26, h);
      g2.fillRect(w - 26, 0, 26, h);
      g2.fillStyle = '#1d4f79';
      g2.font = `800 50px ${FONT}`;
      g2.textAlign = 'center';
      g2.textBaseline = 'middle';
      g2.fillText('BOXES  ·  AUTÓDROMO DE LUANDA', w / 2, h * 0.54, w - 90);
    }),
  );
  // Mechanics and guests on the apron in front.
  for (let i = 0; i < 26; i++) {
    const [x, z] = s.at(rng() * length, -1.8 - rng() * 1.4);
    crowd.push({ x, y, z, yaw: rng() * 6.3 });
  }
}

// --- The Cuca bar ----------------------------------------------------------------------

const BAR_YELLOW = '#f4b81a';
const BAR_YELLOW_DEEP = '#dda312';
const MAROON = '#7c1a1c';
const BROWN = '#4a2417';

/** The white gull of the Cuca label, `r` px from its middle to a wing tip. */
function gull(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x - r, y - r * 0.5);
  g.bezierCurveTo(x - r * 0.55, y - r * 0.5, x - r * 0.2, y - r * 0.25, x + r * 0.02, y + r * 0.12);
  g.bezierCurveTo(x + r * 0.3, y - r * 0.12, x + r * 0.62, y - r * 0.2, x + r, y - r * 0.06);
  g.bezierCurveTo(x + r * 0.7, y - r * 0.02, x + r * 0.45, y + r * 0.12, x + r * 0.26, y + r * 0.36);
  g.bezierCurveTo(x + r * 0.12, y + r * 0.5, x - r * 0.12, y + r * 0.5, x - r * 0.26, y + r * 0.42);
  g.bezierCurveTo(x - r * 0.2, y + r * 0.36, x - r * 0.18, y + r * 0.3, x - r * 0.22, y + r * 0.22);
  g.bezierCurveTo(x - r * 0.42, y - r * 0.12, x - r * 0.66, y - r * 0.32, x - r, y - r * 0.5);
  g.fillStyle = '#fbf8ee';
  g.fill();
}

/** The Cuca label: a maroon oval with a gold line, the name in script and the gull above it. `r` is half its width in px. */
function cucaLabel(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const oval = (f: number) => {
    g.beginPath();
    g.ellipse(x, y, r * f, r * 0.78 * f, 0, 0, Math.PI * 2);
  };
  oval(1);
  g.fillStyle = MAROON;
  g.fill();
  oval(0.93);
  g.lineWidth = r * 0.03;
  g.strokeStyle = '#e9b949';
  g.stroke();
  // The script, drawn stroke by stroke so that it looks the same on every computer.
  g.save();
  g.translate(x - r * 0.04, y + r * 0.12);
  g.scale(r, r);
  g.transform(1, 0, -0.14, 1, 0, 0);
  g.strokeStyle = '#f6e3b4';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 0.095;
  g.beginPath();
  g.moveTo(-0.2, -0.29);
  g.bezierCurveTo(-0.28, -0.46, -0.72, -0.34, -0.7, 0.02);
  g.bezierCurveTo(-0.68, 0.32, -0.36, 0.28, -0.24, 0.1);
  g.stroke();
  g.lineWidth = 0.08;
  g.beginPath();
  g.moveTo(-0.24, -0.08);
  g.bezierCurveTo(-0.3, 0.16, -0.2, 0.24, -0.1, 0.12);
  g.lineTo(-0.02, -0.08);
  g.bezierCurveTo(-0.08, 0.12, -0.02, 0.24, 0.08, 0.13);
  g.stroke();
  g.beginPath();
  g.moveTo(0.33, -0.04);
  g.bezierCurveTo(0.24, -0.14, 0.1, -0.02, 0.12, 0.1);
  g.bezierCurveTo(0.14, 0.24, 0.3, 0.2, 0.38, 0.1);
  g.stroke();
  g.beginPath();
  g.moveTo(0.68, -0.05);
  g.bezierCurveTo(0.54, -0.16, 0.42, 0, 0.43, 0.1);
  g.bezierCurveTo(0.45, 0.24, 0.6, 0.16, 0.68, -0.05);
  g.bezierCurveTo(0.62, 0.12, 0.68, 0.24, 0.8, 0.12);
  g.stroke();
  g.restore();
  gull(g, x + r * 0.16, y - r * 0.36, r * 0.26);
  g.fillStyle = '#f6e3b4';
  g.font = `700 ${r * 0.13}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('CERVEJA', x, y + r * 0.52);
}

/** A steel beer keg lying on its side. */
function keg(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const steel = g.createLinearGradient(0, y - h / 2, 0, y + h / 2);
  for (const [t, c] of [[0, '#8f979c'], [0.25, '#f2f5f6'], [0.55, '#b3babf'], [1, '#5f676c']] as [number, string][]) steel.addColorStop(t, c);
  g.fillStyle = steel;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, h * 0.16);
  g.fill();
  g.strokeStyle = 'rgba(70,78,84,0.75)';
  g.lineWidth = h * 0.035;
  for (const f of [-0.36, -0.12, 0.12, 0.36]) {
    g.beginPath();
    g.moveTo(x + w * f, y - h / 2);
    g.quadraticCurveTo(x + w * f + h * 0.07, y, x + w * f, y + h / 2);
    g.stroke();
  }
  g.fillStyle = '#e8a91d';
  g.beginPath();
  g.ellipse(x - w * 0.46, y, h * 0.1, h * 0.26, 0, 0, Math.PI * 2);
  g.fill();
}

/** "SOMOS Cuca", as painted on the wall, `reps` times over. */
const somos = (reps: number) =>
  texture(1024 * reps, 160, (g, w, h) => {
    g.fillStyle = BAR_YELLOW;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < reps; i++) {
      const x = i * 1024;
      g.fillStyle = BROWN;
      g.font = `900 122px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('SOMOS', x + 300, h * 0.54, 430);
      keg(g, x + 615, h * 0.5, 140, 100);
      cucaLabel(g, x + 815, h * 0.5, 96);
    }
  });

/** The VIP lounge: a walled terrace of tables and parasols in front, and the open-fronted bar behind under its long yellow sign. */
export function cucaBar(group: THREE.Group, s: Site, length: number, depth: number, ground: Ground, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const g = ground(0, length);
  const y = g.hi + 0.25;
  const bar = depth - 10; // where the building starts
  const fb = s.fb;
  s.box(length / 2, depth / 2, g.lo - 0.6, length, depth, y - g.lo + 0.6, '#b8b0a2', '#c9bfae');

  // The street wall and its two returns: yellow, a hedge along the top, posts with globe lamps.
  const gate = [length - 7, length - 3.6];
  const H = 1.75;
  const wall = (u0: number, v0: number, u1: number, v1: number) => {
    const [um, vm, du, dv] = [(u0 + u1) / 2, (v0 + v1) / 2, Math.abs(u1 - u0), Math.abs(v1 - v0)];
    s.box(um, vm, g.lo - 0.4, du + 0.4, dv + 0.4, y - g.lo + 0.4 + H, BAR_YELLOW, BAR_YELLOW_DEEP);
    s.box(um, vm, y + H, Math.max(0.55, du - 0.4), Math.max(0.55, dv - 0.4), 0.55, '#41602f', '#557a3b');
    const n = Math.max(1, Math.round(Math.max(du, dv) / 5));
    for (let k = 0; k <= n; k++) {
      const [u, v] = [u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n];
      s.box(u, v, y + H, 0.4, 0.4, 1.25, BAR_YELLOW, BAR_YELLOW_DEEP);
      const [x, z] = s.at(u, v);
      globe(fb, x, y + H + 1.55, z, 0.32, '#fbf6e2');
    }
  };
  wall(0, 0, gate[0], 0);
  wall(gate[1], 0, length, 0);
  wall(0, 0, 0, bar - 0.5);
  wall(length, 0, length, bar - 0.5);
  const low = y + 0.12;
  board(group, 'CucaWall', [s.p(gate[0] - 0.5, -0.22, low), s.p(0.5, -0.22, low), s.p(0.5, -0.22, y + H - 0.08), s.p(gate[0] - 0.5, -0.22, y + H - 0.08)], somos(2));
  // The returns read from outside too.
  board(group, 'CucaWallSide', [s.p(-0.22, 0.6, low), s.p(-0.22, bar - 1, low), s.p(-0.22, bar - 1, y + H - 0.08), s.p(-0.22, 0.6, y + H - 0.08)], somos(1));
  board(group, 'CucaWallSide', [s.p(length + 0.22, bar - 1, low), s.p(length + 0.22, 0.6, low), s.p(length + 0.22, 0.6, y + H - 0.08), s.p(length + 0.22, bar - 1, y + H - 0.08)], somos(1));

  // The bar: open at the front on yellow posts, a lit counter with bottles inside, a long sign on the roof edge.
  const [b0, b1] = [bar, depth - 0.4];
  const eaves = y + 3.7;
  s.box(length / 2, b1 - 0.2, y, length - 1, 0.4, 3.7, '#e9e0cc');
  for (const u of [0.7, length - 0.7]) s.box(u, (b0 + b1) / 2, y, 0.4, b1 - b0, 3.7, BAR_YELLOW);
  s.box(length / 2, b1 - 0.5, y + 0.9, length - 3, 0.2, 2.4, '#3a2219');
  for (const h of [1.3, 2, 2.7]) {
    s.box(length / 2, b1 - 0.75, y + h, length - 4, 0.35, 0.07, '#8a5a34');
    for (let u = 2.6; u < length - 2.5; u += 0.42) if (hash2(Math.round(u * 10), Math.round(h * 10)) > 0.25) s.box(u, b1 - 0.78, y + h + 0.07, 0.15, 0.15, 0.4, ['#a63a1e', '#3f7a3a', '#e0b13a', '#7c1a1c'][Math.floor(hash2(Math.round(u * 10), 3) * 4)]);
  }
  s.box(length / 2, b1 - 3, y, length * 0.6, 0.8, 1.1, MAROON, '#e2c08a');
  for (let k = 0; k <= 6; k++) s.box(0.8 + (k * (length - 1.6)) / 6, b0 + 0.2, y, 0.3, 0.3, 3.7, BAR_YELLOW);
  s.box(length / 2, (b0 + b1) / 2 - 0.4, eaves, length + 0.6, b1 - b0 + 1.6, 0.22, '#5d5a55', '#8d8a83');
  const sign: [number, number] = [eaves - 0.15, eaves + 2.75];
  s.box(length / 2, b0 - 1.05, sign[0], length + 0.6, 0.25, sign[1] - sign[0], '#f7cf2c');
  for (let u = 3; u < length; u += 6.5) s.beam(u, b0 - 1.1, sign[1], u, b0 - 1.9, sign[1] + 0.35, 0.1, '#26282b');
  board(
    group,
    'CucaSign',
    [s.p(length + 0.3, b0 - 1.2, sign[0]), s.p(-0.3, b0 - 1.2, sign[0]), s.p(-0.3, b0 - 1.2, sign[1]), s.p(length + 0.3, b0 - 1.2, sign[1])],
    texture(2048, 180, (c, w, h) => {
      c.fillStyle = '#f7cf2c';
      c.fillRect(0, 0, w, h);
      cucaLabel(c, 165, h / 2, 106);
      cucaLabel(c, w - 165, h / 2, 106);
      gull(c, 470, h * 0.52, 92);
      gull(c, w - 470, h * 0.52, 92);
      c.fillStyle = '#2b211b';
      c.font = `800 128px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('VIP LOUNGE', w / 2, h * 0.55, 800);
    }),
  );

  // The terrace: tables under yellow and maroon parasols, plastic chairs, guests, and lamps strung overhead.
  for (let i = 0, u = 4; u < length - 3; u += 5.6, i++)
    for (const v of [3.6, 8.8]) {
      if (v < 5 && u > gate[0] - 2 && u < gate[1] + 2) continue;
      const [x, z] = s.at(u, v);
      s.box(u, v, y, 0.12, 0.12, 2.7, '#e8e6df');
      s.box(u, v, y + 0.72, 1.3, 1.3, 0.08, '#f3efe4');
      const paint = (i + (v > 5 ? 1 : 0)) % 2 ? MAROON : '#f7c51f';
      for (let k = 0; k < 8; k++) {
        const rim = (j: number): V3 => [x + Math.cos((j / 8) * Math.PI * 2) * 1.9, y + 2.35, z + Math.sin((j / 8) * Math.PI * 2) * 1.9];
        fb.tri(rim(k + 1), rim(k), [x, y + 3.05, z], k % 2 ? paint : new THREE.Color(paint).multiplyScalar(0.88));
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.5;
        const [cu, cv] = [u + Math.cos(a) * 1.25, v + Math.sin(a) * 1.25];
        s.box(cu, cv, y, 0.5, 0.5, 0.45, k % 2 ? '#c8262c' : '#f7c51f');
        const [px, pz] = s.at(cu + Math.cos(a) * 0.35, cv + Math.sin(a) * 0.35);
        if (rng() < 0.7) crowd.push({ x: px, y: y + 0.1, z: pz, yaw: rng() * 6.3 });
      }
    }
  for (let i = 0; i < 26; i++) {
    const [x, z] = s.at(1.4 + rng() * (length - 2.8), i < 14 ? 1 + rng() * 0.8 : b0 + 0.8 + rng() * 5);
    if (ctx.drivableDist(x, z) > 4) crowd.push({ x, y, z, yaw: s.yaw });
  }
  for (const v of [1.2, 6.2, 11.2]) {
    if (v > b0 - 1.5) continue;
    for (let u = 0; u < length - 0.5; u += 2) {
      const sag = (t: number) => y + 4.1 - 0.7 * (1 - ((2 * (t % 8)) / 8 - 1) ** 2);
      s.beam(u, v, sag(u), u + 2, v, sag(u + 2 - 1e-6), 0.035, '#33302c');
      const [x, z] = s.at(u + 1, v);
      fb.box(x, sag(u + 1) - 0.26, z, 0, 0.18, 0.24, 0.18, '#fff0b8');
    }
    for (let u = 0; u <= length; u += 8) s.box(u, v, y, 0.1, 0.1, 4.1, '#33302c');
  }
}

/** A small round lamp. */
function globe(fb: FlatBuilder, x: number, y: number, z: number, r: number, colour: string) {
  const n = 6;
  const rings = [[0, -1], [0.8, -0.6], [1, 0], [0.8, 0.6], [0, 1]];
  const at = (i: number, k: number): V3 => [x + Math.cos((k / n) * Math.PI * 2) * r * rings[i][0], y + r * rings[i][1], z + Math.sin((k / n) * Math.PI * 2) * r * rings[i][0]];
  for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) fb.quad(at(i, k + 1), at(i, k), at(i + 1, k), at(i + 1, k + 1), colour);
}
