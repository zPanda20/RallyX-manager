/**
 * The Lohéac track's own pieces (track 20): the grass banks the spectators stand
 * on, Breton and French flags, crêpe stalls, stone houses with slate roofs, the
 * manor with the motor museum, the village church and the oaks of the hedgerows.
 * Render only. Called from landmarks.ts, in the same frame: `u` runs along the
 * front, `v` back from it.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';
import type { Landmark } from './scenery';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const WHITE = '#f4f4f0';
const BLACK = '#1b1c1f';
const GLASS = '#3f4c58';
/** The purple-brown schist and grey granite of the houses round Lohéac. */
const STONE = ['#a8978c', '#b3a596', '#9f8f86', '#bcb0a1'];
const GRANITE = '#d9d4c8';
const SLATE = ['#5c6570', '#535c67'];

export function loheacLandmarks(group: THREE.Group, ctx: LandmarkContext, crowd: CrowdSpot[]) {
  return (l: Landmark, s: Site, depth: number, ground: Ground, rng: () => number): boolean => {
    if (l.style === 'grass-bank') grassBank(s.fb, l.points ?? [], l.length, ctx, crowd, rng);
    else if (l.style === 'breton-flags') bretonFlags(s, l.length, ctx);
    else if (l.style === 'crepe-stalls') crepeStalls(s, l.length, ctx, crowd, rng);
    else if (l.style === 'stone-house') stoneHouse(s, 0, l.length, 0, depth, ground, 5.2);
    else if (l.style === 'manoir') manoir(s, l.length, depth, ground);
    else if (l.style === 'breton-church') bretonChurch(s, l.length, depth, ground);
    else if (l.style === 'oaks') oaks(group, l.points ?? [], l.length, ctx);
    else return false;
    return true;
  };
}

// --- The spectator banks ---------------------------------------------------------------------

/** Points `step` metres apart along a line, each with the direction it runs in, averaged at the corners. */
function along(line: P[], step: number): { x: number; z: number; tx: number; tz: number }[] {
  const s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = s[s.length - 1];
  const at = (d: number): P => {
    const c = Math.max(0, Math.min(total, d));
    let i = 0;
    while (i < line.length - 2 && s[i + 1] < c) i++;
    const t = (c - s[i]) / (s[i + 1] - s[i] || 1);
    return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t];
  };
  const n = Math.max(1, Math.round(total / step));
  return Array.from({ length: n + 1 }, (_, k) => {
    const d = (k * total) / n;
    const [[ax, az], [bx, bz], [x, z]] = [at(d - 7), at(d + 7), at(d)];
    const w = Math.hypot(bx - ax, bz - az) || 1;
    return { x, z, tx: (bx - ax) / w, tz: (bz - az) / w };
  });
}

/** An earth bank `height` m high along its crest, grassed over, with people standing all over the side that faces the road. */
function grassBank(fb: FlatBuilder, line: P[], height: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const rings = along(line, 4);
  const n = rings.length - 1;
  // Which side the road is on: the nearer one, half-way along.
  const mid = rings[n >> 1];
  const side = ctx.drivableDist(mid.x - mid.tz * 9, mid.z + mid.tx * 9) < ctx.drivableDist(mid.x + mid.tz * 9, mid.z - mid.tx * 9) ? 1 : -1;
  // Across the bank, from the foot by the road to the foot behind: metres from the crest, and share of the height.
  const section: [number, number][] = [[10.5, 0], [6.5, 0.42], [1.8, 0.97], [-1.8, 1], [-5, 0.45], [-8, 0]];
  const point = (k: number, off: number, share: number): V3 => {
    const r = rings[k];
    const [x, z] = [r.x - r.tz * off * side, r.z + r.tx * off * side];
    // Slope down to the ground at both ends.
    const end = Math.min(1, k / 5, (n - k) / 5);
    const h = height * end * (1 + (hash2(k, 5) - 0.5) * 0.12);
    return [x, ctx.groundAt(x, z) + h * share - (share === 0 ? 0.5 : 0), z];
  };
  for (let k = 0; k < n; k++)
    for (let c = 0; c + 1 < section.length; c++) {
      const [a, b] = [section[c], section[c + 1]];
      const [p, q, r, t] = [point(k, ...a), point(k + 1, ...a), point(k + 1, ...b), point(k, ...b)];
      // The grass is worn thin along the top, where people walk.
      const base = c === 2 ? '#a3995f' : c < 2 ? '#7f9a4c' : '#728f46';
      const colour = new THREE.Color(base).offsetHSL(0, 0, (hash2(k, c + 20) - 0.5) * 0.05);
      if (side > 0) fb.quad(p, t, r, q, colour);
      else fb.quad(p, q, r, t, colour);
    }
  for (let k = 2; k < n - 2; k++) {
    const r = rings[k];
    // Facing the road.
    const yaw = Math.atan2(r.tx, r.tz);
    for (let row = 8.6; row > -1.2; row -= 1.05)
      for (let e = 0; e < 4; e += 0.8) {
        if (rng() < 0.42) continue;
        const off = row + (rng() - 0.5) * 0.7;
        const f = (e + rng() * 0.4) / 4;
        const c = section.findIndex(([o]) => o < off);
        const [[oa, ha], [ob, hb]] = [section[c - 1], section[c]];
        const share = ha + ((hb - ha) * (oa - off)) / (oa - ob);
        const [p, q] = [point(k, off, share), point(k + 1, off, share)];
        crowd.push({ x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f - 0.12, z: p[2] + (q[2] - p[2]) * f, yaw });
      }
  }
}

