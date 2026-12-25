/**
 * The Jakarta track's own pieces (track 21): the big white football stadium to
 * the south, the red-roofed neighbourhood and warehouses beside the circuit, an
 * elevated toll road, Monas on the horizon, wooden schooners in the bay, and
 * ondel-ondel (the giant Betawi puppets), bajaj three-wheelers and food stalls
 * by the track. Render only. The landmarks are called from landmarks.ts, in the
 * same frame: `u` runs along the front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

/** Height of Jakarta Bay (m). The track's `coast` tag uses the same level. */
export const BAY_LEVEL = -1.6;

const RED = '#d0202b';
const WHITE = '#f6f5f1';
const TURN = Math.PI * 2;
const pick = <T>(list: T[], n: number): T => list[Math.floor(n * list.length) % list.length];

/**
 * The stadium: an oval bowl wrapped in white, tilting outwards, under a ring of
 * roof with steel arches over the opening. `length` x `depth` m, 70 m tall.
 */
function stadium(s: Site, length: number, depth: number, ground: Ground) {
  const y = ground(0, length).lo;
  const N = 56;
  const at = (k: number, f: number, h: number): V3 => {
    const a = (k / N) * TURN;
    return s.p(length / 2 + (Math.cos(a) * length * f) / 2, depth / 2 + (Math.sin(a) * depth * f) / 2, y + h);
  };
  // Outline from the ground up and over: [share of the full size, height, colour a, colour b].
  const rings: [number, number][] = [[0.86, -1], [0.87, 9], [0.99, 26], [1, 46], [0.93, 58], [0.62, 66], [0.42, 60]];
  const colours: [string, string][] = [['#6d747a', '#7a8187'], ['#dfe3e4', '#eceeee'], ['#f4f5f3', '#e6e9e9'], ['#fbfbf8', '#eef0ef'], ['#f6f7f5', '#e9ecec'], ['#cfd5d8', '#dde1e3']];
  for (let r = 0; r + 1 < rings.length; r++)
    for (let k = 0; k < N; k++) {
      const [[f0, h0], [f1, h1]] = [rings[r], rings[r + 1]];
      s.fb.quad(at(k, f0, h0), at(k + 1, f0, h0), at(k + 1, f1, h1), at(k, f1, h1), colours[r][k % 2]);
    }
  // A red band under the roof's edge, and the arches that carry the roof.
  for (let k = 0; k < N; k++) s.fb.quad(at(k, 1.004, 40), at(k + 1, 1.004, 40), at(k + 1, 1.004, 43), at(k, 1.004, 43), RED);
  for (const v of [0.34, 0.66]) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const h = (t: number) => y + 60 + Math.sin(t * Math.PI) * 17;
      const u = (t: number) => length * (0.12 + 0.76 * t);
      s.beam(u(i / n), depth * v, h(i / n), u((i + 1) / n), depth * v, h((i + 1) / n), 2.4, '#e4e8ea');
    }
  }
}

/** A tight neighbourhood of low houses under red tiles. `points` are the houses. */
function kampung(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  const walls = ['#efe6d2', '#e7d3b5', '#dfe7e2', '#f3efe6', '#cfe0dc', '#ecd9c6', '#d9cdb8'];
  const tiles = ['#a35a43', '#ad674c', '#94523f', '#9f6049', '#87695d', '#8f8a84'];
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z) - 0.4;
    const yaw = Math.round(hash2(k, 1)) * (Math.PI / 2) + 0.12;
    const [w, d] = [8 + hash2(k, 2) * 4, 9 + hash2(k, 3) * 5];
    const h = hash2(k, 4) > 0.55 ? 7 : 4;
    fb.box(x, y, z, yaw, w, h, d, pick(walls, hash2(k, 5)));
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
    const p = (a: number, up: number, b: number): V3 => [x + a * c + b * n, y + h + up, z - a * n + b * c];
    const [a, b, r] = [w / 2 + 0.7, d / 2 + 0.7, d * 0.22];
    const roof = pick(tiles, hash2(k, 6));
    fb.quad(p(-a, 0, b), p(-a, 0, -b), p(0, 2.6, -r), p(0, 2.6, r), roof);
    fb.quad(p(a, 0, -b), p(a, 0, b), p(0, 2.6, r), p(0, 2.6, -r), roof);
    fb.tri(p(-a, 0, -b), p(a, 0, -b), p(0, 2.6, -r), roof);
    fb.tri(p(a, 0, b), p(-a, 0, b), p(0, 2.6, r), roof);
  });
}

