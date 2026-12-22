/**
 * The Mexico track's own pieces (track 16): a stadium with painted seats, a
 * stepped pyramid, cut-paper banners (papel picado) over the road, a giant flag,
 * a painted sugar skull, marigolds, agaves, cardón cactuses and a smoking volcano
 * on the horizon. Render only. The pyramid is made up for the game, after the
 * stepped temples of central Mexico; it is not a copy of a real one. Called from
 * landmarks.ts, in the same frame: `u` runs along the front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const PINK = '#e0218a';
const ORANGE = '#f28c1b';
const YELLOW = '#f7b71d';
const TEAL = '#12a5a0';
const PURPLE = '#7a3fa0';
const WHITE = '#fbf3e4';
const FIESTA = [PINK, YELLOW, TEAL, ORANGE, PURPLE, '#3c9a3f'];
const TURN = Math.PI * 2;

/** A steep block of the stadium: seats in big painted shapes, a packed crowd, coloured fins behind and an optional roof. */
function estadio(s: Site, length: number, tiers: number, roof: boolean, ground: Ground, crowd: CrowdSpot[], rng: () => number) {
  const [pitch, rise] = [0.95, 0.62];
  const depth = tiers * pitch;
  const g = ground(0, length, 0, depth + 2);
  const front = g.hi + 1.9;
  const bays = Math.max(1, Math.round(length / 6));
  const bay = length / bays;
  for (let t = 0; t < tiers; t++) {
    const y = front + t * rise;
    for (let k = 0; k < bays; k++) {
      // Zigzags of colour along the stand, as on a woven blanket.
      const zig = Math.abs((k % 6) - 3);
      const colour = [PINK, YELLOW, TEAL, ORANGE][Math.floor((t + zig * 2) / 4) % 4];
      s.box((k + 0.5) * bay, (t + 0.5) * pitch, y - 0.7, bay, pitch, 0.7, '#b9b2a6', colour);
    }
    for (let u = 0.5; u < length - 0.3; u += 0.64) {
      if (u % 15 < 1.2 || rng() < 0.22) continue;
      const [x, z] = s.at(u, t * pitch + 0.5);
      crowd.push({ x, y, z, yaw: s.yaw });
    }
  }
  const top = front + tiers * rise;
  s.box(length / 2, -0.1, g.lo - 0.5, length, 0.3, front - g.lo + 1, WHITE);
  for (let k = 0; k < bays; k++) s.box((k + 0.5) * bay, -0.3, front - 1.1, bay - 0.5, 0.1, 0.9, FIESTA[k % FIESTA.length]);
  // Solid ends, a back wall, and a fin of a different colour every few metres.
  for (const u of [0.15, length - 0.15]) for (let t = 0; t < tiers; t += 2) s.box(u, (t + 1) * pitch, g.lo - 0.5, 0.3, pitch * 2, front + t * rise - g.lo + 0.5, '#d8cfc0');
  s.box(length / 2, depth + 0.3, g.lo - 0.5, length, 0.6, top - g.lo + 1.7, '#d8cfc0');
  for (let k = 0; k <= bays; k++) s.box(k * bay, depth + 1.3, g.lo - 0.5, 0.5, 2, top - g.lo + (roof ? 5.5 : 2.6), FIESTA[k % FIESTA.length]);
  if (!roof) return;
  // A scalloped white roof reaching out over the seats.
  const [v0, v1, y0, y1] = [depth * 0.18, depth + 2.4, top + 5.4, top + 4.4];
  for (let k = 0; k < bays; k++) {
    const [a, m, b] = [k * bay, (k + 0.5) * bay, (k + 1) * bay];
    const c = k % 2 ? '#ffffff' : '#f2ede4';
    s.fb.quad(s.p(a, v0, y0), s.p(m, v0, y0 + 1.3), s.p(m, v1, y1 + 0.9), s.p(a, v1, y1), c);
    s.fb.quad(s.p(m, v0, y0 + 1.3), s.p(b, v0, y0), s.p(b, v1, y1), s.p(m, v1, y1 + 0.9), c);
    s.fb.quad(s.p(a, v0, y0 - 0.6), s.p(m, v0, y0 + 0.5), s.p(m, v0, y0 + 1.3), s.p(a, v0, y0), FIESTA[k % FIESTA.length]);
    s.fb.quad(s.p(m, v0, y0 + 0.5), s.p(b, v0, y0 - 0.6), s.p(b, v0, y0), s.p(m, v0, y0 + 1.3), FIESTA[k % FIESTA.length]);
  }
}

