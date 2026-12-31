/**
 * Pikes Peak, Colorado (track 27): what stands on the summit and what lies
 * below it. The Summit House, the cog railway with its red train, the finish
 * arch of the hill climb, the summit sign, red granite boulders, marmots and
 * bighorn sheep, and the sea of cloud under the drop. Render only.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { LandmarkContext, Site } from './landmarks';

type V3 = [number, number, number];
type P = [number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const GRANITE = ['#b0623f', '#c47a50', '#a85a3a', '#d08a60', '#9c5234', '#bd7048'];
const pick = <T>(list: T[], a: number, b: number): T => list[Math.floor(hash2(a, b) * list.length) % list.length];
function bar(fb: FlatBuilder, a: V3, b: V3, t: number, colour: THREE.ColorRepresentation) {
  fb.wall(a[0], a[2], a[1], b[0], b[2], b[1], t, t, colour, colour, 0);
}
/** An animal's own frame: boxes placed `along` its back and `across` it. */
function creature(fb: FlatBuilder, x: number, y: number, z: number, yaw: number, scale: number) {
  const at = (along: number, across: number, h: number): V3 => [x + (Math.sin(yaw) * along + Math.cos(yaw) * across) * scale, y + h * scale, z + (Math.cos(yaw) * along - Math.sin(yaw) * across) * scale];
  const box = (along: number, across: number, h: number, w: number, tall: number, d: number, colour: string) => {
    const [px, py, pz] = at(along, across, h);
    fb.box(px, py, pz, yaw, w * scale, tall * scale, d * scale, colour);
  };
  return { at, box };
}

/**
 * The sea of cloud below the summit: flat-bottomed heaps of white out to
 * `reach` metres, their tops about `level`. None where the mountain stands.
 * It is its own unlit mesh, so the clouds stay white in the mountain's shade.
 */
function cloudSea(group: THREE.Group, [cx, cz]: P, reach: number, level: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  const whites = ['#ffffff', '#f4f7fa', '#e9eef4', '#fbfcfd'];
  for (let k = 0; k < 520; k++) {
    const t = hash2(k, 301) * Math.PI * 2;
    const r = 150 + (reach - 150) * hash2(k, 302) ** 1.5;
    const [x, z] = [cx + Math.cos(t) * r, cz + Math.sin(t) * r];
    if (ctx.groundAt(x, z) > level - 8) continue;
    const size = (50 + hash2(k, 303) * 90) * (0.7 + r / 900);
    const y = level - 26 + (hash2(k, 304) - 0.5) * 14;
    const yaw = hash2(k, 305) * 3.14;
    fb.box(x, y, z, yaw, size * 1.6, 10, size, whites[k % 4], '#ffffff');
    for (let i = 0; i < 4; i++) {
      const [ox, oz] = [(hash2(k, 310 + i) - 0.5) * size * 1.1, (hash2(k, 320 + i) - 0.5) * size * 0.7];
      const s = size * (0.3 + hash2(k, 330 + i) * 0.35);
      fb.box(x + ox, y + 8, z + oz, yaw + i, s * 1.3, 8 + hash2(k, 340 + i) * 12, s, whites[(k + i) % 4], '#ffffff');
    }
  }
  // One flat deck under the heaps, so the valley floor never shows between them.
  const deck = level - 20;
  fb.quad([cx - reach, deck, cz - reach], [cx - reach, deck, cz + reach], [cx + reach, deck, cz + reach], [cx + reach, deck, cz - reach], '#eef2f6');
  const mesh = new THREE.Mesh(fb.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide }));
  mesh.name = 'CloudSea';
  group.add(mesh);
}

