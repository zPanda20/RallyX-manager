/**
 * The Angola track's own pieces (track 12): the round race-control house,
 * baobabs, Angolan flags, and the fishing boats and straw parasols on the beach.
 * Render only. The house borrows from real places:
 *
 *  - its shape is the jango, the round Chokwe meeting house: a big conical
 *    thatched roof on posts, with open walls of wooden stakes;
 *  - the pattern on its wall and forecourt is in the style of sona, the sand
 *    drawings of eastern Angola: one line looping round a grid of dots. It is
 *    worked out here (the "plaited mat"), not a copy of a drawing with a story;
 *  - the concrete sun-shades are Luanda's 1960s architecture;
 *  - the spire is a nod to the Agostinho Neto mausoleum.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];

const EARTH = '#a8482c';
const CONCRETE = '#ddd6c8';
const CONCRETE_SHADE = '#c9c1b1';
const WOOD = '#6d4a30';
const GOLD = '#f2b53a';
const CREAM = '#f7eedc';

/** One line round every dot of a p x q grid, bouncing off the edges. It closes up as a single loop when p and q share no factor. */
function sonaLine(p: number, q: number): P[] {
  const out: P[] = [];
  let [x, y, dx, dy] = [1, 0, 1, 1];
  do {
    out.push([x, y]);
    if (x + dx > 2 * p || x + dx < 0) dx = -dx;
    if (y + dy > 2 * q || y + dy < 0) dy = -dy;
    x += dx;
    y += dy;
  } while (!(x === 1 && y === 0) && out.length < 4 * p * q);
  return out;
}

/** Draw it with its corner at (ox, oy), `u` px from a dot to the line's nearest crossing. */
function drawSona(g: CanvasRenderingContext2D, p: number, q: number, ox: number, oy: number, u: number, width: number, line: string, dots: string) {
  const s = sonaLine(p, q);
  const n = s.length;
  const at = (i: number): P => [ox + s[(i + n) % n][0] * u, oy + s[(i + n) % n][1] * u];
  const mid = (i: number): P => [(at(i)[0] + at(i + 1)[0]) / 2, (at(i)[1] + at(i + 1)[1]) / 2];
  g.strokeStyle = line;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(...mid(0));
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(...at(i), ...mid(i));
  g.stroke();
  g.fillStyle = dots;
  for (let i = 0; i < p; i++)
    for (let j = 0; j < q; j++) {
      g.beginPath();
      g.arc(ox + (2 * i + 1) * u, oy + (2 * j + 1) * u, width * 1.15, 0, Math.PI * 2);
      g.fill();
    }
}

function painted(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 1, transparent: true, alphaTest: 0.5 });
}

/** Radius of the painted forecourt round the house (m). */
const COURT = 19;