/** A stepped pyramid with a staircase up every side and a painted temple on top. */
function stepPyramid(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length, 0, depth);
  const TIERS = 8;
  const RISE = 3.2;
  const INSET = Math.min(length, depth) * 0.045;
  const stone = ['#cdb089', '#c4a67f', '#d4b993'];
  const y0 = g.hi + 0.2;
  s.box(length / 2, depth / 2, g.lo - 1.5, length + 2, depth + 2, y0 - g.lo + 1.5, '#b99c76', '#d9c3a0');
  for (let k = 0; k < TIERS; k++) {
    const i = k * INSET;
    const y = y0 + k * RISE;
    // A sloping foot, then an upright panel framed in pale stone with red insets.
    const ring = (inset: number, h: number): V3[] => [s.p(inset, inset, h), s.p(length - inset, inset, h), s.p(length - inset, depth - inset, h), s.p(inset, depth - inset, h)];
    const [lo, hi] = [ring(i, y), ring(i + 1.1, y + 1.5)];
    for (let q = 0; q < 4; q++) s.fb.quad(lo[q], lo[(q + 1) % 4], hi[(q + 1) % 4], hi[q], stone[(k + q) % 3]);
    s.box(length / 2, depth / 2, y + 1.5, length - 2 * i - 1.4, depth - 2 * i - 1.4, RISE - 1.5, '#e2cba6', '#d9c3a0');
    const panels = (len: number, put: (o: number, w: number) => void) => {
      const n = Math.max(2, Math.round(len / 5));
      for (let j = 0; j < n; j++) put(((j + 0.5) / n) * len, len / n - 1.1);
    };
    const [a, b] = [i + 0.7, length - 2 * i - 1.4];
    panels(b, (o, w) => [a - 0.05, depth - a + 0.05].forEach((v) => s.box(a + o, v, y + 1.9, w, 0.12, 0.9, '#a83a2a')));
    panels(depth - 2 * i - 1.4, (o, w) => [a - 0.05, length - a + 0.05].forEach((u) => s.box(u, a + o, y + 1.9, 0.12, w, 0.9, '#a83a2a')));
  }
  const top = y0 + TIERS * RISE;
  // Stairs: from a little outside the foot to the edge of the top platform.
  const reach = (TIERS - 1) * INSET + 1.2;
  const steps = 32;
  const sides: { o: P; a: P; i: P; w: number }[] = [
    { o: [length / 2, 0], a: [1, 0], i: [0, 1], w: 13 },
    { o: [length / 2, depth], a: [1, 0], i: [0, -1], w: 13 },
    { o: [0, depth / 2], a: [0, 1], i: [1, 0], w: 10 },
    { o: [length, depth / 2], a: [0, 1], i: [-1, 0], w: 10 },
  ];
  for (const { o, a, i, w } of sides) {
    const at = (across: number, inward: number): P => [o[0] + a[0] * across + i[0] * inward, o[1] + a[1] * across + i[1] * inward];
    for (let k = 0; k < steps; k++) {
      const [d0, d1] = [-2.5 + ((reach + 2.5) * k) / steps, reach + 0.5];
      const [u, v] = at(0, (d0 + d1) / 2);
      const h = (top - y0) / steps;
      s.box(u, v, y0 + k * h, a[0] ? w : d1 - d0, a[0] ? d1 - d0 : w, h, k % 2 ? '#e9d6b4' : '#dcc59f');
    }
    for (const e of [-1, 1]) {
      const [p, q] = [at(e * (w / 2 + 0.5), -2.8), at(e * (w / 2 + 0.5), reach)];
      s.beam(p[0], p[1], y0 - 0.4, q[0], q[1], top - 0.4, 1.2, '#b3523a');
      s.box(p[0], p[1], y0, 1.8, 1.8, 1.8, TEAL, WHITE);
    }
  }
  // The temple: red walls, dark doorways, a tall roof with a comb.
  const [um, vm] = [length / 2, depth / 2];
  const inner = (TIERS - 1) * INSET + 4.5;
  const [w, d] = [length - 2 * inner, Math.max(7, depth - 2 * inner)];
  s.box(um, vm, top, w, d, 5, '#b8402c', '#a5371f');
  for (const o of [-0.3, 0, 0.3]) for (const v of [vm - d / 2 - 0.05, vm + d / 2 + 0.05]) s.box(um + o * w, v, top, w * 0.13, 0.2, 3.4, '#3a211b');
  for (const u of [um - w / 2 - 0.05, um + w / 2 + 0.05]) s.box(u, vm, top, 0.2, d * 0.3, 3.4, '#3a211b');
  s.box(um, vm, top + 5, w + 1.6, d + 1.6, 0.7, WHITE);
  s.box(um, vm, top + 5.7, w - 1, d - 1, 2.4, '#c9542f', '#a5371f');
  for (let k = 0; k < 9; k++) s.box(um + ((k - 4) / 9) * w, vm - d / 2 - 0.1, top + 6.2, (w / 9) * 0.6, 1, 1.2, k % 2 ? YELLOW : TEAL);
  for (let k = 0; k < 7; k++) s.box(um + ((k - 3) / 7) * w * 0.8, vm, top + 8.1, (w / 7) * 0.5, 1.2, 1.4 + (k % 2) * 0.9, k % 2 ? YELLOW : '#e2cba6');
}