/** The Summit House: long and low, stone below and glass above, under a flat roof that reaches out over a terrace. */
function summitHouse(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(0, length);
  const y = g.hi;
  s.box(length / 2, depth / 2, g.lo - 1.5, length + 6, depth + 6, y - g.lo + 1.7, '#9c8f82', '#b3a79b');
  // Stone ends and the glazed hall between them.
  const hall = depth * 0.62;
  s.box(length / 2, hall / 2 + 1, y + 0.2, length - 2, hall, 1.2, '#8b6f5a');
  s.box(length / 2, hall / 2 + 1, y + 1.4, length - 3, hall - 1, 4.2, '#3f5868');
  for (let u = 3; u < length - 2; u += 5.5) s.box(u, 1.2, y + 1.4, 0.35, 0.5, 4.2, '#d9d4c7');
  for (const u of [3.5, length - 3.5]) s.box(u, hall / 2 + 1, y + 0.2, 7, hall + 0.6, 6.4, pick(['#a9826a', '#b08a70'], u, 5));
  // The roof, tipped up towards the view, and a lower wing behind.
  const roof = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, colour: string) => {
    s.fb.quad(s.p(u0, v0, y0), s.p(u0, v1, y1), s.p(u1, v1, y1), s.p(u1, v0, y0), colour);
    s.fb.quad(s.p(u0, v0, y0 - 0.5), s.p(u1, v0, y0 - 0.5), s.p(u1, v1, y1 - 0.5), s.p(u0, v1, y1 - 0.5), '#5b534c');
    s.fb.quad(s.p(u0, v0, y0 - 0.5), s.p(u0, v0, y0), s.p(u1, v0, y0), s.p(u1, v0, y0 - 0.5), '#e6e2d6');
    s.fb.quad(s.p(u1, v1, y1 - 0.5), s.p(u1, v1, y1), s.p(u0, v1, y1), s.p(u0, v1, y1 - 0.5), '#e6e2d6');
  };
  roof(-2, length + 2, -3.5, hall + 2, 7.6 + y, 6.2 + y, '#4b4f55');
  s.box(length / 2, hall + (depth - hall) / 2 + 1, y + 0.2, length - 14, depth - hall, 3.6, '#a9826a', '#5b534c');
  // The terrace in front, with a rail.
  s.box(length / 2, -4, y - 0.3, length - 6, 7, 0.5, '#b3a79b', '#c9bfb3');
  s.box(length / 2, -7.4, y + 0.2, length - 6, 0.12, 1.05, '#6b7f8c');
}

/** The cog railway: two rails and the toothed rack between them, on sleepers, up to a platform; and the red train standing at the top. */
function cogRailway(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  const pts: [number, number, number][] = [];
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b] = [points[k], points[k + 1]];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
    for (let i = 0; i < n; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / n, 0, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  pts.push([points[points.length - 1][0], 0, points[points.length - 1][1]]);
  // The line keeps an even grade where the ground under it is rough.
  const raw = pts.map(([x, , z]) => ctx.groundAt(x, z));
  pts.forEach((p, i) => {
    let [sum, n] = [0, 0];
    for (let k = Math.max(0, i - 5); k <= Math.min(pts.length - 1, i + 5); k++, n++) sum += raw[k];
    p[1] = Math.max(raw[i], sum / n) + 0.25;
  });
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [nx, nz] = [-(b[2] - a[2]) / len, (b[0] - a[0]) / len];
    fb.wall(a[0], a[2], a[1] - 0.6, b[0], b[2], b[1] - 0.6, 0.6, 3.4, '#8a7a6c', '#9a8a7b', 0);
    for (const e of [-0.72, 0.72]) bar(fb, [a[0] + nx * e, a[1], a[2] + nz * e], [b[0] + nx * e, b[1], b[2] + nz * e], 0.14, '#5d6064');
    bar(fb, [a[0], a[1] + 0.05, a[2]], [b[0], b[1] + 0.05, b[2]], 0.2, '#3a3c40');
    bar(fb, [a[0] - nx * 1.2, a[1] - 0.08, a[2] - nz * 1.2], [a[0] + nx * 1.2, a[1] - 0.08, a[2] + nz * 1.2], 0.22, '#4a3a2e');
  }
  // The train: two red cars with a white roof and a band of windows, a few lengths short of the buffers.
  const end = pts.length - 1;
  for (const [car, back] of [[0, 4], [1, 9]] as const) {
    const [a, b] = [pts[end - back - 3], pts[end - back]];
    const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const [x, y, z] = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]), (a[2] + b[2]) / 2];
    fb.box(x, y + 0.5, z, yaw, 2.9, 0.5, 14.5 - car, '#2b2d31');
    fb.box(x, y + 1, z, yaw, 3, 1.1, 15 - car, '#b5261e');
    fb.box(x, y + 2.1, z, yaw, 3.02, 1.1, 14.4 - car, '#27323a');
    fb.box(x, y + 3.2, z, yaw, 3, 0.45, 15 - car, '#b5261e', '#eeeae0');
  }
  // The top station: a platform and a small shelter.
  const [tx, ty, tz] = pts[end];
  const [px, , pz] = pts[end - 4];
  const yaw = Math.atan2(tx - px, tz - pz);
  const side = (d: number, along: number): P => [tx + Math.cos(yaw) * d - Math.sin(yaw) * along, tz - Math.sin(yaw) * d - Math.cos(yaw) * along];
  const [ax, az] = side(4.6, 16);
  fb.box(ax, ty - 2.2, az, yaw, 5, 2.7, 40, '#9c8f82', '#b3a79b');
  const [bx, bz] = side(6.5, 6);
  fb.box(bx, ty + 0.5, bz, yaw, 3.6, 3, 12, '#7a4a35', '#4b4f55');
  fb.box(tx, ty, tz, yaw, 2.4, 1.2, 0.5, '#c4262b');
}