// --- Flags and stalls ----------------------------------------------------------------------------

/** Tall poles about 12 m apart: the black and white flag of Brittany, with a French tricolour every third pole. */
function bretonFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 13.5, '#e8eaeb');
    const sway = 0.3 + hash2(k, 11) * 0.5;
    const [W, H] = [4.2, 2.8];
    // The cloth hangs in a shallow fold.
    const bend = (a: number) => sway * (Math.sin(a * 4.2) * 0.45 + a * 0.6);
    const at = (a: number, h: number, off: number) => s.p(u + 0.1 + a * W, bend(a) + off, y + 9.9 + h * H - a * 0.15);
    /** A patch of the flag from (a0, h0) to (a1, h1), in shares of its size. */
    const patch = (a0: number, a1: number, h0: number, h1: number, colour: string, off = 0) => {
      const parts = Math.max(1, Math.round((a1 - a0) * 5));
      for (let i = 0; i < parts; i++) {
        const [p, q] = [a0 + ((a1 - a0) * i) / parts, a0 + ((a1 - a0) * (i + 1)) / parts];
        s.fb.quad(at(p, h0, off), at(q, h0, off), at(q, h1, off), at(p, h1, off), colour);
      }
    };
    if (k % 3 === 2) {
      patch(0, 1 / 3, 0, 1, '#21418c');
      patch(1 / 3, 2 / 3, 0, 1, WHITE);
      patch(2 / 3, 1, 0, 1, '#d22d35');
      continue;
    }
    // Nine stripes, black at the top and bottom. The white corner by the pole covers the upper five and carries the ermine spots.
    for (let b = 0; b < 9; b++) patch(b < 4 ? 0 : 0.42, 1, b / 9, (b + 1) / 9, b % 2 ? WHITE : BLACK);
    patch(0, 0.42, 4 / 9, 1, WHITE);
    for (const off of [-0.05, 0.05])
      for (const [row, count] of [[0, 4], [1, 3], [2, 4]])
        for (let i = 0; i < count; i++) {
          const a = 0.055 + (i + (count === 3 ? 0.5 : 0)) * 0.095;
          const h = 0.52 + row * 0.165;
          patch(a - 0.016, a + 0.016, h - 0.05, h + 0.06, BLACK, off);
          patch(a - 0.03, a + 0.03, h - 0.03, h, BLACK, off);
        }
  }
}

/** Crêpe and cider stalls: white counters under striped awnings, with a queue at each. */
function crepeStalls(s: Site, length: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const stripes = ['#1b1c1f', '#2c5fa8', '#c5343a', '#2c5fa8'];
  for (let u = 3, k = 0; u < length - 2; u += 7.5, k++) {
    const y = ctx.groundAt(...s.at(u, 2));
    s.box(u, 2.4, y - 0.4, 5.2, 3, 3.1, '#efece2', '#dcd8cc');
    s.box(u, 0.84, y + 1.1, 4.4, 0.16, 1.2, '#3a3029');
    s.box(u, 0.6, y - 0.2, 4.8, 0.6, 1.2, '#a5794f', '#d8c19b');
    for (let i = 0; i < 8; i++) {
      const [u0, u1] = [u - 2.8 + i * 0.7, u - 2.8 + (i + 1) * 0.7];
      s.fb.quad(s.p(u0, -1, y + 2.35), s.p(u1, -1, y + 2.35), s.p(u1, 1, y + 3), s.p(u0, 1, y + 3), i % 2 ? WHITE : stripes[k % stripes.length]);
    }
    s.box(u, 1, y + 3, 3.4, 0.2, 0.8, stripes[k % stripes.length]);
    for (let i = 0; i < 7; i++) {
      if (rng() < 0.25) continue;
      const [x, z] = s.at(u - 1 + rng() * 1.6, -1.2 - i * 0.95);
      crowd.push({ x, y: ctx.groundAt(x, z), z, yaw: s.yaw + Math.PI });
    }
  }
}

