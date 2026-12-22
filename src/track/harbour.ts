/**
 * A waterfront for tracks beside the sea, from the `harbour` scenery tag: a
 * sheet of water, a paved quay along the shore, land on the far side, and a few
 * boats. Render only.
 *
 * The water is one coarse grid lying under everything. The terrain dips below it
 * inside the harbour's outline, and the quay covers the ragged edge where the
 * terrain goes down, so the shore is a clean line whatever the terrain's cells.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { HarbourTag } from './scenery';

type P2 = [number, number];
type V3 = [number, number, number];

export interface Harbour {
  /** Metres inland from the shore (negative out in the water). */
  inland(x: number, z: number): number;
  /** How wide the quay is at a place: wider far from the track, where the terrain is coarse. */
  quayWidth(x: number, z: number): number;
  /** Height of the terrain here, given the land's own height. */
  terrain(x: number, z: number, land: number): number;
}

/** Metres inland from a shore line, negative out in the water. */
export function inlandOf(shore: P2[], seaward: P2): (x: number, z: number) => number {
  // The water's outline: the shore, closed far out to sea.
  const [ox, oz] = seaward;
  const [first, last] = [shore[0], shore[shore.length - 1]];
  const outline: P2[] = [...shore, [last[0] + ox * 9000, last[1] + oz * 9000], [first[0] + ox * 9000, first[1] + oz * 9000]];
  return (x, z) => {
    let best = Infinity;
    for (let i = 0; i + 1 < shore.length; i++) {
      const [ax, az] = shore[i];
      const [dx, dz] = [shore[i + 1][0] - ax, shore[i + 1][1] - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    let wet = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [[xi, zi], [xj, zj]] = [outline[i], outline[j]];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) wet = !wet;
    }
    return wet ? -best : best;
  };
}

export function readHarbour(tag: HarbourTag, centre: P2): Harbour {
  const inland = inlandOf(tag.shore, tag.seaward);
  const quayWidth = (x: number, z: number) => 14 + Math.max(0, Math.hypot(x - centre[0], z - centre[1]) - 420) * 0.7;
  return {
    inland,
    quayWidth,
    terrain: (x, z, land) => (inland(x, z) < quayWidth(x, z) * 0.55 ? tag.level - 7 : land),
  };
}

/** A sheet of water out to the horizon, left out where `dry` says there is land over it. */
export function buildWater(group: THREE.Group, look: { level: number; colour: string; chop: number }, dry: (x: number, z: number) => boolean, centre: P2) {
  const [cx, cz] = centre;
  const water = new FlatBuilder();
  // Coarse, slightly uneven facets: they catch the light like a light chop, for almost no triangles.
  const cell = 85;
  const n = 36;
  const at = (i: number, j: number): V3 => {
    const [x, z] = [cx + (i - n) * cell + (hash2(i, j) - 0.5) * 40, cz + (j - n) * cell + (hash2(j, i + 7) - 0.5) * 40];
    return [x, look.level + (hash2(i + 3, j + 11) - 0.5) * look.chop, z];
  };
  const base = new THREE.Color(look.colour);
  for (let j = 0; j < n * 2; j++)
    for (let i = 0; i < n * 2; i++) {
      const x = cx + (i - n + 0.5) * cell;
      const z = cz + (j - n + 0.5) * cell;
      if (dry(x, z)) continue;
      const tint = (k: number) => base.clone().offsetHSL(0, 0, (hash2(i * 2 + k, j + 31) - 0.5) * 0.05);
      water.tri(at(i, j), at(i, j + 1), at(i + 1, j), tint(0));
      water.tri(at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), tint(1));
    }
  const sea = new THREE.Mesh(water.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.32, metalness: 0.1 }));
  sea.name = 'Water';
  group.add(sea);
}