/** Rows of cut-paper banners on strings between two poles, over the road. */
function papelPicado(s: Site, length: number, ctx: LandmarkContext) {
  const g = [0, length].map((u) => ctx.groundAt(...s.at(u, 0)));
  const y = Math.max(...g) + 9.2;
  for (const [i, u] of [0, length].entries()) {
    s.box(u, 0, g[i] - 0.6, 0.3, 0.3, y - g[i] + 1.4, i ? TEAL : PINK);
    s.box(u, 0, y + 0.8, 0.7, 0.7, 0.7, YELLOW);
  }
  for (const [row, v] of [-2.4, 0, 2.4].entries()) {
    const n = Math.round(length / 1.35);
    const at = (t: number, drop = 0): V3 => s.p(t * length, v * Math.min(1, 4 * t * (1 - t) * 2), y - 5.6 * t * (1 - t) - drop);
    for (let k = 0; k < n; k++) {
      const [a, b] = [(k + 0.07) / n, (k + 0.93) / n];
      const m = (a + b) / 2;
      const colour = FIESTA[(k + row * 2) % FIESTA.length];
      // A sheet with a hole cut in it and a pointed lower edge.
      const q = (f: number, h: number) => at(a + (b - a) * f, h);
      s.fb.quad(q(0, 0), q(1, 0), q(1, 0.32), q(0, 0.32), colour);
      s.fb.quad(q(0, 0.32), q(0.3, 0.32), q(0.3, 0.62), q(0, 0.62), colour);
      s.fb.quad(q(0.7, 0.32), q(1, 0.32), q(1, 0.62), q(0.7, 0.62), colour);
      s.fb.quad(q(0, 0.62), q(1, 0.62), q(1, 0.85), q(0, 0.85), colour);
      s.fb.tri(q(0, 0.85), at(m, 0.85), q(0.25, 1.15), colour);
      s.fb.tri(at(m, 0.85), q(1, 0.85), q(0.75, 1.15), colour);
    }
  }
}