/** Rows of long white sheds with shallow gable roofs. */
function sheds(s: Site, length: number, depth: number, ground: Ground) {
  const pitch = 17;
  for (let v = 0, k = 0; v + 12 <= depth; v += pitch, k++) {
    const [u0, u1] = [hash2(k, 11) * 12, length - hash2(k, 12) * 14];
    const y = ground(u0, u1, v, v + 12).lo;
    s.box((u0 + u1) / 2, v + 6, y - 0.4, u1 - u0, 12, 6, '#d7d9d6');
    const top = k % 2 ? '#f2f3f0' : '#e2e6e6';
    const ridge = [s.p(u0 - 0.6, v + 6, y + 8), s.p(u1 + 0.6, v + 6, y + 8)];
    s.fb.quad(s.p(u0 - 0.6, v - 0.6, y + 5.5), s.p(u1 + 0.6, v - 0.6, y + 5.5), ridge[1], ridge[0], top);
    s.fb.quad(s.p(u1 + 0.6, v + 12.6, y + 5.5), s.p(u0 - 0.6, v + 12.6, y + 5.5), ridge[0], ridge[1], top);
    for (let u = u0 + 5; u < u1 - 4; u += 11) s.box(u, v - 0.1, y, 4.4, 0.3, 4, hash2(k, u) > 0.5 ? '#6f8ea3' : '#8d959a');
  }
}

/** The elevated toll road: a deck on T-shaped piers, `height` above the ground. */
function tollRoad(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  const H = 11;
  let since = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const yaw = Math.atan2(dx, dz);
    fb.wall(a[0], a[1], H, b[0], b[1], H, 1.6, 21, '#b9b7b0', '#55575a', 0);
    for (const e of [-1, 0, 1]) fb.wall(a[0] - dz * 10.2 * e, a[1] + dx * 10.2 * e, H + 1.6, b[0] - dz * 10.2 * e, b[1] + dx * 10.2 * e, H + 1.6, 1, 0.5, '#d3d1ca', '#e3e1da', 0);
    for (let d = since; d < l; d += 32) {
      const [x, z] = [a[0] + dx * d, a[1] + dz * d];
      const y = ctx.groundAt(x, z);
      fb.box(x, y - 0.5, z, yaw, 3, H - y - 0.6, 2.4, '#a9a7a0');
      fb.box(x, H - 1.4, z, yaw, 15, 1.4, 2.6, '#b4b2ab');
      // Now and then a car or a lorry.
      const lane = hash2(i, d) > 0.5 ? 1 : -1;
      if (hash2(d, i + 3) > 0.35) fb.box(x - dz * 5 * lane, H + 1.6, z + dx * 5 * lane, yaw, 2, 1.5, 4.4, pick(['#e8e8e4', '#b8bcc0', '#2f3338', RED, '#e0a92c'], hash2(i, d + 1)));
      since = d + 32 - l;
    }
  }
}

/** Monas, the national monument: a white obelisk on a wide cup, with a golden flame. `length` is its height. */
function monas(s: Site, height: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(s.f.x, s.f.z);
  const ring = (r: number, h: number, n = 4, turn = Math.PI / 4) => Array.from({ length: n }, (_, k): V3 => s.p(Math.cos((k / n) * TURN + turn) * r, Math.sin((k / n) * TURN + turn) * r, y + h * height));
  const skin = (a: V3[], b: V3[], colour: string) => a.forEach((p, k) => s.fb.quad(p, a[(k + 1) % a.length], b[(k + 1) % b.length], b[k], colour));
  skin(ring(height * 0.1, 0), ring(height * 0.1, 0.05), '#d8d8d2');
  skin(ring(height * 0.1, 0.05), ring(height * 0.24, 0.13), '#eeeeea');
  skin(ring(height * 0.24, 0.13), ring(height * 0.22, 0.15), '#e2e2dc');
  skin(ring(height * 0.22, 0.15), ring(height * 0.055, 0.16), '#cfcfc8');
  skin(ring(height * 0.055, 0.15), ring(height * 0.032, 0.85), '#f7f7f3');
  skin(ring(height * 0.032, 0.85), ring(height * 0.05, 0.87), '#e4e4de');
  skin(ring(height * 0.05, 0.87), ring(height * 0.02, 0.88), '#d9d9d2');
  const flame: [number, number][] = [[0.02, 0.88], [0.042, 0.92], [0.032, 0.96], [0, 1]];
  for (let i = 0; i + 1 < flame.length; i++) skin(ring(height * flame[i][0], flame[i][1], 7), ring(height * flame[i + 1][0], flame[i + 1][1], 7), i % 2 ? '#ffcf3d' : '#f2b01e');
}