export function buildHarbour(group: THREE.Group, tag: HarbourTag, h: Harbour, landY: number, centre: P2) {
  const [cx, cz] = centre;
  // No water under the city.
  buildWater(group, { level: tag.level, colour: tag.colour ?? '#4f8794', chop: 1.1 }, (x, z) => h.inland(x, z) > h.quayWidth(x, z) + 85, centre);

  // The quay: paving from the shore inland, a sea wall down to the water, a pale edge and a railing.
  const fb = new FlatBuilder();
  const { shore } = tag;
  const top = landY + 0.12;
  const miter = (i: number, w: number): P2 => {
    const dir = (a: P2, b: P2): P2 => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    const d0 = dir(shore[Math.max(0, i - 1)], shore[Math.max(1, i)]);
    const d1 = dir(shore[Math.min(shore.length - 2, i)], shore[Math.min(shore.length - 1, i + 1)]);
    const [mx, mz] = [d0[0] + d1[0], d0[1] + d1[1]];
    const l = Math.hypot(mx, mz) || 1;
    const k = w / Math.max(0.5, (mx * d1[0] + mz * d1[1]) / l);
    return [shore[i][0] - (mz / l) * k, shore[i][1] + (mx / l) * k];
  };
  for (let i = 0; i + 1 < shore.length; i++) {
    const [a, b] = [shore[i], shore[i + 1]];
    const strip = (wa: number, wb: number, y: number): [V3, V3] => {
      const [p, q] = [miter(i, wa), miter(i + 1, wb)];
      return [[p[0], y, p[1]], [q[0], y, q[1]]];
    };
    const [a0, b0] = strip(0, 0, top);
    const [a1, b1] = strip(1.2, 1.2, top);
    const [a2, b2] = strip(h.quayWidth(...a) * 1.15, h.quayWidth(...b) * 1.15, top);
    const [aw, bw] = strip(0, 0, tag.level - 2);
    fb.quad(a0, a1, b1, b0, '#d9d6cd');
    fb.quad(a1, a2, b2, b1, '#b4aea3');
    fb.quad(aw, a0, b0, bw, '#8f8b82');
    // A railing where it can be seen.
    if (Math.hypot((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cz) < 480) {
      const [ra, rb] = strip(0.8, 0.8, top);
      for (const y of [0.55, 1.05]) fb.wall(ra[0], ra[2], top + y, rb[0], rb[2], top + y, 0.07, 0.07, '#e4e6e7', '#e4e6e7', 0);
      const posts = Math.floor(Math.hypot(rb[0] - ra[0], rb[2] - ra[2]) / 6);
      for (let k = 0; k <= posts; k++) fb.box(ra[0] + ((rb[0] - ra[0]) * k) / posts, top, ra[2] + ((rb[2] - ra[2]) * k) / posts, 0, 0.1, 1.1, 0.1, '#e4e6e7');
    }
  }
  // The far side: a low slab of land with its own sea wall.
  const far = tag.farShore ?? [];
  for (let i = 0; i + 1 < far.length; i++) {
    const [a, b] = [far[i], far[i + 1]];
    const out = (p: P2): P2 => [p[0] + (p[0] - cx) * 1.6, p[1] + (p[1] - cz) * 1.6];
    const [c, d] = [out(b), out(a)];
    fb.quad([a[0], landY, a[1]], [b[0], landY, b[1]], [c[0], landY, c[1]], [d[0], landY, d[1]], '#8f9389');
    fb.quad([a[0], tag.level - 2, a[1]], [b[0], tag.level - 2, b[1]], [b[0], landY, b[1]], [a[0], landY, a[1]], '#9d998f');
  }
  for (const b of tag.boats ?? []) boat(fb, b.kind, b.x, b.z, b.yaw, tag.level);
  const land = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }));
  land.name = 'Quay';
  land.receiveShadow = true;
  group.add(land);
}

/** A green and white Star Ferry, or a junk with dark red sails. A few boxes and triangles each. */
function boat(fb: FlatBuilder, kind: 'ferry' | 'junk', x: number, z: number, yaw: number, level: number) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  /** u forwards, v to the side. */
  const p = (u: number, v: number, y: number): V3 => [x + s * u + c * v, level + y, z + c * u - s * v];
  const box = (u: number, y: number, len: number, h: number, w: number, col: string, topCol?: string) => {
    const [bx, , bz] = p(u, 0, 0);
    fb.box(bx, level + y, bz, yaw, w, h, len, col, topCol);
  };
  const hull = (L: number, W: number, H: number, bow: number, col: string) => {
    for (const v of [-1, 1]) {
      fb.quad(p(-L / 2, (v * W) / 2, H), p(L / 2, (v * W) / 2, H), p(L / 2 - bow * 0.5, v * W * 0.4, -0.5), p(-L / 2 + bow * 0.5, v * W * 0.4, -0.5), col);
      for (const e of [-1, 1]) fb.tri(p((e * L) / 2, (v * W) / 2, H), p(e * (L / 2 + bow), 0, H + 0.4), p(e * (L / 2 - bow * 0.5), v * W * 0.4, -0.5), col);
    }
  };
  if (kind === 'ferry') {
    hull(30, 9, 2.6, 4, '#1f5a41');
    box(0, 2.6, 32, 0.3, 9, '#e9e7df');
    box(0, 2.9, 27, 2.2, 8, '#2c6b4f');
    box(0, 5.1, 30, 0.35, 9, '#f1efe8');
    box(0, 5.4, 24, 2.1, 7.6, '#f1efe8');
    box(0, 6, 24.4, 0.9, 7.8, '#46585f');
    box(0, 7.5, 29, 0.3, 9, '#f6f5f0', '#dfe2dc');
    box(0, 7.8, 2.4, 3.4, 2, '#1c1d1f');
    for (const u of [-10, 10]) box(u, 7.8, 3, 1.8, 3.4, '#f1efe8');
  } else {
    hull(17, 5.4, 2.8, 3, '#6e3d25');
    box(-6, 2.8, 5, 1.8, 4.6, '#7c4a2d', '#a37a54');
    for (const [u, h, w] of [[5.5, 11, 5.5], [-0.5, 16, 8], [-7, 9, 4.5]]) {
      box(u, 2.5, 0.25, h + 1, 0.25, '#4b2d1e');
      for (let k = 0; k < 4; k++) {
        const [y0, y1] = [3.6 + (h * k) / 4, 3.6 + (h * (k + 1)) / 4 - 0.12];
        const wide = (y: number) => w * (1 - ((y - 3.6) / h) * 0.45);
        fb.quad(p(u - wide(y0) * 0.55, 0.5, y0), p(u + wide(y0) * 0.45, 0.2, y0), p(u + wide(y1) * 0.45, 0.2, y1), p(u - wide(y1) * 0.55, 0.5, y1), k % 2 ? '#a92a26' : '#b8332c');
      }
    }
  }
}