/** The race-control house, centred in its footprint: about 26 m across the roof and 41 m to the tip. */
export function jango(group: THREE.Group, s: Site, length: number, depth: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const [cx, cz] = s.at(length / 2, depth / 2);
  const y0 = ctx.groundAt(cx, cz);
  const fb = s.fb;
  const at = (a: number, r: number, h: number): V3 => [cx + Math.cos(a) * r, y0 + h, cz + Math.sin(a) * r];
  const TURN = Math.PI * 2;
  /** A band of `n` faces from radius r0 at height h0 to r1 at h1. */
  const band = (n: number, r0: number, h0: number, r1: number, h1: number, a: string, b = a) => {
    for (let k = 0; k < n; k++) fb.quad(at((k / n) * TURN, r0, h0), at(((k + 1) / n) * TURN, r0, h0), at(((k + 1) / n) * TURN, r1, h1), at((k / n) * TURN, r1, h1), k % 2 ? a : b);
  };
  /** Upright boxes round a circle: `along` wide round it, `out` deep. */
  const ring = (n: number, r: number, h0: number, h: number, along: number, out: number, colour: string, skip = (_: number) => false) => {
    for (let k = 0; k < n; k++) {
      if (skip(k)) continue;
      const a = (k / n) * TURN;
      const [x, y, z] = at(a, r, h0);
      fb.box(x, y, z, -a, out, h, along, colour);
    }
  };
  // The plinth, the open ground floor behind its ring of stakes, and the posts that carry the roof.
  band(28, 11.9, -0.8, 11.6, 0.5, CONCRETE_SHADE);
  band(28, 11.6, 0.5, 0, 0.5, CONCRETE);
  band(16, 5, 0.5, 5, 3.7, '#7f3823', '#74321f');
  ring(110, 8.7, 0.5, 3.2, 0.2, 0.2, WOOD, (k) => k % 22 < 5);
  ring(14, 11.1, 0.5, 8.2, 0.42, 0.42, '#59392a');
  // The painted wall sits between two concrete rims.
  band(36, 9.3, 3.6, 9.75, 3.6, CONCRETE_SHADE);
  band(36, 9.75, 3.6, 9.75, 3.9, CONCRETE);
  band(36, 9.75, 3.9, 9.3, 3.9, CONCRETE);
  band(36, 9.3, 6.8, 9.95, 6.8, CONCRETE_SHADE);
  band(36, 9.95, 6.8, 9.95, 7.05, CONCRETE);
  band(36, 9.95, 7.05, 8.6, 7.05, CONCRETE);
  // Race control: glass all round, behind upright concrete shades.
  band(28, 8.6, 7.05, 8.6, 9.3, '#27506a', '#2f5b76');
  ring(56, 9.4, 7.05, 2.4, 0.13, 0.95, CONCRETE);
  // Thatch in five layers, each overhanging the next.
  const R = [13.2, 10.9, 8.6, 6.3, 4.1, 1.7];
  const THATCH = ['#a98a4e', '#b99a5a', '#c4a765', '#b39352', '#a58548'];
  for (let i = 0; i < 5; i++) {
    const h = 8.6 + i * 1.65;
    band(26, R[i], h, R[i + 1] - 0.1, h + 1.95, THATCH[i], new THREE.Color(THATCH[i]).multiplyScalar(0.94).getStyle());
    if (i) band(26, R[i], h, R[i] - 0.6, h, '#6f5630');
  }
  band(26, R[0], 8.6, 8.6, 9.2, '#5f4526', '#574022');
  // The spire: four fins that sweep up to a point, out of a gold ring.
  band(20, 2.5, 17, 2.9, 17.6, GOLD);
  band(20, 2.9, 17.6, 0, 17.6, '#e3a52c');
  const fin: P[] = [[2.3, 17.5], [1.35, 20.5], [0.85, 24], [0.6, 28], [0.5, 32], [0.14, 39.5]];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TURN + Math.PI / 4;
    const [nx, nz] = [-Math.sin(a) * 0.25, Math.cos(a) * 0.25];
    const q = (r: number, h: number, side: number): V3 => [cx + Math.cos(a) * r + nx * side, y0 + h, cz + Math.sin(a) * r + nz * side];
    for (let i = 0; i + 1 < fin.length; i++) {
      const [[r0, h0], [r1, h1]] = [fin[i], fin[i + 1]];
      for (const side of [-1, 1]) fb.quad(q(0, h0, side), q(r0, h0, side), q(r1, h1, side), q(0, h1, side), CONCRETE);
      fb.quad(q(r0, h0, -1), q(r0, h0, 1), q(r1, h1, 1), q(r1, h1, -1), CONCRETE_SHADE);
    }
  }
  band(5, 0.16, 39.3, 0, 42, '#c9362a');

  const wall = painted(4096, 256, (g) => {
    g.fillStyle = EARTH;
    g.fillRect(0, 0, 4096, 256);
    g.fillStyle = CREAM;
    g.fillRect(0, 8, 4096, 7);
    g.fillRect(0, 241, 4096, 7);
    const n = 9;
    const w = 4096 / n;
    for (let i = 0; i < n; i++) {
      drawSona(g, 7, 3, i * w + (w - 14 * 29) / 2, 128 - 3 * 29, 29, 8, CREAM, GOLD);
      g.fillStyle = '#1f1a17';
      g.fillRect(i * w - 5, 15, 10, 226);
    }
  });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(9.3, 9.3, 2.9, 40, 1, true), wall);
  drum.position.set(cx, y0 + 5.35, cz);
  const court = new THREE.Mesh(
    new THREE.RingGeometry(11, COURT, 48),
    painted(1024, 1024, (g) => {
      g.beginPath();
      g.arc(512, 512, 510, 0, Math.PI * 2);
      g.fillStyle = '#b5532f';
      g.fill();
      for (let i = 0; i < 14; i++) {
        g.save();
        g.translate(512, 512);
        g.rotate((i / 14) * Math.PI * 2);
        drawSona(g, 3, 2, 338, -46, 23, 6.5, CREAM, '#2a1c16');
        g.restore();
      }
    }),
  );
  court.rotation.x = -Math.PI / 2;
  court.position.set(cx, y0 + 0.1, cz);
  for (const m of [drum, court]) {
    m.name = 'Jango';
    m.receiveShadow = true;
    group.add(m);
  }
  drum.castShadow = true;
  // People round the forecourt, and a few in the shade inside.
  for (let i = 0; i < 90; i++) {
    const a = rng() * TURN;
    const r = i < 72 ? 12.6 + rng() * 5.8 : 6 + rng() * 2;
    const [x, , z] = at(a, r, 0);
    if (ctx.drivableDist(x, z) > 4) crowd.push({ x, y: y0 + (r < 11 ? 0.5 : 0.1), z, yaw: rng() * TURN });
  }
}