/** The colours of the flag: green, white and red, with a simple eagle over a wreath. */
function flagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 292];
  const g = c.getContext('2d')!;
  ['#006847', '#ffffff', '#ce1126'].forEach((colour, i) => {
    g.fillStyle = colour;
    g.fillRect((i * 512) / 3, 0, 512 / 3 + 1, 292);
  });
  g.translate(256, 146);
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.strokeStyle = '#2f7d3b';
  g.beginPath();
  g.arc(0, 0, 50, 0.25, Math.PI - 0.25);
  g.stroke();
  g.fillStyle = '#7a4a21';
  const shape = (pts: P[]) => {
    g.beginPath();
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.fill();
  };
  shape([[-8, 26], [-14, -4], [-46, -36], [-40, -6], [-26, 14], [-10, 30]]);
  shape([[-12, 26], [-14, -14], [0, -40], [14, -30], [12, 10], [20, 34]]);
  shape([[10, 20], [12, -12], [38, -30], [36, 0], [22, 18]]);
  g.fillStyle = '#e2a81c';
  shape([[12, -34], [26, -28], [12, -24]]);
  g.fillStyle = '#4f9a4a';
  shape([[-14, 44], [-20, 28], [20, 28], [14, 44]]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** One enormous flag on a tall pole, `height` m, its cloth rolling in the wind. */
function giantFlag(group: THREE.Group, s: Site, height: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(0, 0));
  for (let k = 0; k < 4; k++) s.box(0, 0, y - 0.5 + (k * height) / 4, 0.9 - k * 0.16, 0.9 - k * 0.16, height / 4 + 0.5, '#eef0f1');
  s.box(0, 0, y - 0.5, 5, 5, 1.1, '#d8cfc0', WHITE);
  const [w, h] = [height * 0.5, height * 0.285];
  const geo = new THREE.PlaneGeometry(w, h, 20, 4);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const f = pos.getX(i) / w + 0.5;
    const down = 0.5 - pos.getY(i) / h;
    const [x, z] = s.at(0.3 + f * w * 0.96, Math.sin(f * 7.5 - down * 0.9) * 1.7 * f);
    pos.setXYZ(i, x, y + height - down * h - f * f * h * 0.18, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.9 }));
  flag.name = 'GiantFlag';
  flag.castShadow = true;
  group.add(flag);
}

/** A sugar skull `size` m tall, painted with flowers, looking out over the front. */
function calavera(s: Site, size: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(size / 2, size / 2));
  const [cu, cv, cy] = [size / 2, size / 2, y + size * 0.62];
  const [ru, rv, ry] = [size * 0.46, size * 0.5, size * 0.42];
  const N = 16;
  const at = (i: number, j: number): V3 => {
    const [a, b] = [(i / N) * TURN, (j / 10) * Math.PI];
    return s.p(cu + Math.sin(b) * Math.cos(a) * ru, cv + Math.sin(b) * Math.sin(a) * rv, cy + Math.cos(b) * ry);
  };
  for (let i = 0; i < N; i++) for (let j = 0; j < 10; j++) s.fb.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), (i + j) % 2 ? '#fffdf7' : '#f4efe6');
  /** How far forward the face is at (du, dy) from the middle. */
  const face = (du: number, dy: number, out = 0.12) => cv - rv * Math.sqrt(Math.max(0.05, 1 - (du / ru) ** 2 - (dy / ry) ** 2)) - out;
  const disc = (du: number, dy: number, r: number, colour: string, out: number, petals = 0) => {
    const n = petals ? petals * 4 : 14;
    const rim = (k: number): V3 => {
      const q = r * (petals ? 0.78 + 0.22 * Math.cos((k / n) * TURN * petals) : 1);
      const [a, b] = [du + Math.cos((k / n) * TURN) * q, dy + Math.sin((k / n) * TURN) * q];
      return s.p(cu + a, face(a, b, out), cy + b);
    };
    const mid = s.p(cu + du, face(du, dy, out), cy + dy);
    for (let k = 0; k < n; k++) s.fb.tri(mid, rim(k), rim(k + 1), colour);
  };
  for (const e of [-1, 1]) {
    disc(e * size * 0.18, -size * 0.02, size * 0.155, e < 0 ? PINK : TEAL, 0.12, 9);
    disc(e * size * 0.18, -size * 0.02, size * 0.1, '#221a24', 0.24);
    disc(e * size * 0.18, -size * 0.02, size * 0.035, YELLOW, 0.36, 5);
    disc(e * size * 0.31, -size * 0.19, size * 0.05, ORANGE, 0.14, 6);
    disc(e * size * 0.14, size * 0.27, size * 0.045, PURPLE, 0.14, 6);
  }
  disc(0, size * 0.21, size * 0.1, ORANGE, 0.14, 8);
  disc(0, size * 0.21, size * 0.04, YELLOW, 0.26);
  for (const e of [-1, 1]) disc(e * size * 0.028, -size * 0.16, size * 0.034, '#221a24', 0.16);
  // Jaw and teeth.
  s.box(cu, cv - rv * 0.28, y - 0.4, size * 0.5, size * 0.62, size * 0.34, '#f4efe6', '#fffdf7');
  const v = cv - rv * 0.28 - size * 0.31;
  s.box(cu, v - 0.06, y + size * 0.13, size * 0.44, 0.12, size * 0.13, '#221a24');
  for (let k = -3; k <= 3; k++) for (const h of [0.135, 0.2]) s.box(cu + k * size * 0.062, v - 0.14, y + size * h, size * 0.05, 0.12, size * 0.055, WHITE);
  for (let k = -2; k <= 2; k++) s.box(cu + k * size * 0.09, v - 0.08, y + size * 0.03, size * 0.05, 0.14, size * 0.05, FIESTA[k + 2]);
}

