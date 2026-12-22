/**
 * The far backdrop of a track: a landmark mountain on the horizon and clouds in
 * the sky, from the `mountain`, `peaks` and `clouds` scenery tags. Render only.
 *
 * It ignores the fog and carries its own haze (colours fade towards the sky at
 * the foot), so it keeps its outline however far away it stands.
 */
import * as THREE from 'three';
import { createRng, hash2 } from '../sim/rng';
import { FlatBuilder } from './flatBuilder';
import type { CloudsTag, MountainTag, PeaksTag } from './scenery';

type V3 = [number, number, number];

/**
 * Table Mountain's skyline from the north, left to right: [across, height], both
 * as shares of the mountain's width and height. A long left shoulder, a small
 * peak, the flat table, then the cliff at the right.
 */
const TABLE: [number, number][] = [
  [-0.62, 0], [-0.56, 0.08], [-0.5, 0.15], [-0.44, 0.22], [-0.4, 0.36], [-0.36, 0.52], [-0.325, 0.72], [-0.3, 0.86], [-0.275, 0.99], [-0.25, 1], [-0.225, 0.955],
  [-0.18, 0.96], [-0.13, 0.945], [-0.08, 0.95], [-0.03, 0.94], [0.02, 0.945], [0.07, 0.95], [0.12, 0.94], [0.17, 0.945], [0.22, 0.94], [0.27, 0.935], [0.3, 0.92],
  [0.32, 0.8], [0.35, 0.72], [0.38, 0.62], [0.41, 0.45], [0.45, 0.31], [0.5, 0.18], [0.56, 0.08], [0.62, 0],
];