/** Baobabs `height` m tall: a fat bottle of a trunk, stubby branches and a thin, flat crown. One draw call. */
export function baobabs(group: THREE.Group, points: P[], height: number, ctx: LandmarkContext) {
  const fb = new FlatBuilder();
  const N = 8;
  const ring = (k: number, r: number, y: number): V3 => {
    const bulge = r * (1 + 0.14 * Math.sin(k * 2.4));
    return [Math.cos((k / N) * Math.PI * 2) * bulge, y, Math.sin((k / N) * Math.PI * 2) * bulge];
  };
  const trunk: P[] = [[0.19, -0.05], [0.14, 0.08], [0.145, 0.25], [0.13, 0.42], [0.09, 0.55], [0.04, 0.63]];
  for (let i = 0; i + 1 < trunk.length; i++)
    for (let k = 0; k < N; k++) {
      const [[r0, h0], [r1, h1]] = [trunk[i], trunk[i + 1]];
      fb.quad(ring(k + 1, r0, h0), ring(k, r0, h0), ring(k, r1, h1), ring(k + 1, r1, h1), (k + i) % 2 ? '#94765f' : '#876a55');
    }
  for (let b = 0; b < 7; b++) {
    const a = b * 0.92;
    const reach = 0.24 + hash2(b, 3) * 0.13;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const tip: V3 = [c * reach, 0.72 + hash2(b, 4) * 0.12, s * reach];
    // A branch: three sides tapering to a point.
    for (let k = 0; k < 3; k++) {
      const e = (j: number): V3 => {
        const t = (j / 3) * Math.PI * 2;
        return [c * 0.06 - s * Math.cos(t) * 0.032, 0.54 + Math.sin(t) * 0.035, s * 0.06 + c * Math.cos(t) * 0.032];
      };
      fb.tri(e(k), e(k + 1), tip, '#83674f');
    }
    // Leaves: a flat six-sided cushion on each branch.
    const w = 0.12 + hash2(b, 5) * 0.05;
    const rim = (k: number): V3 => {
      const t = (k / 6) * Math.PI * 2;
      return [tip[0] + Math.cos(t) * w, tip[1] + 0.01 * (k % 2), tip[2] + Math.sin(t) * w];
    };
    for (let k = 0; k < 6; k++) {
      fb.tri(rim(k + 1), rim(k), [tip[0], tip[1] + 0.062, tip[2]], k % 2 ? '#7d9450' : '#6f8746');
      fb.tri(rim(k), rim(k + 1), [tip[0], tip[1] - 0.03, tip[2]], '#5b7039');
    }
  }
  const inst = new THREE.InstancedMesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }), points.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  points.forEach(([x, z], i) => {
    const h = height * (0.88 + hash2(i, 41) * 0.24);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(i, 42) * 6.3);
    m4.compose(new THREE.Vector3(x, ctx.groundAt(x, z), z), q, new THREE.Vector3(h, h * (0.95 + hash2(i, 43) * 0.15), h));
    inst.setMatrixAt(i, m4);
  });
  inst.name = 'Baobabs';
  inst.castShadow = true;
  inst.receiveShadow = true;
  group.add(inst);
}