/** Round beds of marigolds, `r` m across. */
function marigolds(fb: FlatBuilder, points: P[], r: number, ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    for (let k = 0; k < 26; k++) {
      const [a, d] = [k * 2.4, Math.sqrt((k + 0.5) / 26) * (r / 2)];
      const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      const w = 0.42 + hash2(i, k) * 0.2;
      fb.box(px, ctx.groundAt(px, pz) - 0.2, pz, a, w, 0.6 + hash2(k, i) * 0.25, w, '#4e7a35', k % 3 ? '#f58a12' : '#f9b21a');
    }
  });
}

/** Blue-green agaves: a rosette of thick, pointed leaves. */
function agaves(fb: FlatBuilder, points: P[], size: number, ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    const y = ctx.groundAt(x, z) - 0.05;
    const r = size * (0.8 + hash2(i, 71) * 0.4);
    for (let k = 0; k < 15; k++) {
      const a = k * 2.4 + i;
      const up = 0.35 + (k / 15) * 0.85;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const tip: V3 = [x + c * r * Math.cos(up) * 0.75, y + r * Math.sin(up) * 0.8, z + d * r * Math.cos(up) * 0.75];
      const [bx, bz] = [x + c * r * 0.25, z + d * r * 0.25];
      const w = r * 0.13;
      const colour = k % 2 ? '#6f9a8c' : '#83ab98';
      fb.tri([bx - d * w, y + r * 0.15, bz + c * w], [bx + d * w, y + r * 0.15, bz - c * w], tip, colour);
      fb.quad([x, y, z], [bx - d * w, y + r * 0.15, bz + c * w], [bx + d * w, y + r * 0.15, bz - c * w], [x, y, z], '#587f73');
    }
  });
}

/** Cardón cactuses about `height` m tall: a trunk and a few upright arms. */
function cardons(fb: FlatBuilder, points: P[], height: number, ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    const y = ctx.groundAt(x, z) - 0.3;
    const h = height * (0.7 + hash2(i, 51) * 0.5);
    const turn = hash2(i, 52) * TURN;
    const [a, b] = ['#4f7a45', '#5d8a50'];
    fb.box(x, y, z, turn, 0.75, h, 0.75, a, b);
    fb.box(x, y, z, turn + 0.785, 0.7, h - 0.12, 0.7, b);
    const arms = 2 + Math.floor(hash2(i, 53) * 3);
    for (let k = 0; k < arms; k++) {
      const q = turn + (k / arms) * TURN;
      const out = 0.9 + hash2(i, 54 + k) * 0.4;
      const from = h * (0.28 + hash2(i, 60 + k) * 0.2);
      const [ax, az] = [x + Math.sin(q) * out, z + Math.cos(q) * out];
      fb.box((x + ax) / 2, y + from, (z + az) / 2, q, 0.45, 0.5, out, a);
      fb.box(ax, y + from, az, q, 0.55, h * (0.35 + hash2(i, 66 + k) * 0.2), 0.55, k % 2 ? a : b, b);
    }
  });
}