export function buildBackdrop(group: THREE.Group, mountain: MountainTag | null, peaks: PeaksTag | null, clouds: CloudsTag | null, sky: string, centre: V3) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, fog: false });
  const skyC = new THREE.Color(sky);
  const add = (fb: FlatBuilder, name: string, material: THREE.Material) => {
    if (fb.empty) return;
    const m = new THREE.Mesh(fb.build(), material);
    m.name = name;
    group.add(m);
  };
  const cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, fog: false, emissive: '#c3cfdb', emissiveIntensity: 0.5 });
  const puffs = new FlatBuilder();
  const [cx, cy, cz] = centre;

  if (mountain) {
    const fb = new FlatBuilder();
    const { bearing, distance, width, height } = mountain;
    // d points at the mountain, r to the right of that as you look at it.
    const [dx, dz] = [Math.sin(bearing), -Math.cos(bearing)];
    const [rx, rz] = [-dz, dx];
    /** u across (m, right positive), v deeper (m, away from the track), y up. */
    const at = (u: number, v: number, y: number): V3 => [cx + dx * (distance + v) + rx * u, cy + y, cz + dz * (distance + v) + rz * u];
    const rock = new THREE.Color(mountain.colour ?? '#7390b3');
    const hazed = (h: number, jitter: number, lift = 0) => rock.clone().offsetHSL(0, 0, jitter + lift).lerp(skyC, 0.62 * Math.pow(1 - Math.min(1, h), 1.5) + 0.16);

    // The skyline, filled in to one column about every 1.6% of the width.
    const cols: { u: number; h: number }[] = [];
    for (let i = 0; i + 1 < TABLE.length; i++) {
      const [a, b] = [TABLE[i], TABLE[i + 1]];
      const n = Math.max(1, Math.round((b[0] - a[0]) / 0.018));
      for (let k = 0; k < n; k++) cols.push({ u: a[0] + ((b[0] - a[0]) * k) / n, h: a[1] + ((b[1] - a[1]) * k) / n });
    }
    cols.push({ u: TABLE[TABLE.length - 1][0], h: 0 });
    // Rows from the foot up: scree slope, foot of the cliffs, a ledge, the rim, the back of the table.
    // Gullies cut into the cliffs so the faces catch the light differently.
    const rows = cols.map(({ u, h }, i) => {
      const gully = (hash2(i, 5) - 0.5) * 2;
      const spur = Math.sin(i * 0.55) * 0.5 + (hash2(i >> 1, 9) - 0.5);
      const H = h * height * (1 + (hash2(i, 3) - 0.5) * 0.012);
      const U = u * width;
      return [
        at(U * 1.04, -height * (1.25 + spur * 0.25), -30),
        at(U * 1.02, -height * (0.72 + spur * 0.18), H * (0.26 + 0.05 * gully)),
        at(U, -height * (0.36 + spur * 0.12), H * (0.55 + 0.05 * hash2(i, 13))),
        at(U, -height * (0.25 + spur * 0.08 + gully * 0.05), H * 0.79),
        at(U, -height * (0.17 + gully * 0.05), H),
        at(U, height * 0.7, H * 0.97),
        at(U, height * 1.2, -30),
      ] as V3[];
    });
    for (let i = 0; i + 1 < rows.length; i++) {
      for (let r = 0; r + 1 < rows[i].length; r++) {
        const [a, b, c, d] = [rows[i][r], rows[i + 1][r], rows[i + 1][r + 1], rows[i][r + 1]];
        const h = (a[1] + b[1] + c[1] + d[1] - 4 * cy) / 4 / height;
        // Greener, softer slopes below; bare rock with darker gullies above.
        const col = hazed(h, (hash2(i, r + 20) - 0.5) * (r >= 2 ? 0.05 : 0.03), r < 2 ? 0.03 : 0);
        fb.tri(a, b, c, col);
        fb.tri(a, c, d, hazed(h, (hash2(i, r + 40) - 0.5) * 0.05, r < 2 ? 0.03 : 0));
      }
    }
    // Lion's Head: a pointed peak on its own to the right, with a long low shoulder.
    const cone = (u: number, v: number, R: number, h: number, seed: number) => {
      const n = 9;
      const ring = (k: number, f: number, y: number) => {
        const a = ((k % n) / n) * Math.PI * 2;
        const q = R * f * (0.85 + hash2(seed, k % n) * 0.3);
        return at(u + Math.cos(a) * q, v + Math.sin(a) * q, y);
      };
      for (let k = 0; k < n; k++) {
        const j = (hash2(seed + 3, k) - 0.5) * 0.06;
        fb.quad(ring(k, 1, -30), ring(k + 1, 1, -30), ring(k + 1, 0.36, h * 0.52), ring(k, 0.36, h * 0.52), hazed((h * 0.2) / height, j, 0.03));
        fb.quad(ring(k, 0.36, h * 0.52), ring(k + 1, 0.36, h * 0.52), ring(k + 1, 0.13, h * 0.9), ring(k, 0.13, h * 0.9), hazed((h * 0.7) / height, j));
        fb.tri(ring(k, 0.13, h * 0.9), ring(k + 1, 0.13, h * 0.9), at(u, v, h), hazed(h / height, j));
      }
    };
    cone(width * 0.74, -height * 0.2, width * 0.13, height * 0.62, 61);
    cone(width * 0.9, -height * 0.2, width * 0.15, height * 0.3, 67);
    add(fb, 'Mountain', mat);

    // The tablecloth: cloud lying along the top and spilling a little over the front.
    if (mountain.cloud) {
      const rng = createRng(907);
      const [from, to] = mountain.cloud;
      for (let u = from; u < to; u += 0.022) {
        const edge = Math.min(1, (u - from) / 0.1, (to - u) / 0.1);
        const s = height * (0.07 + 0.09 * edge) * (0.8 + rng() * 0.5);
        puff(puffs, at(u * width, -height * (0.05 + rng() * 0.14), height * (0.95 + rng() * 0.05)), s * 1.7, s * 0.75, rng, 1);
        if (rng() < 0.5 * edge) puff(puffs, at((u + 0.01) * width, -height * (0.2 + rng() * 0.08), height * (0.84 + rng() * 0.08)), s * 1.1, s * 0.45, rng, 1);
      }
    }
  }

  if (peaks) {
    const fb = new FlatBuilder();
    snowyPeaks(fb, peaks, centre, skyC);
    add(fb, 'Peaks', mat);
  }

  if (clouds) {
    const rng = createRng(433);
    for (let i = 0; i < clouds.count; i++) {
      const a = (i / clouds.count + rng() * 0.05) * Math.PI * 2;
      const d = 2300 + rng() * 1400;
      const y = cy + 620 + rng() * 560;
      const w = 70 + rng() * 110;
      const n = 3 + Math.floor(rng() * 4);
      const [tx, tz] = [-Math.sin(a), Math.cos(a)];
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * w * 0.8;
        const f = 1 - Math.abs(k - (n - 1) / 2) / n;
        puff(puffs, [cx + Math.cos(a) * d + tx * o, y + rng() * 14, cz + Math.sin(a) * d + tz * o], w * f, w * 0.34 * f, rng, 0);
      }
    }
  }
  add(puffs, 'Clouds', cloudMat);
}