/** The summit sign: a brown board between two posts on a heap of stones, with the height in a pale band. */
function summitSign(s: Site, length: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(...s.at(length / 2, 0));
  for (let i = 0; i < 9; i++) s.box((i / 8) * length, (hash2(i, 41) - 0.5) * 2, y - 0.4, 1.6 + hash2(i, 42) * 1.4, 1.8 + hash2(i, 43), 0.9 + hash2(i, 44) * 0.7, pick(GRANITE, i, 45));
  for (const u of [1, length - 1]) s.box(u, 0, y, 0.45, 0.45, 5.2, '#4a3526');
  s.box(length / 2, 0, y + 2.3, length - 1.2, 0.3, 2.7, '#5a3d28');
  s.box(length / 2, 0, y + 3.9, length - 3, 0.36, 0.7, '#e9dfc6');
  s.box(length / 2, 0, y + 2.75, length - 4.5, 0.36, 0.45, '#e9dfc6');
}

/** The hill climb's finish: two towers and a truss over the road, hung with chequered boards. */
function finishArch(s: Site, length: number, ctx: LandmarkContext) {
  const y = Math.min(ctx.groundAt(...s.at(0, 0)), ctx.groundAt(...s.at(length, 0))) - 0.5;
  const top = Math.max(ctx.groundAt(...s.at(length / 2, 0))) + 7;
  for (const u of [0, length]) {
    s.box(u, 0, y, 1.1, 1.1, top - y + 1.6, '#2b2d31');
    s.box(u, 0, y, 2.2, 2.2, 1.2, '#f3bd12');
  }
  s.box(length / 2, 0, top, length, 0.9, 1.6, '#2b2d31');
  const n = Math.round((length - 2) / 1);
  for (let i = 0; i < n; i++) for (const row of [0, 1]) s.box(1.5 + (i * (length - 3)) / (n - 1), 0, top + 0.05 + row * 0.75, (length - 3) / (n - 1), 1, 0.75, (i + row) % 2 ? '#f6f6f2' : '#17181a');
}

/** Red granite boulders: a heap of tilted blocks at each spot, `size` m across. Never on a road. */
function boulders(fb: FlatBuilder, points: P[], size: number, ctx: LandmarkContext) {
  points.forEach(([cx, cz], k) => {
    const n = 3 + Math.floor(hash2(k, 51 + size) * 4);
    for (let i = 0; i < n; i++) {
      const [x, z] = [cx + (hash2(k * 9 + i, 52) - 0.5) * size * 2.6, cz + (hash2(k * 9 + i, 53) - 0.5) * size * 2.6];
      const w = size * (0.45 + hash2(k * 9 + i, 54) * 0.8);
      if (ctx.drivableDist(x, z) < w + 2.5) continue;
      const h = w * (0.5 + hash2(k * 9 + i, 55) * 0.6);
      const seed = k * 9 + i;
      const y0 = ctx.groundAt(x, z) - w * 0.3;
      const yaw = hash2(seed, 57) * 6.28;
      const sides = 6;
      // A lump of granite: a ragged foot, a narrower shoulder and an off-centre top, every face its own tone.
      const ring = (radius: number, y: number, salt: number): V3[] =>
        Array.from({ length: sides }, (_, j) => {
          const a = yaw + (j / sides) * Math.PI * 2;
          const r = radius * (0.75 + hash2(seed * 7 + j, salt) * 0.5);
          return [x + Math.cos(a) * r, y + (hash2(seed * 7 + j, salt + 1) - 0.5) * h * 0.25, z + Math.sin(a) * r * 0.8];
        });
      const foot = ring(w * 0.62, y0, 58);
      const shoulder = ring(w * 0.48, y0 + w * 0.3 + h * 0.6, 60);
      const top: V3 = [x + (hash2(seed, 62) - 0.5) * w * 0.3, y0 + w * 0.3 + h, z + (hash2(seed, 63) - 0.5) * w * 0.3];
      for (let j = 0; j < sides; j++) {
        const n = (j + 1) % sides;
        const tone = new THREE.Color(pick(GRANITE, seed * 7 + j, 56));
        fb.quad(foot[j], shoulder[j], shoulder[n], foot[n], tone);
        fb.tri(shoulder[j], top, shoulder[n], tone.clone().offsetHSL(0, -0.05, 0.08));
      }
    }
  });
}