/** Pinisi: two-masted wooden schooners at anchor in the bay. */
function pinisi(fb: FlatBuilder, points: P[]) {
  points.forEach(([x, z], k) => {
    const yaw = hash2(k, 21) * TURN;
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
    const p = (along: number, across: number, h: number): V3 => [x + n * along + c * across, BAY_LEVEL + h, z + c * along - n * across];
    const hull: [number, number, number][] = [[-15, 2.6, 4.6], [-9, 3.7, 3.4], [0, 4, 2.9], [8, 3, 3.5], [15, 0.2, 5.6]];
    const paint = k % 3 ? '#f1efe8' : '#2e6f8e';
    for (let i = 0; i + 1 < hull.length; i++) {
      const [[a0, w0, h0], [a1, w1, h1]] = [hull[i], hull[i + 1]];
      for (const e of [-1, 1]) {
        fb.quad(p(a0, e * w0 * 0.6, -0.5), p(a1, e * w1 * 0.6, -0.5), p(a1, e * w1, h1 * 0.6), p(a0, e * w0, h0 * 0.6), '#7a4a2c');
        fb.quad(p(a0, e * w0, h0 * 0.6), p(a1, e * w1, h1 * 0.6), p(a1, e * w1, h1), p(a0, e * w0, h0), paint);
      }
      fb.quad(p(a0, -w0, h0 - 0.5), p(a0, w0, h0 - 0.5), p(a1, w1, h1 - 0.5), p(a1, -w1, h1 - 0.5), '#a77b50');
    }
    fb.quad(p(-15, -2.6, 4.6), p(-15, 2.6, 4.6), p(-15, 1.5, -0.5), p(-15, -1.5, -0.5), paint);
    const [hx, , hz] = p(-9, 0, 0);
    fb.box(hx, BAY_LEVEL + 3, hz, yaw, 4.6, 2.6, 8, '#f5f2ea', '#b5492f');
    const mast = (a: number, h: number) => {
      const [mx, , mz] = p(a, 0, 0);
      fb.box(mx, BAY_LEVEL + 2, mz, yaw, 0.4, h, 0.4, '#8a6240');
    };
    mast(-3, 19);
    mast(5, 22);
    // Sails: two gaff sails and three jibs out to the bowsprit.
    const sail = '#f7f1e2';
    fb.quad(p(-3.3, 0, 6), p(-11, 0.8, 7), p(-9, 0.8, 15), p(-3.3, 0, 19), sail);
    fb.quad(p(4.7, 0, 5), p(-2, 0.8, 6), p(-0.6, 0.8, 16), p(4.7, 0, 21), sail);
    for (const [foot, top] of [[10, 21], [14, 18.5], [18, 16]]) fb.tri(p(foot, 0, 5.4), p(foot - 4.4, 0.5, 5.6), p(5.3, 0, top), sail);
    fb.quad(p(14, -0.2, 5.3), p(14, 0.2, 5.3), p(21, 0.1, 6.9), p(21, -0.1, 6.9), '#8a6240');
  });
}

