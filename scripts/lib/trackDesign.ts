/**
 * Helpers for tracks designed from scratch, with no drawing to trace: a route is
 * a list of corners in metres, [x, z, radius], joined by straights and rounded
 * off with arcs, and the ground is fitted to heights set along it. Taken from
 * make-track-11.ts so other custom tracks can share them.
 */
export type P = [number, number];
/** A corner: where the straights either side of it would meet, and its radius. */
export type Corner = [number, number, number];

export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const unit = (a: P, b: P): P => [(b[0] - a[0]) / dist(a, b), (b[1] - a[1]) / dist(a, b)];


/** The arc that rounds off a corner: its centre, radius, the bearing of its apex and half the angle it spans. */
export function arcOf(prev: Corner, c: Corner, next: Corner) {
  const at: P = [c[0], c[1]];
  const u = unit(at, [prev[0], prev[1]]);
  const v = unit(at, [next[0], next[1]]);
  const half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2;
  const w = unit([0, 0], [u[0] + v[0], u[1] + v[1]]);
  const centre: P = [at[0] + (w[0] * c[2]) / Math.sin(half), at[1] + (w[1] * c[2]) / Math.sin(half)];
  return { centre, from: [at[0] + (u[0] * c[2]) / Math.tan(half), at[1] + (u[1] * c[2]) / Math.tan(half)] as P, apex: Math.atan2(-w[1], -w[0]), span: Math.PI / 2 - half };
}

/** Straights and arcs through the corners, as a dense line. */
export function rounded(corners: Corner[], closed: boolean): P[] {
  const out: P[] = [];
  corners.forEach((c, i) => {
    if (c[2] === 0 || (!closed && (i === 0 || i === corners.length - 1))) {
      out.push([c[0], c[1]]);
      return;
    }
    const arc = arcOf(corners[(i + corners.length - 1) % corners.length], c, corners[(i + 1) % corners.length]);
    const n = Math.max(3, Math.ceil(2 * arc.span * c[2]));
    const start = Math.atan2(arc.from[1] - arc.centre[1], arc.from[0] - arc.centre[0]);
    // Turn the way that passes the apex.
    const turn = Math.sin(arc.apex - start) > 0 ? 1 : -1;
    for (let k = 0; k <= n; k++) {
      const a = start + (turn * 2 * arc.span * k) / n;
      out.push([arc.centre[0] + Math.cos(a) * c[2], arc.centre[1] + Math.sin(a) * c[2]]);
    }
  });
  return out;
}

/** A flowing line through hand-placed points (centripetal Catmull-Rom), for roads traced from a real place. */
export function splined(p: P[], closed: boolean, steps = 40): P[] {
  const n = p.length;
  const beyond = (a: P, b: P): P => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const at = (i: number): P => (closed ? p[(i + n) % n] : i < 0 ? beyond(p[0], p[1]) : i >= n ? beyond(p[n - 1], p[n - 2]) : p[i]);
  const mix = (a: P, b: P, ta: number, tb: number, u: number): P => [a[0] + ((b[0] - a[0]) * (u - ta)) / (tb - ta), a[1] + ((b[1] - a[1]) * (u - ta)) / (tb - ta)];
  const out: P[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const q = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t = [0];
    for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.sqrt(dist(q[k - 1], q[k])));
    for (let k = 0; k < steps; k++) {
      const u = t[1] + ((t[2] - t[1]) * k) / steps;
      const [a, b, c] = [0, 1, 2].map((j) => mix(q[j], q[j + 1], t[j], t[j + 1], u));
      out.push(mix(mix(a, b, t[0], t[2], u), mix(b, c, t[1], t[3], u), t[1], t[2], u));
    }
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}

/** The same line with points `step` metres apart. */
export function resampled(line: P[], closed: boolean, step = 1): P[] {
  const pts = closed ? [...line, line[0]] : line;
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + dist(pts[i - 1], pts[i]));
  const total = s[s.length - 1];
  const n = Math.round(total / step);
  const out: P[] = [];
  let i = 0;
  for (let k = 0; k < (closed ? n : n + 1); k++) {
    const d = (k * total) / n;
    while (i < pts.length - 2 && s[i + 1] < d) i++;
    const t = (d - s[i]) / Math.max(1e-9, s[i + 1] - s[i]);
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]);
  }
  return out;
}