// --- Buildings ---------------------------------------------------------------------------------------

/** A steep slate roof with stone gables and a chimney at each end. */
function slateRoof(s: Site, u0: number, u1: number, v0: number, v1: number, y: number, h: number, stone: string) {
  const vm = (v0 + v1) / 2;
  const [o, e] = [0.35, 0.5];
  s.fb.quad(s.p(u0 - o, v0 - e, y - 0.35), s.p(u1 + o, v0 - e, y - 0.35), s.p(u1 + o, vm, y + h), s.p(u0 - o, vm, y + h), SLATE[0]);
  s.fb.quad(s.p(u1 + o, v1 + e, y - 0.35), s.p(u0 - o, v1 + e, y - 0.35), s.p(u0 - o, vm, y + h), s.p(u1 + o, vm, y + h), SLATE[1]);
  for (const u of [u0, u1]) {
    s.fb.tri(s.p(u, v0, y), s.p(u, v1, y), s.p(u, vm, y + h - 0.15), stone);
    s.box(u + (u === u0 ? 0.6 : -0.6), vm, y + h - 1.4, 1, 1.5, 2.8, stone, '#a8553c');
  }
}

/** A stone house: granite round the door and windows, blue shutters or none, dormers in a slate roof. Returns the height of its eaves. */
function stoneHouse(s: Site, u0: number, u1: number, v0: number, v1: number, ground: Ground, tall: number): number {
  const g = ground(u0, u1, v0, v1);
  const seed = Math.round(s.f.x * 3 + s.f.z * 5 + u0);
  const stone = STONE[Math.floor(hash2(seed, 1) * STONE.length)];
  const length = u1 - u0;
  const eaves = g.hi + tall;
  s.box((u0 + u1) / 2, (v0 + v1) / 2, g.lo - 0.5, length, v1 - v0, eaves - g.lo + 0.5, stone);
  for (const u of [u0, u1]) s.box(u, v0, g.lo - 0.5, 0.55, 0.4, eaves - g.lo + 0.5, GRANITE);
  const h = (v1 - v0) * 0.62;
  slateRoof(s, u0, u1, v0, v1, eaves, h, stone);
  const n = Math.max(2, Math.round(length / 4));
  const shutters = hash2(seed, 2) > 0.35 ? ['#3f6f9c', '#5d86a6', '#7a2f36'][Math.floor(hash2(seed, 6) * 3)] : null;
  for (let k = 0; k < n; k++) {
    const u = u0 + ((k + 0.5) * length) / n;
    const door = k === Math.floor(n / 2);
    for (const f of tall > 4 ? [0, 1] : [0]) {
      const y = g.hi + 0.9 + f * 2.5;
      const isDoor = door && f === 0;
      s.box(u, v0 - 0.02, isDoor ? g.hi - 0.2 : y - 0.2, isDoor ? 1.7 : 1.5, 0.16, isDoor ? 2.7 : 1.75, GRANITE);
      s.box(u, v0 - 0.08, isDoor ? g.hi : y, isDoor ? 1.1 : 0.95, 0.16, isDoor ? 2.2 : 1.35, isDoor ? '#3d5f80' : GLASS);
      if (shutters && !isDoor) for (const side of [-1, 1]) s.box(u + side * 1.02, v0 - 0.08, y, 0.48, 0.12, 1.35, shutters);
    }
    if (k % 2 === 0 && length > 11) {
      // A dormer with a little pointed roof of its own.
      const y = eaves - 0.1;
      s.box(u, v0 + 0.9, y, 1.5, 1.8, 1.7, GRANITE);
      s.box(u, v0 - 0.02, y + 0.35, 0.9, 0.1, 1.1, GLASS);
      s.hipRoof(u - 1, u + 1, v0 - 0.3, v0 + 2.2, y + 1.7, 1.3, 0, SLATE[1]);
    }
  }
  return eaves;
}