/** Angolan flags about 12 m apart: red over black, with the emblem as a yellow half cogwheel and star. */
export function angolaFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 11.5, '#e8eaeb');
    const sway = 0.3 + hash2(k, 11) * 0.5;
    const [W, H] = [4, 2.6];
    const at = (a: number, h: number, off = 0) => s.p(u + 0.1 + a * W, a * sway + off, y + 8 + h * H);
    s.fb.quad(at(0, 0.5), at(1, 0.5), at(1, 1), at(0, 1), '#cc092f');
    s.fb.quad(at(0, 0), at(1, 0), at(1, 0.5), at(0, 0.5), '#17181a');
    for (const off of [-0.05, 0.05]) {
      const dot = (t: number, r: number): V3 => at(0.5 + Math.cos(t) * r * (H / W), 0.5 + Math.sin(t) * r, off);
      for (let i = 0; i < 6; i++) {
        const [t0, t1] = [-2.1 + i * 0.45, -2.1 + (i + 1) * 0.45];
        s.fb.quad(dot(t0, 0.2), dot(t1, 0.2), dot(t1, 0.28), dot(t0, 0.28), '#ffcb00');
      }
      s.fb.quad(at(0.47, 0.54, off), at(0.53, 0.54, off), at(0.53, 0.66, off), at(0.47, 0.66, off), '#ffcb00');
    }
  }
}

/** A painted wooden fishing boat, 8 m long, its keel at height y. */
export function dugout(fb: FlatBuilder, x: number, z: number, yaw: number, y: number, seed: number) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const p = (along: number, across: number, h: number): V3 => [x + s * along + c * across, y + h, z + c * along - s * across];
  const paint = ['#1f7fb8', '#d8432f', '#f2b53a', '#2e8b6a', '#f3efe4'];
  const k = Math.abs(seed) % 5;
  // Hull sections: how far along, half the beam, and the height of the gunwale.
  const hull: [number, number, number][] = [[-4, 0.25, 1.15], [-2.4, 0.85, 0.85], [0, 1, 0.75], [2.4, 0.8, 0.95], [4.3, 0.08, 1.7]];
  for (let i = 0; i + 1 < hull.length; i++) {
    const [[a0, w0, h0], [a1, w1, h1]] = [hull[i], hull[i + 1]];
    for (const e of [-1, 1]) {
      fb.quad(p(a0, e * w0 * 0.4, 0), p(a1, e * w1 * 0.4, 0), p(a1, e * w1 * 0.85, h1 * 0.6), p(a0, e * w0 * 0.85, h0 * 0.6), paint[k]);
      fb.quad(p(a0, e * w0 * 0.85, h0 * 0.6), p(a1, e * w1 * 0.85, h1 * 0.6), p(a1, e * w1, h1), p(a0, e * w0, h0), paint[(k + 2) % 5]);
    }
    fb.quad(p(a0, -w0 * 0.8, h0 * 0.5), p(a0, w0 * 0.8, h0 * 0.5), p(a1, w1 * 0.8, h1 * 0.5), p(a1, -w1 * 0.8, h1 * 0.5), '#8a6240');
  }
  for (const a of [-1.8, 1]) fb.quad(p(a, -0.85, 0.72), p(a, 0.85, 0.72), p(a + 0.4, 0.85, 0.72), p(a + 0.4, -0.85, 0.72), '#a77b50');
}

/** Boats drawn up on the sand. */
export function beachBoats(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => dugout(fb, x, z, 1.2 + hash2(k, 51) * 0.8, ctx.groundAt(x, z) - 0.05, k));
}

/** Straw parasols on the beach. */
export function parasols(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const y = ctx.groundAt(x, z);
    fb.box(x, y - 0.3, z, 0, 0.12, 2.9, 0.12, WOOD);
    const at = (i: number): V3 => [x + Math.cos((i / 7) * Math.PI * 2) * 1.7, y + 2.1, z + Math.sin((i / 7) * Math.PI * 2) * 1.7];
    for (let i = 0; i < 7; i++) fb.tri(at(i + 1), at(i), [x, y + 3, z], (i + k) % 2 ? '#c9a95f' : '#b8964d');
  });
}