/** Gaussian smoothing, `sigma` samples wide. An open run keeps its ends. */
export function smoothed(v: number[], sigma: number, closed: boolean): number[] {
  const n = v.length;
  const m = Math.ceil(sigma * 3);
  // Beyond an open end the run is mirrored through its end point.
  const at = (i: number) => (closed ? v[(i + n * 4) % n] : i < 0 ? 2 * v[0] - v[Math.min(n - 1, -i)] : i >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)] : v[i]);
  return v.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -m; k <= m; k++) {
      const w = Math.exp(-(k * k) / (2 * sigma * sigma));
      sum += w * at(i + k);
      weight += w;
    }
    return sum / weight;
  });
}
/** Ease the straights into the arcs, as a road builder would. */
export function eased(line: P[], sigma: number, closed: boolean): P[] {
  const xs = smoothed(line.map((p) => p[0]), sigma, closed);
  const zs = smoothed(line.map((p) => p[1]), sigma, closed);
  return resampled(xs.map((x, i): P => [x, zs[i]]), closed);
}

export const nearest = (line: P[], p: P) => line.reduce((best, q, i) => (dist(q, p) < dist(line[best], p) ? i : best), 0);

/** Control points about 6 m apart along a line. */
export const control = (line: P[], closed: boolean): P[] => {
  const pts = line.filter((_, i) => i % 6 === 0 && (closed ? line.length - i > 3 : line.length - 1 - i > 3));
  return (closed ? pts : [...pts, line[line.length - 1]]).map(([x, z]) => [round(x), round(z)]);
};

/** Solve A x = b (symmetric, positive definite) by elimination. */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      if (f === 0) continue;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = b[i];
    for (let c = i + 1; c < n; c++) v -= A[i][c] * x[c];
    x[i] = v / A[i][i];
  }
  return x;
}

/** A place where the ground should be `h` metres high; `w` is how much it matters. */
export interface Sample {
  x: number;
  z: number;
  h: number;
  w: number;
}

/** The ground as a level plain with smooth bumps, shaped by fitting it to samples. */
export class GroundFit {
  readonly bumps: { x: number; z: number; r: number; h: number }[] = [];
  constructor(readonly level: number) {}

  at(x: number, z: number): number {
    let h = this.level;
    for (const b of this.bumps) {
      const d2 = ((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r);
      if (d2 < 9) h += b.h * Math.exp(-d2);
    }
    return h;
  }

  /** Add a lattice of bumps that brings the ground closer to the samples (a regularised least squares fit). */
  add(samples: Sample[], spacing: number, r: number, damping: number, near: (x: number, z: number) => boolean = () => true) {
    const xs = samples.map((s) => s.x);
    const zs = samples.map((s) => s.z);
    const centres: P[] = [];
    for (let x = Math.min(...xs) - spacing; x <= Math.max(...xs) + spacing; x += spacing) for (let z = Math.min(...zs) - spacing; z <= Math.max(...zs) + spacing; z += spacing) if (near(x, z)) centres.push([round(x, 1), round(z, 1)]);
    const A = centres.map((_, i) => centres.map((__, j) => (i === j ? damping : 0)));
    const b = new Array<number>(centres.length).fill(0);
    for (const s of samples) {
      const left = s.h - this.at(s.x, s.z);
      const row: [number, number][] = [];
      centres.forEach(([x, z], i) => {
        const d2 = ((s.x - x) ** 2 + (s.z - z) ** 2) / (r * r);
        if (d2 < 9) row.push([i, Math.exp(-d2)]);
      });
      for (const [i, u] of row) {
        b[i] += s.w * u * left;
        for (const [j, v] of row) A[i][j] += s.w * u * v;
      }
    }
    solve(A, b).forEach((h, i) => Math.abs(h) > 0.02 && this.bumps.push({ x: centres[i][0], z: centres[i][1], r, h: round(h, 3) }));
  }
}

/** Heights along a closed line, set at a few places on it and eased between them. */
export function heightsAlong(line: P[], keys: [number, number, number][], sigma: number): number[] {
  const n = line.length;
  const at = keys.map(([x, z, h]) => ({ i: nearest(line, [x, z]), h })).sort((a, b) => a.i - b.i);
  const raw = line.map((_, i) => {
    const k = at.findIndex((q) => q.i > i);
    const b = k < 0 ? { i: at[0].i + n, h: at[0].h } : at[k];
    const a = k === 0 ? { i: at[at.length - 1].i - n, h: at[at.length - 1].h } : at[(k < 0 ? at.length : k) - 1];
    return a.h + ((b.h - a.h) * (i - a.i)) / (b.i - a.i);
  });
  return smoothed(raw, sigma, true);
}