/** Ondel-ondel: pairs of giant Betawi puppets, he with a red face and she with a white one. They look along the front. */
function ondelOndel(s: Site, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    const yaw = s.yaw;
    const him = k % 2 === 0;
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (r: number, h: number, a: number): V3 => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
    const M = 8;
    const body: [number, number, string][] = [[1.25, 0.2, ''], [1.3, 2.2, him ? '#1f7a4d' : '#d8327c'], [1.15, 3.6, him ? '#2b9a62' : '#ea5595'], [0.55, 4.2, him ? '#2b9a62' : '#ea5595']];
    for (let i = 0; i + 1 < body.length; i++)
      for (let m = 0; m < M; m++) {
        const [a, b] = [(m / M) * TURN, ((m + 1) / M) * TURN];
        s.fb.quad(at(body[i][0], body[i][1], a), at(body[i][0], body[i][1], b), at(body[i + 1][0], body[i + 1][1], b), at(body[i + 1][0], body[i + 1][1], a), m % 2 ? body[i + 1][2] : new THREE.Color(body[i + 1][2]).offsetHSL(0, 0, 0.05));
      }
    const front = (across: number, h: number, out: number, w: number, tall: number, colour: string) => s.fb.box(x + c * across + n * out, y + h, z - n * across + c * out, yaw, w, tall, 0.16, colour);
    // The sash, the face, the eyes and moustache, and a crown of bright paper flowers on sticks.
    s.fb.box(x, y + 2, z, yaw, 2.7, 0.35, 2.7, '#f2c230');
    s.fb.box(x, y + 4.1, z, yaw, 1.35, 1.6, 1.2, him ? '#c9252c' : '#f7efe4');
    for (const e of [-0.32, 0.32]) {
      front(e, 4.95, 0.66, 0.36, 0.3, him ? '#fff' : '#2a2a2a');
      if (him) front(e, 5, 0.72, 0.16, 0.18, '#111');
    }
    front(0, 4.45, 0.66, him ? 0.8 : 0.4, 0.18, him ? '#111' : '#c9252c');
    s.fb.box(x, y + 5.7, z, yaw, 1.55, 0.4, 1.4, '#f2c230');
    const paper = [RED, '#f2c230', '#2f9e5b', '#2f7fd0', '#e8559a', '#f6f5f1'];
    for (let m = 0; m < 15; m++) {
      const a = -1.25 + (m / 14) * 2.5;
      const len = 1.3 + hash2(m, k) * 0.7;
      const [ax, h] = [Math.sin(a) * len, Math.cos(a) * len];
      const [px, pz] = [x + c * ax, z - n * ax];
      s.fb.wall(x, z, y + 6, px, pz, y + 6 + h, 0.07, 0.07, '#e9dfc4', '#e9dfc4', 0);
      s.fb.box(px, y + 5.9 + h, pz, yaw, 0.34, 0.34, 0.34, paper[m % paper.length]);
    }
  });
}

/** Bajaj: parked three-wheelers in blue and orange. */
function bajaj(s: Site, length: number, ctx: LandmarkContext) {
  for (let u = 1, k = 0; u < length; u += 2.6, k++) {
    if (hash2(k, 41) < 0.12) continue;
    const y = ctx.groundAt(...s.at(u, 1.4));
    const c = hash2(k, 42) > 0.4 ? '#2f7fc4' : '#e8742a';
    s.box(u, 1.6, y + 0.3, 1.3, 1.9, 0.75, c);
    s.box(u, 0.35, y + 0.3, 0.8, 0.8, 0.65, c);
    s.box(u, 1.6, y + 1.05, 1.2, 1.7, 0.65, '#33393f');
    s.box(u, 1.5, y + 1.7, 1.35, 2.2, 0.16, c);
    for (const [a, b] of [[0, 0.2], [-0.6, 2.2], [0.6, 2.2]]) s.box(u + a, b, y, 0.16, 0.5, 0.5, '#1c1c1c');
  }
}

