/**
 * The Puerto Rico track's own pieces (track 23): the island's flag, a race
 * control modelled on the Parque de Bombas (Ponce's old red and black fire
 * station), big PONCE letters, painted beach kiosks, mangroves, a rock
 * breakwater and sailing boats. Render only. The landmarks are called from
 * landmarks.ts, in the same frame: `u` runs along the front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const RED = '#d8232f';
const WHITE = '#f5f3ec';
const BLUE = '#1f5fc4';
const BLACK = '#1f1d1e';
const TURN = Math.PI * 2;

/** Puerto Rico's flag on tall poles, 12 m apart. */
function flags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.17, 0.17, 11.3, '#eceeef');
    const sway = 0.3 + hash2(k, 21) * 0.6;
    const [W, H] = [4.5, 3];
    const at = (a: number, h: number, off = 0) => s.p(u + 0.1 + a * W, a * sway + off, y + 7.6 + h * H);
    for (let i = 0; i < 5; i++) s.fb.quad(at(0, i / 5), at(1, i / 5), at(1, (i + 1) / 5), at(0, (i + 1) / 5), i % 2 ? WHITE : RED);
    for (const e of [-1, 1]) {
      s.fb.tri(at(0, 0, e * 0.04), at(0.577, 0.5, e * 0.04), at(0, 1, e * 0.04), BLUE);
      const tip = (i: number): V3 => {
        const r = i % 2 ? 0.075 : 0.19;
        const a = (i / 10) * TURN + Math.PI / 2;
        return at(0.19 + (Math.cos(a) * r * H) / W, 0.5 + Math.sin(a) * r, e * 0.08);
      };
      for (let i = 0; i < 10; i++) s.fb.tri(at(0.19, 0.5, e * 0.08), tip(i), tip(i + 1), WHITE);
    }
  }
}

/** Red and black boards down a wall from (u0, v0) to (u1, v1), standing just clear of it. */
function boards(s: Site, a: P, b: P, y: number, h: number, w: number) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / w));
  for (let k = 0; k < n; k++) {
    const q = (t: number, up: number): V3 => s.p(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, y + up);
    s.fb.quad(q(k / n, 0), q((k + 1) / n, 0), q((k + 1) / n, h), q(k / n, h), k % 2 ? RED : BLACK);
  }
}

/**
 * Race control, after the Parque de Bombas: a striped wooden hall with a great
 * fan window over the doors, between two taller eight-sided towers, and a row
 * of white battlements. Officials stand on the balcony.
 */
