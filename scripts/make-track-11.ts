/**
 * npx tsx scripts/make-track-11.ts
 *
 * Builds tracks/track-11.json: Switzerland, the first track designed from
 * scratch. Luke picked it from three concepts and marked up the mix he wanted:
 * "The Pass" (five stacked hairpins up a mountain) as the base, with the summit
 * joker and the banked dirt chute of "The Bob Run" in place of its own joker and
 * descent. The drawing he approved is tracks/source/track-11-layout.png.
 *
 * There is no drawing to trace. Each route is a list of corners in metres,
 * [x, z, radius], joined by straights and rounded off with arcs. Heights are set
 * at points along the lap. Smooth bumps make the mountainside, and the roads follow
 * their own height profiles, so they are flat from side to side.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BankDef, SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const OUT = resolve(import.meta.dirname, '../tracks/track-11.json');
type P = [number, number];
/** A corner: where the straights either side of it would meet, and its radius. */
type Corner = [number, number, number];

const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

// The lap, anticlockwise from the start line (which is on the first straight).
const MAIN: Corner[] = [
  [-20, 0, 0],
  // Five hairpins up the mountain.
  [205, 0, 11], [8, -46, 10.5], [205, -92, 10.5], [8, -138, 10.5], [190, -184, 15],
  // Onto the top straight, over the jump and left at the end of it.
  [80, -238, 26], [-112, -242, 16],
  // The banked dirt chute, then back onto the start straight.
  [-60, -178, 22], [-122, -145, 22], [-64, -103, 22], [-126, -66, 22], [-100, 0, 24],
];
/** Index in MAIN of the four banked bends. */
const CHUTE = [8, 9, 10, 11];

// The joker leaves the top straight before the jump, climbs over the summit and drops into the top of the chute.
const JOKER_OUT: P = [58, -238];
const JOKER_IN: P = [-79, -201];
const JOKER: Corner[] = [[18, -256, 45], [-60, -276, 50], [-129, -262.5, 24]];
const SUMMIT = 68;

// The grid straight. It ends 8 m before the line: a car has to be on the lap when it crosses it.
const START: P[] = [[-165, 14], [-8, 0]];

/** Road heights (m) at places round the lap. */
const HEIGHTS: [number, number, number][] = [
  [0, 0, 1], [60, 0, 2], [120, 0, 5], [168, -8, 9], [46, -46, 20], [168, -92, 33], [46, -138, 46], [160, -184, 58], [85, -235, 62], [-45, -240, 61], [-95, -238, 59],
  [-70, -178, 48], [-110, -145, 38], [-77, -103, 26], [-114, -66, 14.5], [-100, -15, 2], [-75, 0, 1],
];

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a: P, b: P): P => [(b[0] - a[0]) / dist(a, b), (b[1] - a[1]) / dist(a, b)];

// --- Plan ---------------------------------------------------------------------------

/** The arc that rounds off a corner: its centre, radius, the bearing of its apex and half the angle it spans. */
function arcOf(prev: Corner, c: Corner, next: Corner) {
  const at: P = [c[0], c[1]];
  const u = unit(at, [prev[0], prev[1]]);
  const v = unit(at, [next[0], next[1]]);
  const half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2;
  const w = unit([0, 0], [u[0] + v[0], u[1] + v[1]]);
  const centre: P = [at[0] + (w[0] * c[2]) / Math.sin(half), at[1] + (w[1] * c[2]) / Math.sin(half)];
  return { centre, from: [at[0] + (u[0] * c[2]) / Math.tan(half), at[1] + (u[1] * c[2]) / Math.tan(half)] as P, apex: Math.atan2(-w[1], -w[0]), span: Math.PI / 2 - half };
}