/** A snow-capped volcano `distance` m away, with a plume of smoke. It carries its own haze, as the other mountains do. */
function volcano(group: THREE.Group, s: Site, distance: number) {
  const fb = new FlatBuilder();
  const [H, R, N] = [620, 1150, 34];
  const profile: P[] = [[1, 0], [0.74, 0.14], [0.5, 0.36], [0.3, 0.62], [0.16, 0.86], [0.085, 1], [0.05, 0.96]];
  const at = (k: number, r: number): V3 => {
    const a = ((k % N) / N) * TURN;
    const [f, h] = profile[r];
    const q = R * f * (0.93 + hash2(k % N, 5) * 0.14);
    return s.p(distance + Math.cos(a) * q, Math.sin(a) * q, -40 + h * H * (1 + (hash2(k % N, r + 9) - 0.5) * 0.05 * (r > 0 ? 1 : 0)));
  };
  const haze = ['#a7bfcb', '#93abb9', '#8097a7', '#8b9aa6', '#eef2f6', '#c9d2da'];
  for (let k = 0; k < N; k++)
    for (let r = 0; r + 1 < profile.length; r++) {
      const snow = r === 3 && hash2(k, 21) > 0.45;
      const c = new THREE.Color(snow ? '#e6ecf1' : haze[r]).offsetHSL(0, 0, (hash2(k, r + 30) - 0.5) * 0.035);
      fb.quad(at(k, r), at(k + 1, r), at(k + 1, r + 1), at(k, r + 1), c);
    }
  // Smoke leaning away with the wind.
  for (let i = 0; i < 9; i++) {
    const [u, v, y, r] = [distance + 12 * i, 34 * i + i * i * 9, H - 30 + i * 46, 34 + i * 13];
    const n = 8;
    const ball = (k: number, j: number): V3 => {
      const [a, b] = [(k / n) * TURN, (j / 5) * Math.PI];
      const q = r * (0.9 + hash2(k % n, i * 7 + j) * 0.25);
      return s.p(u + Math.sin(b) * Math.cos(a) * q, v + Math.sin(b) * Math.sin(a) * q * 1.3, y + Math.cos(b) * q * 0.8);
    };
    for (let k = 0; k < n; k++) for (let j = 0; j < 5; j++) fb.quad(ball(k, j), ball(k + 1, j), ball(k + 1, j + 1), ball(k, j + 1), new THREE.Color('#dfe5ea').offsetHSL(0, 0, -0.03 * (j / 5)));
  }
  const m = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, fog: false, side: THREE.DoubleSide, emissive: '#9fb4c2', emissiveIntensity: 0.18 }));
  m.name = 'Volcano';
  group.add(m);
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function mexicoLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  return (l: { style: string; length: number; tiers?: number; roof?: boolean; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'estadio') estadio(s, l.length, l.tiers ?? 14, l.roof ?? false, ground, crowd, rng);
    else if (l.style === 'step-pyramid') stepPyramid(s, l.length, depth, ground);
    else if (l.style === 'papel-picado') papelPicado(s, l.length, ctx);
    else if (l.style === 'mexico-flag') giantFlag(group, s, l.length, ctx);
    else if (l.style === 'calavera') calavera(s, l.length, ctx);
    else if (l.style === 'marigolds') marigolds(s.fb, l.points ?? [], l.length, ctx);
    else if (l.style === 'agaves') agaves(s.fb, l.points ?? [], l.length, ctx);
    else if (l.style === 'cardons') cardons(s.fb, l.points ?? [], l.length, ctx);
    else if (l.style === 'volcano') volcano(group, s, l.length);
    else return false;
    return true;
  };
}