function parqueDeBombas(s: Site, length: number, depth: number, ground: Ground, crowd: CrowdSpot[]) {
  const g = ground(0, length);
  const y = g.hi + 0.5;
  const mid = length / 2;
  const R = length * 0.17;
  const HALL = 7;
  const TOWER = 9.4;
  s.box(mid, depth / 2, g.lo - 0.5, length + 2, depth + 3, y - g.lo + 0.5, '#d9d4c6');
  s.box(mid, depth / 2, y, length - 0.2, depth - 0.2, HALL, RED, '#a9a69c');
  const corners: P[] = [[0, 0], [length, 0], [length, depth], [0, depth]];
  corners.forEach((c, i) => boards(s, c, corners[(i + 1) % 4], y, HALL, 0.62));
  // White cornice and battlements.
  for (const v of [0, depth]) {
    s.box(mid, v, y + HALL - 0.1, length + 0.5, 0.5, 0.4, WHITE);
    for (let u = 0.6; u < length; u += 1.5) s.box(u, v, y + HALL + 0.3, 0.75, 0.3, 0.7, WHITE);
  }
  for (const u of [0, length]) s.box(u, depth / 2, y + HALL - 0.1, 0.5, depth, 0.4, WHITE);
  // The towers, with a tall arched window in each front face and a pointed roof.
  for (const uc of [R + 0.4, length - R - 0.4]) {
    const vc = 0.6;
    const rim = (k: number, r = R): P => [uc + Math.cos(((k + 0.5) / 8) * TURN) * r, vc + Math.sin(((k + 0.5) / 8) * TURN) * r];
    for (let k = 0; k < 8; k++) {
      const [a, b] = [rim(k), rim(k + 1)];
      boards(s, a, b, y - 0.4, TOWER, 0.6);
      const [o0, o1] = [rim(k, R + 0.35), rim(k + 1, R + 0.35)];
      s.fb.quad(s.p(...o0, y + TOWER - 0.5), s.p(...o1, y + TOWER - 0.5), s.p(...o1, y + TOWER), s.p(...o0, y + TOWER), WHITE);
      s.fb.tri(s.p(...o0, y + TOWER), s.p(...o1, y + TOWER), s.p(uc, vc, y + TOWER + 2.6), k % 2 ? '#b6bcc0' : '#a7aeb3');
      // Window on each face that looks out from the hall.
      const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (m[1] > vc + 1) continue;
      const out: P = [(m[0] - uc) / R, (m[1] - vc) / R];
      const t: P = [(b[0] - a[0]) * 0.24, (b[1] - a[1]) * 0.24];
      const pane = (grow: number, off: number, c: string) => {
        const q = (e: number, h: number): V3 => s.p(m[0] + t[0] * e * grow + out[0] * off, m[1] + t[1] * e * grow + out[1] * off, y + h);
        s.fb.quad(q(-1, 1.2 - grow * 0.2), q(1, 1.2 - grow * 0.2), q(1, 5.4), q(-1, 5.4), c);
        for (let i = 0; i < 6; i++) {
          const arc = (j: number) => q(Math.cos((j / 6) * Math.PI), 5.4 + Math.sin((j / 6) * Math.PI) * 0.95 * grow);
          s.fb.tri(q(0, 5.4), arc(i), arc(i + 1), c);
        }
      };
      pane(1.4, 0.06, WHITE);
      pane(1, 0.12, '#5a7485');
    }
    s.box(uc, vc, y + TOWER + 2.4, 0.09, 0.09, 1.6, WHITE);
  }
  // Between them: doors, a balcony, and the fan window above.
  const [cu, w] = [mid, length * 0.15];
  const face = (u: number, h: number, off: number): V3 => s.p(u, -off, y + h);
  for (const [grow, off, c] of [[1.12, 0.08, WHITE], [1, 0.14, '#5a7485']] as [number, number, string][]) {
    s.fb.quad(face(cu - w * grow, 0, off), face(cu + w * grow, 0, off), face(cu + w * grow, 3.7, off), face(cu - w * grow, 3.7, off), c);
    for (let i = 0; i < 12; i++) {
      const arc = (j: number) => face(cu + Math.cos((j / 12) * Math.PI) * w * grow, 3.7 + Math.sin((j / 12) * Math.PI) * w * 0.85 * grow, off);
      s.fb.tri(face(cu, 3.7, off), arc(i), arc(i + 1), c);
    }
  }
  for (const e of [-0.5, 0, 0.5]) s.box(cu + e * w * 1.3, -0.2, y, 0.14, 0.12, 3.7, WHITE);
  for (let i = 1; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    s.beam(cu, -0.2, y + 3.7, cu + Math.cos(a) * w, -0.2, y + 3.7 + Math.sin(a) * w * 0.85, 0.12, WHITE);
  }
  s.box(cu, -1, y + 3.2, w * 2.3, 2, 0.28, WHITE);
  s.box(cu, -1.95, y + 3.48, w * 2.3, 0.1, 0.85, RED, WHITE);
  for (const e of [-1, 1]) s.box(cu + e * w * 1.08, -1.9, y - 0.4, 0.22, 0.22, 3.7, WHITE);
  for (let u = cu - w + 0.5; u < cu + w - 0.3; u += 0.95) {
    const [x, z] = s.at(u, -1.2);
    crowd.push({ x, y: y + 3.48, z, yaw: s.yaw });
  }
}