/** Food stalls: carts under striped awnings, with people at them. */
function stalls(s: Site, length: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const cloth = [RED, '#2f7fc4', '#f2b32c', '#2f9e5b', '#e8742a'];
  for (let u = 2.6, k = 0; u < length - 2; u += 6, k++) {
    const y = ctx.groundAt(...s.at(u, 2));
    s.box(u, 2.4, y, 4, 2, 1.15, pick(['#e9dfc4', '#8cc1c9', '#f3efe6'], hash2(k, 51)), '#c9a26a');
    for (const [a, b] of [[-2.2, 0.4], [2.2, 0.4], [-2.2, 4], [2.2, 4]]) s.box(u + a, b, y, 0.1, 0.1, b < 1 ? 2.5 : 3.1, '#7b6a55');
    const n = 6;
    for (let i = 0; i < n; i++) {
      const [a, b] = [u - 2.5 + (5 / n) * i, u - 2.5 + (5 / n) * (i + 1)];
      s.fb.quad(s.p(a, 0, y + 2.4), s.p(b, 0, y + 2.4), s.p(b, 4.3, y + 3.2), s.p(a, 4.3, y + 3.2), i % 2 ? WHITE : cloth[k % cloth.length]);
    }
    for (let m = 0; m < 4; m++) {
      if (rng() < 0.3) continue;
      const [x, z] = s.at(u - 1.8 + m * 1.1, -0.7 - rng() * 1.2);
      crowd.push({ x, y: ctx.groundAt(x, z), z, yaw: s.yaw + Math.PI });
    }
  }
}

/** The round hall west of the track: low glass walls under a wide dark dome with a pale rim. `length` m across. */
function roundHall(s: Site, length: number, ground: Ground) {
  const y = ground(0, length).lo;
  const R = length / 2;
  const N = 24;
  const at = (k: number, r: number, h: number): V3 => s.p(R + Math.cos((k / N) * TURN) * r, R + Math.sin((k / N) * TURN) * r, y + h);
  const rings: [number, number, string, string][] = [[R * 0.9, -0.5, '', ''], [R * 0.9, 9, '#7f98a4', '#91a8b2'], [R, 9.5, '#c9c6bd', '#c9c6bd'], [R, 11, '#e9e6de', '#e9e6de'], [R * 0.72, 16, '#5a5452', '#655e5b'], [R * 0.36, 19.5, '#655e5b', '#5a5452'], [0.1, 21, '#5a5452', '#655e5b']];
  for (let r = 0; r + 1 < rings.length; r++)
    for (let k = 0; k < N; k++) s.fb.quad(at(k, rings[r][0], rings[r][1]), at(k + 1, rings[r][0], rings[r][1]), at(k + 1, rings[r + 1][0], rings[r + 1][1]), at(k, rings[r + 1][0], rings[r + 1][1]), rings[r + 1][k % 2 ? 2 : 3] as string);
}

/** Tall poles with the red and white flag. */
function flags(s: Site, length: number, ctx: LandmarkContext) {
  for (let u = 0, k = 0; u <= length; u += 9, k++) {
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.3, 0.14, 0.14, 9.6, '#dfe2e3');
    const sway = (d: number) => Math.sin(d * 1.7 + k) * 0.22;
    for (let i = 0; i < 3; i++) {
      const [a, b] = [i, i + 1];
      for (const [lo, hi, c] of [[7.1, 8.1, WHITE], [8.1, 9.1, RED]] as [number, number, string][]) s.fb.quad(s.p(u + a, sway(a) * a, y + lo), s.p(u + b, sway(b) * b, y + lo), s.p(u + b, sway(b) * b, y + hi), s.p(u + a, sway(a) * a, y + hi), c);
    }
  }
}

/** Draws one of the Jakarta landmarks; false if the style isn't one of them. */
export function jakartaLandmarks(ctx: LandmarkContext, crowd: CrowdSpot[]) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'jakarta-stadium') stadium(s, l.length, depth, ground);
    else if (l.style === 'kampung') kampung(s.fb, l.points ?? [], ctx);
    else if (l.style === 'white-sheds') sheds(s, l.length, depth, ground);
    else if (l.style === 'toll-road') tollRoad(s.fb, l.points ?? [], ctx);
    else if (l.style === 'monas') monas(s, l.length, ctx);
    else if (l.style === 'pinisi') pinisi(s.fb, l.points ?? []);
    else if (l.style === 'ondel-ondel') ondelOndel(s, l.points ?? [], ctx);
    else if (l.style === 'bajaj') bajaj(s, l.length, ctx);
    else if (l.style === 'warung') stalls(s, l.length, ctx, crowd, rng);
    else if (l.style === 'round-hall') roundHall(s, l.length, ground);
    else if (l.style === 'indonesia-flags') flags(s, l.length, ctx);
    else return false;
    return true;
  };
}