/** Straights and arcs through the corners, as a dense line. */
function rounded(corners: Corner[], closed: boolean): P[] {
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

/** The same line with points `step` metres apart. */
function resampled(line: P[], closed: boolean, step = 1): P[] {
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
function smoothed(v: number[], sigma: number, closed: boolean): number[] {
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
function eased(line: P[], sigma: number, closed: boolean): P[] {
  const xs = smoothed(line.map((p) => p[0]), sigma, closed);
  const zs = smoothed(line.map((p) => p[1]), sigma, closed);
  return resampled(xs.map((x, i): P => [x, zs[i]]), closed);
}

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
const nearest = (line: P[], p: P) => line.reduce((best, q, i) => (dist(q, p) < dist(line[best], p) ? i : best), 0);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = (() => {
  const out = nearest(mainLine, JOKER_OUT);
  const back = nearest(mainLine, JOKER_IN);
  // It leaves and rejoins along the lap, so 8 m at each end lie on it.
  const corners: Corner[] = [[...mainLine[out], 0], [...mainLine[out + 8], 40], ...JOKER, [...mainLine[back - 8], 40], [...mainLine[back], 0]];
  return eased(resampled(rounded(corners, false), false), 2, false);
})();
const startLine = resampled(START, false);

const control = (line: P[], closed: boolean): P[] => {
  const pts = line.filter((_, i) => i % 6 === 0 && (closed ? line.length - i > 3 : line.length - 1 - i > 3));
  return (closed ? pts : [...pts, line[line.length - 1]]).map(([x, z]) => [round(x), round(z)]);
};
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: 14, points: control(startLine, false) });
const sMain = (x: number, z: number) => Math.round(mainPath.project(x, z).s);
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);

// --- Heights --------------------------------------------------------------------------

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Height of the lap's road, by metres from the line. */
const mainHeight = (() => {
  const n = mainLine.length;
  const keys = HEIGHTS.map(([x, z, h]) => ({ i: nearest(mainLine, [x, z]), h })).sort((a, b) => a.i - b.i);
  const raw = mainLine.map((_, i) => {
    const k = keys.findIndex((q) => q.i > i);
    const b = k < 0 ? { i: keys[0].i + n, h: keys[0].h } : keys[k];
    const a = k === 0 ? { i: keys[keys.length - 1].i - n, h: keys[keys.length - 1].h } : keys[(k < 0 ? keys.length : k) - 1];
    return a.h + ((b.h - a.h) * (i - a.i)) / (b.i - a.i);
  });
  return smoothed(raw, 11, true);
})();
/** Heights of another route, brought level with the lap where the two run side by side. */
const besideLap = (line: P[], heights: number[]) =>
  heights.map((h, i) => {
    const near = nearest(mainLine, line[i]);
    const w = clamp((dist(mainLine[near], line[i]) - 9) / 12);
    return mainHeight[near] * (1 - w) + h * w;
  });
/** The joker climbs to the summit and drops again. */
const jokerHeight = (() => {
  const top = Math.round(jokerLine.length * 0.45);
  const h0 = mainHeight[nearest(mainLine, jokerLine[0])];
  const h1 = mainHeight[nearest(mainLine, jokerLine[jokerLine.length - 1])];
  const raw = smoothed(jokerLine.map((_, i) => (i < top ? h0 + ((SUMMIT - h0) * i) / top : SUMMIT + ((h1 - SUMMIT) * (i - top)) / (jokerLine.length - 1 - top))), 8, false);
  return besideLap(jokerLine, raw);
})();
const startHeight = smoothed(besideLap(startLine, startLine.map(() => 0.8)), 6, false);