/** Letters `length` m from end to end, each in a colour of its own, on both faces of a white board. */
function letters(s: Site, length: number, ctx: LandmarkContext) {
  const GLYPHS = ['##.,#.#,##.,#..,#..', '###,#.#,#.#,#.#,###', '#...#,##..#,#.#.#,#..##,#...#', '###,#..,#..,#..,###', '###,#..,##.,#..,###'];
  const COLOURS = [RED, '#f2b21d', BLUE, '#1c9c8c', '#e8622a'];
  const widths = GLYPHS.map((g) => g.indexOf(','));
  const GAP = 0.8; // cells between letters
  const cell = length / (widths.reduce((a, b) => a + b, 0) + GAP * GLYPHS.length);
  const y = ctx.groundAt(...s.at(length / 2, 0.6));
  s.box(length / 2, 0.6, y - 0.6, length + 1, 2.8, 1.1, WHITE);
  s.box(length / 2, 0.6, y + 0.5, length + 0.4, 0.5, cell * 5 + 0.6, WHITE);
  GLYPHS.forEach((glyph, k) =>
    glyph.split(',').forEach((row, r) =>
      [...row].forEach((c, i) => {
        if (c !== '#') return;
        const u = (widths.slice(0, k).reduce((a, b) => a + b + GAP, GAP / 2) + i + 0.5) * cell;
        s.box(length - u, 0, y + 0.8 + (4 - r) * cell, cell, 0.6, cell, COLOURS[k]);
        s.box(u, 1.2, y + 0.8 + (4 - r) * cell, cell, 0.6, cell, COLOURS[k]);
      }),
    ),
  );
}

/** Wooden food and drink kiosks in bright colours under tin roofs, one every 9 m, with people at the counters. */
function kiosks(s: Site, length: number, depth: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const PAINT = [['#f2b21d', '#1c9c8c'], ['#1c9c8c', '#f6e9c8'], ['#e8622a', '#2f6fc2'], ['#e86f9a', '#f6e9c8'], ['#2f6fc2', '#f2b21d'], ['#7fb83e', '#e8622a']];
  for (let u = 4, k = 0; u < length - 3; u += 9, k++) {
    const [wall, trim] = PAINT[k % PAINT.length];
    const y = ctx.groundAt(...s.at(u, depth / 2)) + 0.25;
    s.box(u, depth / 2, y - 0.7, 6.6, depth, 0.75, '#b08d62');
    s.box(u, depth / 2 + 0.6, y, 6, depth - 1.6, 2.9, wall);
    // The hatch, its counter and its striped awning.
    s.box(u, 1.32, y + 1.05, 4.2, 0.1, 1.3, '#2b2a2c');
    s.box(u, 1.05, y + 0.95, 4.6, 0.6, 0.12, trim);
    for (let i = 0; i < 8; i++) s.fb.quad(s.p(u - 2.6 + i * 0.65, 1.3, y + 2.75), s.p(u - 1.95 + i * 0.65, 1.3, y + 2.75), s.p(u - 1.95 + i * 0.65, -0.3, y + 2.2), s.p(u - 2.6 + i * 0.65, -0.3, y + 2.2), i % 2 ? WHITE : trim);
    // A tin roof, higher at the front.
    const [r0, r1] = [y + 3.45, y + 2.9];
    s.fb.quad(s.p(u - 3.5, 0.6, r0), s.p(u + 3.5, 0.6, r0), s.p(u + 3.5, depth + 0.5, r1), s.p(u - 3.5, depth + 0.5, r1), k % 2 ? '#b9c0c2' : '#c86a4a');
    s.box(u, 1.36, y + 2.85, 5, 0.12, 0.6, trim);
    for (let i = 0; i < 4; i++) {
      if (rng() < 0.3) continue;
      const [x, z] = s.at(u - 1.8 + i * 1.2 + rng() * 0.4, -0.4 - rng() * 1.8);
      crowd.push({ x, y: ctx.groundAt(x, z), z, yaw: s.yaw + Math.PI + (rng() - 0.5) });
    }
  }
}