/**
 * Two rings of alpine peaks, the nearer one lower, and a tall horn like the
 * Matterhorn standing alone to the north. Each peak is a rough pyramid in three
 * bands; faces above the snow line are white, with bare rock where it is steepest.
 */
function snowyPeaks(fb: FlatBuilder, { distance, height }: PeaksTag, [cx, cy, cz]: V3, sky: THREE.Color) {
  const rng = createRng(1811);
  const FOOT = -260;
  const rock = new THREE.Color('#6d7a8c');
  const forest = new THREE.Color('#5a7568');
  const snow = new THREE.Color('#f7fafd');
  const peak = (bearing: number, d: number, h: number, r: number, seed: number, lean = 0) => {
    const [px, pz] = [cx + Math.sin(bearing) * d, cz - Math.cos(bearing) * d];
    const N = 9;
    const turn = hash2(seed, 1) * Math.PI;
    /** Ridges stand out from the peak and gullies cut in, in turn. */
    const at = (k: number, f: number, y: number): V3 => {
      const a = turn + ((k % N) / N) * Math.PI * 2;
      const q = r * f * (k % N % 2 ? 0.74 : 1.12) * (0.85 + hash2(seed, (k % N) + 5) * 0.3);
      return [px + Math.cos(a) * q + lean * y, cy + y, pz + Math.sin(a) * q];
    };
    const bands: [number, number][] = [[1, FOOT], [0.55, h * 0.3], [0.27, h * 0.63], [0.1, h * 0.87]];
    const top: V3 = [px + lean * h * 1.25, cy + h, pz];
    const face = (a: V3, b: V3, c: V3, j: number) => {
      const y = (a[1] + b[1] + c[1]) / 3 - cy;
      const line = height * (0.22 + 0.14 * hash2(seed, j + 30));
      const col = (y > line ? (hash2(seed, j + 60) < 0.13 ? rock : snow) : y > height * 0.12 ? rock : forest).clone();
      col.offsetHSL(0, 0, (hash2(seed, j + 90) - 0.5) * 0.05);
      fb.tri(a, b, c, col.lerp(sky, 0.08 + 0.55 * Math.pow(1 - Math.min(1, Math.max(0, y / height)), 2)));
    };
    for (let k = 0; k < N; k++) {
      for (let b = 0; b + 1 < bands.length; b++) {
        // Break the bands up, so the snow line isn't a ring.
        const jag = (q: number, i: number) => (i === 0 ? 0 : (hash2(seed + i * 7, q % N) - 0.5) * h * 0.13);
        const [[f0, y0], [f1, y1]] = [bands[b], bands[b + 1]];
        const [p, q, u, v] = [at(k, f0, y0 + jag(k, b)), at(k + 1, f0, y0 + jag(k + 1, b)), at(k + 1, f1, y1 + jag(k + 1, b + 1)), at(k, f1, y1 + jag(k, b + 1))];
        face(p, q, u, k * 8 + b * 2);
        face(p, u, v, k * 8 + b * 2 + 1);
      }
      const last = bands[bands.length - 1];
      const jag = (q: number) => (hash2(seed + 21, q % N) - 0.5) * h * 0.13;
      face(at(k, last[0], last[1] + jag(k)), at(k + 1, last[0], last[1] + jag(k + 1)), top, k * 8 + 7);
    }
  };
  const ring = (count: number, d: number, h: number, r: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const bearing = ((i + (rng() - 0.5) * 0.7) / count) * Math.PI * 2;
      peak(bearing, d * (0.94 + rng() * 0.12), h * (0.55 + 0.45 * rng()), r * (0.8 + rng() * 0.45), seed + i);
    }
  };
  ring(17, distance * 1.22, height, height * 0.95, 300);
  ring(15, distance, height * 0.62, height * 0.8, 500);
  peak(-0.22, distance * 1.05, height * 1.3, height * 0.58, 700, -0.09);
}

/** One faceted cloud puff: a squashed icosahedron, white on top and grey-blue underneath. */
function puff(fb: FlatBuilder, [x, y, z]: V3, r: number, h: number, rng: () => number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  const turn = rng() * Math.PI;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const v = (i: number): V3 => {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    return [x + (px * c - pz * s) * r, y + py * h, z + (px * s + pz * c) * r];
  };
  for (let i = 0; i < p.count; i += 3) {
    const up = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    fb.tri(v(i), v(i + 1), v(i + 2), new THREE.Color('#aebccb').lerp(new THREE.Color('#ffffff'), Math.min(1, Math.max(0, up * 0.9 + 0.55))));
  }
  g.dispose();
}