/** Solve A x = b (symmetric, positive definite) by elimination. */
function solve(A: number[][], b: number[]): number[] {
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

interface Sample {
  x: number;
  z: number;
  h: number;
  w: number;
}
const plane = { h0: 6, dhdx: 0, dhdz: -0.13 };
const bumps: { x: number; z: number; r: number; h: number }[] = [];
const fitted = (x: number, z: number) => {
  let h = plane.h0 + plane.dhdx * x + plane.dhdz * z;
  for (const b of bumps) {
    const d2 = ((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r);
    if (d2 < 9) h += b.h * Math.exp(-d2);
  }
  return h;
};
/** Add a lattice of bumps that brings the ground closer to the samples (a regularised least squares fit). */
function fitBumps(samples: Sample[], spacing: number, r: number, damping: number) {
  const xs = samples.map((s) => s.x);
  const zs = samples.map((s) => s.z);
  const centres: P[] = [];
  for (let x = Math.min(...xs) - spacing; x <= Math.max(...xs) + spacing; x += spacing) for (let z = Math.min(...zs) - spacing; z <= Math.max(...zs) + spacing; z += spacing) centres.push([round(x, 1), round(z, 1)]);
  const n = centres.length;
  const A = centres.map((_, i) => centres.map((__, j) => (i === j ? damping : 0)));
  const b = new Array<number>(n).fill(0);
  for (const s of samples) {
    const left = s.h - fitted(s.x, s.z);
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
  solve(A, b).forEach((h, i) => Math.abs(h) > 0.02 && bumps.push({ x: centres[i][0], z: centres[i][1], r, h: round(h, 3) }));
}
{
  // The hillside passes close to the roads; the road profiles below do the rest.
  const road: Sample[] = [];
  for (const [line, heights] of [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]] as [P[], number[]][])
    for (let i = 0; i < line.length; i += 3) road.push({ x: line[i][0], z: line[i][1], h: heights[i], w: 2 });
  // The mountain around them: a level valley floor to the south, then one long slope that goes on up behind the summit.
  const slope = (z: number) => (z > 5 ? 0 : z > -245 ? ((5 - z) / 250) * 61 : 61 + (-245 - z) * 0.2);
  const land: Sample[] = [];
  const clear = (x: number, z: number) => Math.min(...[mainLine, jokerLine, startLine].map((l) => dist(l[nearest(l, [x, z])], [x, z])));
  for (let x = -330; x <= 370; x += 35) for (let z = -400; z <= 190; z += 35) if (clear(x, z) > 30) land.push({ x, z, h: slope(z), w: 1 });
  fitBumps([...land, ...road], 70, 85, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
/** The chute's four bends are banked 20% (11 degrees). */
const banks: BankDef[] = CHUTE.map((i) => {
  const arc = arcOf(MAIN[i - 1], MAIN[i], MAIN[i + 1]);
  // Easing the line moved it off the arc a little: bank about where the road runs now.
  const r = Math.min(...mainLine.map((p) => dist(p, arc.centre)));
  return { x: round(arc.centre[0]), z: round(arc.centre[1]), r: round(r), slope: 0.2, halfWidth: 7.5, edge: 6, a0: round(arc.apex - arc.span * 0.8, 3), a1: round(arc.apex + arc.span * 0.8, 3), fade: 0.35 };
});
const jump = (() => {
  const s = sMain(-18, -240);
  const p = mainPath.sample(s);
  return { s, ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.8, up: 9, down: 22, halfWidth: 8.5, edge: 6 } };
})();

// --- Surfaces -----------------------------------------------------------------------------
const dirtFrom = sMain(100, -228);
const dirtTo = sMain(-105, -12);
const surfaces: SurfaceRun[] = [
  { from: 0, to: dirtFrom, type: 'asphalt' },
  { from: dirtFrom, to: dirtTo, type: 'dirt' },
  { from: dirtTo, to: round(mainPath.length), type: 'asphalt' },
];

// Where the joker lies on the lap, at both ends, it is dirt like the lap; the summit road between them is asphalt.
const jokerSurfaces: SurfaceRun[] = (() => {
  /** Still touching the lap's road at this point of the joker? */
  const onLap = (s: number) => mainPath.project(...jokerPath.pointAt(s)).dist < (MAIN_WIDTH + JOKER_WIDTH) / 2;
  let from = 0;
  while (onLap(from)) from++;
  let to = J;
  while (onLap(to)) to--;
  return [
    { from: 0, to: from, type: 'dirt' },
    { from, to, type: 'asphalt' },
    { from: to, to: round(jokerPath.length), type: 'dirt' },
  ];
})();

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
/** A landmark whose front runs from a to b; it faces left of that direction. */
const front = (a: P, b: P) => ({ x: a[0], z: a[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
/** Stations of the five hairpins, and which side is the outside. */
const HAIRPINS: [number, Side][] = [[sMain(170, -9), 'right'], [sMain(42, -46), 'left'], [sMain(170, -92), 'right'], [sMain(42, -138), 'left'], [sMain(160, -184), 'right']];
const chuteFrom = sMain(-79, -201);
const chalet = (x: number, z: number, angle: number, length = 13, depth = 11) => ({ type: 'landmark', style: 'swiss-chalet', x, z, dirX: round(Math.cos(angle), 4), dirZ: round(Math.sin(angle), 4), length, depth });

const RED_WHITE = { colours: ['red', 'white'] };
/** Pale blue and white, like the ice of a bob run. */
const ICE = { colours: ['#eef4f8', '#eef4f8', '#8fc3e0'], gap: 2.4 };

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'alpine' },
  { type: 'peaks', distance: 3100, height: 1150 },
  { type: 'clouds', count: 10 },
  // --- Barriers: steel rails up the pass, tyres round the hairpins, white and ice-blue blocks down the chute
  ...both('main', 0, HAIRPINS[0][0] - 24, 'concrete', { banners: true, fence: true }),
  ...both('main', dirtTo - 4, L, 'concrete', { banners: true, fence: true }),
  ...both('start', 0, Math.floor(startPath.length), 'concrete', { banners: true }),
  ...HAIRPINS.map(([s, side]) => barrier('main', s - 24, s + 24, side, 'tyres', { ...RED_WHITE, block: 4 })),
  ...HAIRPINS.map(([s, side]) => barrier('main', s - 24, s + 24, side === 'left' ? 'right' : 'left', 'armco')),
  ...HAIRPINS.flatMap(([s], i) => both('main', s + 24, i < 4 ? HAIRPINS[i + 1][0] - 24 : sMain(66, -238), 'armco', { colours: ['#c4262b'] })),
  ...both('main', chuteFrom - 6, dirtTo - 4, 'blocks', ICE),
  ...both('joker', 0, J, 'armco', { colours: ['#c4262b'] }),
  // --- The valley: the start straight between two stands, the paddock and the village
  { type: 'landmark', style: 'stand', ...front([12, 15], [142, 15]), tiers: 14, depth: 16 },
  { type: 'landmark', style: 'bleachers', ...front([48, -14], [4, -14]), tiers: 8, depth: 8 },
  { type: 'paddock', x0: -175, z0: 44, x1: -10, z1: 92 },
  { type: 'landmark', style: 'swiss-flags', ...front([-150, 30], [-20, 24]), depth: 1 },
  // The row over the summit stands inside the loop, between the joker and the dirt.
  { type: 'landmark', style: 'swiss-flags', ...front([-28, -254], [-92, -256]), depth: 1 },
  { type: 'landmark', style: 'screen', ...front([-14, -22], [-34, -22]), depth: 3 },
  { type: 'landmark', style: 'church', x: 214, z: 62, dirX: 1, dirZ: 0, length: 22, depth: 10 },
  chalet(186, 34, 0.1), chalet(208, 32, -0.1, 15), chalet(232, 34, 0.2), chalet(180, 72, 0.3, 14, 12), chalet(252, 58, -0.2), chalet(196, 100, 0.1, 16, 12), chalet(224, 98, -0.15), chalet(256, 92, 0.25, 14), chalet(162, 108, 0),
  // Farms on the slopes, and the hut at the summit.
  chalet(238, -52, -0.15), chalet(262, -128, 0.2), chalet(-186, -70, 0.1), chalet(-204, -150, -0.2, 15), chalet(-24, -300, 0, 20, 13),
  { type: 'landmark', style: 'cable-car', ...front([-14, 34], [-14, -318]), depth: 6 },
  { type: 'landmark', style: 'cows', x: 0, z: 0, dirX: 1, dirZ: 0, length: 1, depth: 1, points: [[-30, -62], [-22, -70], [-38, -74], [-12, -92], [-4, -86], [-26, -108], [-16, -152], [-28, -160], [-6, -166], [2, -190], [222, -60], [230, -70], [214, -78], [-170, -100], [-178, -110], [-166, -118]] },
  // --- Spectators on the mountainside
  crowd('main', HAIRPINS[0][0] - 10, HAIRPINS[0][0] + 22, 'right', 10),
  crowd('main', HAIRPINS[1][0] - 20, HAIRPINS[1][0] + 20, 'left', 9),
  crowd('main', HAIRPINS[2][0] - 22, HAIRPINS[2][0] + 22, 'right', 12),
  crowd('main', HAIRPINS[3][0] - 20, HAIRPINS[3][0] + 20, 'left', 9),
  crowd('main', HAIRPINS[4][0] - 24, HAIRPINS[4][0] + 26, 'right', 12),
  crowd('main', jump.s - 24, jump.s + 50, 'left', 9),
  crowd('main', chuteFrom + 30, dirtTo - 40, 'right', 8),
  crowd('main', chuteFrom + 4, chuteFrom + 60, 'left', 8),
  crowd('joker', 90, J - 60, 'right', 8),
];

const track: TrackDef = {
  id: 'track-11',
  name: 'Switzerland',
  notes: 'A custom alpine circuit: Luke\'s mix of two of the three concepts drawn for it (tracks/source/track-11-layout.png). Built by scripts/make-track-11.ts.',
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 14, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: jokerSurfaces, start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane, bumps, profiles, ridges: [jump.ridge], banks },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 50, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: jump.s, note: 'The jump on the top straight' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((dirtTo - dirtFrom) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m, ${bumps.length} bumps, joker asphalt from ${jokerSurfaces[1].from} to ${jokerSurfaces[1].to} m`);
console.log('hairpins', HAIRPINS.map(([s]) => s), 'jump', jump.s, 'chute', chuteFrom, '-', dirtTo);