/** Mangroves `height` m tall: low dark crowns on a cage of roots, at the edge of the water and in it. */
function mangroves(group: THREE.Group, points: P[], height: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TURN;
    fb.wall(Math.cos(a) * 1.7, Math.sin(a) * 1.7, -2, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 1.6, 0.16, 0.16, '#6d5a47', '#7c6853', 0);
  }
  const crown = (cx: number, cy: number, cz: number, r: number, h: number, c: string) => {
    const N = 7;
    const ring = (k: number, f: number, y: number): V3 => [cx + Math.cos(((k % N) / N) * TURN) * r * f * (0.85 + hash2(k % N, cx * 7 + 3) * 0.3), cy + y * h, cz + Math.sin(((k % N) / N) * TURN) * r * f];
    for (let k = 0; k < N; k++) {
      const shade = new THREE.Color(c).offsetHSL(0, 0, (hash2(k, cz * 5 + 1) - 0.5) * 0.06);
      fb.tri(ring(k + 1, 0.55, 0), ring(k, 0.55, 0), [cx, cy - 0.1, cz], shade);
      fb.quad(ring(k + 1, 0.55, 0), ring(k, 0.55, 0), ring(k, 1, 0.42), ring(k + 1, 1, 0.42), shade);
      fb.tri(ring(k, 1, 0.42), ring(k + 1, 1, 0.42), [cx, cy + h, cz], shade);
    }
  };
  crown(0, 1.1, 0, 2.7, 3.4, '#3f6e3c');
  crown(2.1, 0.8, 1, 1.9, 2.4, '#4c7f42');
  crown(-1.6, 0.9, -1.5, 2, 2.6, '#37633a');
  const inst = new THREE.InstancedMesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }), points.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  points.forEach(([x, z], i) => {
    const k = (height / 4.5) * (0.75 + hash2(i, 31) * 0.55);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(i, 32) * TURN);
    m4.compose(new THREE.Vector3(x, ctx.groundAt(x, z), z), q, new THREE.Vector3(k, k, k));
    inst.setMatrixAt(i, m4);
  });
  inst.name = 'Mangroves';
  inst.castShadow = true;
  group.add(inst);
}

/** Boulders piled in a line out into the sea, `width` m wide, all as high as where it leaves the land. */
function breakwater(fb: FlatBuilder, points: P[], width: number, ctx: LandmarkContext) {
  const top = ctx.groundAt(...points[0]);
  for (let i = 0, n = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < d; s += 1.5)
      for (const o of [-0.42, 0, 0.42]) {
        n++;
        const [x, z] = [a[0] + ((b[0] - a[0]) * s) / d - ((b[1] - a[1]) / d) * o * width, a[1] + ((b[1] - a[1]) * s) / d + ((b[0] - a[0]) / d) * o * width];
        const r = 1.5 + hash2(n, 3) * 1.2;
        fb.box(x, top - 3, z, hash2(n, 4) * 3, r, 2.9 + hash2(n, 5) * 0.8 - Math.abs(o) * 1.6, r, new THREE.Color('#9b958a').offsetHSL(0, 0, (hash2(n, 6) - 0.5) * 0.12));
      }
  }
}

/** A small yacht at anchor with its sail up. */
export function sailboat(fb: FlatBuilder, x: number, z: number, yaw: number, level: number) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const p = (a: number, b: number, y: number): V3 => [x + a * s + b * c, level + y, z + a * c - b * s];
  const deck: P[] = [[5, 0], [2.5, 1.2], [-3.6, 1.1], [-3.6, -1.1], [2.5, -1.2]];
  deck.forEach((q, i) => {
    const r = deck[(i + 1) % deck.length];
    fb.quad(p(q[0] * 0.86, q[1] * 0.6, -0.4), p(r[0] * 0.86, r[1] * 0.6, -0.4), p(...r, 1.05), p(...q, 1.05), i % 2 ? '#f3f3ef' : '#e6e8e8');
    fb.tri(p(...q, 1.05), p(...r, 1.05), p(0, 0, 1.05), '#c9a878');
  });
  fb.box(...p(-0.8, 0, 1), yaw, 1.4, 0.6, 2.6, WHITE);
  fb.box(...p(0.8, 0, 1), yaw, 0.12, 10, 0.12, '#dfe2e3');
  fb.tri(p(0.6, 0, 2.1), p(-3.6, 0.5, 2.1), p(0.7, 0, 10.6), '#fbfaf5');
  fb.tri(p(1.1, 0, 2), p(4.6, 0.3, 1.5), p(0.9, 0, 9.4), hash2(Math.round(x), Math.round(z)) > 0.5 ? RED : '#f4f1e6');
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function puertoricoLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'puertorico-flags') flags(s, l.length, ctx);
    else if (l.style === 'parque-de-bombas') parqueDeBombas(s, l.length, depth, ground, crowd);
    else if (l.style === 'ponce-letters') letters(s, l.length, ctx);
    else if (l.style === 'beach-kiosks') kiosks(s, l.length, depth, ctx, crowd, rng);
    else if (l.style === 'mangroves') mangroves(group, l.points ?? [], l.length, ctx);
    else if (l.style === 'breakwater') breakwater(s.fb, l.points ?? [], l.length, ctx);
    else return false;
    return true;
  };
}