/** Yellow-bellied marmots, sitting up on the rocks to watch. */
function marmots(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    for (let i = 0; i < 3; i++) {
      const [px, pz] = [x + (hash2(k, i + 61) - 0.5) * 6, z + (hash2(k, i + 64) - 0.5) * 6];
      if (ctx.drivableDist(px, pz) < 4) continue;
      const { box } = creature(fb, px, ctx.groundAt(px, pz), pz, hash2(k, i + 67) * 6.28, 1);
      const up = i !== 1;
      box(0, 0, 0, 0.34, up ? 0.55 : 0.3, up ? 0.34 : 0.6, '#8a6a48');
      box(up ? 0.05 : 0.38, 0, up ? 0.52 : 0.2, 0.24, 0.22, 0.26, '#6f553a');
      box(up ? 0.1 : 0, 0, up ? 0.12 : 0.02, 0.2, 0.3, 0.12, '#c9a468');
    }
  });
}

/** Bighorn sheep: grey-brown, a white rump, and the rams' horns curled back and round. */
function bighorns(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const { at, box } = creature(fb, x, ctx.groundAt(x, z), z, 0.6 + hash2(k, 71) * 5.2, 1);
    const coat = ['#8f7a64', '#857058', '#9a856e'][k % 3];
    box(0, 0, 0.62, 0.5, 0.55, 1.25, coat);
    box(-0.62, 0, 0.72, 0.42, 0.4, 0.12, '#efe9da');
    for (const a of [-0.45, 0.45]) for (const c of [-0.16, 0.16]) box(a, c, 0, 0.12, 0.66, 0.12, '#5b4a3c');
    box(0.72, 0, 1.05, 0.26, 0.42, 0.3, coat);
    box(0.92, 0, 1.3, 0.24, 0.28, 0.4, coat);
    box(1.1, 0, 1.28, 0.16, 0.14, 0.1, '#efe9da');
    if (k % 3 !== 2) for (const c of [-1, 1]) {
      // The horn: back, down and forward again.
      const curl: V3[] = [at(0.86, c * 0.14, 1.6), at(0.62, c * 0.3, 1.72), at(0.5, c * 0.36, 1.42), at(0.7, c * 0.38, 1.22), at(0.92, c * 0.36, 1.3)];
      for (let i = 0; i + 1 < curl.length; i++) bar(fb, curl[i], curl[i + 1], 0.13 - i * 0.02, '#c9b98a');
    }
  });
}

export function pikesLandmarks(group: THREE.Group, ctx: LandmarkContext) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground): boolean => {
    const points = l.points ?? [];
    if (l.style === 'cloud-sea') cloudSea(group, points[0] ?? [0, 0], l.length, depth, ctx);
    else if (l.style === 'summit-house') summitHouse(s, l.length, depth, ground);
    else if (l.style === 'cog-railway') cogRailway(s.fb, points, ctx);
    else if (l.style === 'summit-sign') summitSign(s, l.length, ctx);
    else if (l.style === 'finish-arch') finishArch(s, l.length, ctx);
    else if (l.style === 'boulders') boulders(s.fb, points, l.length, ctx);
    else if (l.style === 'marmots') marmots(s.fb, points, ctx);
    else if (l.style === 'bighorns') bighorns(s.fb, points, ctx);
    else return false;
    return true;
  };
}