/** The manor that holds the motor museum: a tall main house, a round tower with a pointed roof, and a long low wing with garage doors. */
function manoir(s: Site, length: number, depth: number, ground: Ground) {
  const hall = Math.min(26, length * 0.42);
  stoneHouse(s, 0, hall, 0, depth, ground, 7.4);
  const g = ground(0, length);
  // The tower at the corner where the two meet.
  const [R, H, N] = [3.3, 12.5, 12];
  const ring = (r: number, y: number, k: number) => s.p(hall + Math.cos((k / N) * Math.PI * 2) * r, 0.6 + Math.sin((k / N) * Math.PI * 2) * r, y);
  for (let k = 0; k < N; k++) {
    s.fb.quad(ring(R, g.lo - 0.5, k), ring(R, g.lo - 0.5, k + 1), ring(R, g.hi + H, k + 1), ring(R, g.hi + H, k), k % 2 ? STONE[1] : STONE[0]);
    s.fb.tri(ring(R + 0.6, g.hi + H - 0.2, k), ring(R + 0.6, g.hi + H - 0.2, k + 1), s.p(hall, 0.6, g.hi + H + 7.5), SLATE[k % 2]);
  }
  for (const h of [3, 6.5, 10]) s.box(hall, 0.6 - R, g.hi + h, 0.8, 0.3, 1.4, GLASS);
  // The wing.
  const [u0, eaves] = [hall + 2, g.hi + 4.6];
  s.box((u0 + length) / 2, depth / 2 + 1, g.lo - 0.5, length - u0, depth - 2, eaves - g.lo + 0.5, STONE[3]);
  slateRoof(s, u0, length, 1, depth - 1, eaves, 4.6, STONE[3]);
  for (let u = u0 + 4; u < length - 2; u += 5) {
    s.box(u, 0.98, g.hi - 0.2, 3.6, 0.16, 3.6, GRANITE);
    s.box(u, 0.92, g.hi, 3, 0.16, 3.1, '#7d2f31');
  }
}

/** The village church: a granite nave under slate, and a square tower with a short spire. */
function bretonChurch(s: Site, length: number, depth: number, ground: Ground) {
  const g = ground(-6, length);
  const eaves = g.hi + 7;
  s.box(length / 2, depth / 2, g.lo - 0.5, length, depth, eaves - g.lo + 0.5, '#b8b0a4');
  slateRoof(s, 0, length, 0, depth, eaves, 6.5, '#b8b0a4');
  for (let u = 3; u < length - 1; u += 4) for (const v of [-0.04, depth + 0.04]) s.box(u, v, g.hi + 2, 1.2, 0.14, 3.4, GLASS);
  const [T, H] = [6, 17];
  s.box(-T / 2, depth / 2, g.lo - 0.5, T, T, g.hi - g.lo + H + 0.5, '#c1b9ad');
  for (const v of [depth / 2 - T / 2 - 0.04, depth / 2 + T / 2 + 0.04]) for (const o of [-1.2, 1.2]) s.box(-T / 2 + o, v, g.hi + H - 4.6, 1, 0.14, 3, '#3a3733');
  s.box(-T / 2, depth / 2, g.hi + H, T + 0.7, T + 0.7, 0.5, GRANITE);
  s.hipRoof(-T, 0, depth / 2 - T / 2, depth / 2 + T / 2, g.hi + H + 0.5, 12, 0, SLATE[0]);
}

// --- Oaks -----------------------------------------------------------------------------------------------

/** Broad oaks about `tall` m high on short trunks, as they grow in the hedgerows. */
function oaks(group: THREE.Group, points: P[], tall: number, ctx: LandmarkContext) {
  const crown = new THREE.IcosahedronGeometry(0.42, 1);
  crown.scale(1, 0.86, 1);
  crown.translate(0, 0.62, 0);
  const trunk = new THREE.CylinderGeometry(0.035, 0.055, 0.4, 5, 1, true);
  trunk.translate(0, 0.17, 0);
  const greens = ['#4d6b34', '#58763a', '#446030', '#647f40'];
  const m4 = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [name, geo] of [['Oaks', crown], ['OakTrunks', trunk]] as const) {
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), points.length);
    points.forEach(([x, z], k) => {
      const size = tall * (0.75 + hash2(k, 31) * 0.55);
      turn.setFromAxisAngle(up, hash2(k, 32) * Math.PI * 2);
      m4.compose(new THREE.Vector3(x, ctx.groundAt(x, z), z), turn, new THREE.Vector3(size * (0.9 + hash2(k, 33) * 0.35), size, size));
      inst.setMatrixAt(k, m4);
      inst.setColorAt(k, new THREE.Color(name === 'Oaks' ? greens[k % greens.length] : '#5d4c3c').offsetHSL(0, 0, (hash2(k, 34) - 0.5) * 0.04));
    });
    inst.name = name;
    inst.castShadow = name === 'Oaks';
    group.add(inst);
  }
}
