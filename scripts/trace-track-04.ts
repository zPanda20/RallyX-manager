/**
 * npx tsx scripts/trace-track-04.ts
 *
 * Builds tracks/track-04.json from Luke's drawing (tracks/source/track-04-layout.png):
 * the rallycross circuit at Spa-Francorchamps, black = asphalt, yellow = gravel.
 * The waypoints below were placed by hand along each route and are snapped
 * sideways onto the middle of the drawn band. Also writes
 * tracks/source/track-04-trace-check.png.
 *
 * How the drawing is read: the grid is on the short straight at the left (the
 * old Formula 1 start straight, beside the old pits), running down to the
 * bottom of the valley. It merges with the end of the lap on the gravel. The lap
 * goes left through Eau Rouge, up the Raidillon to the left hairpin at the top,
 * and back down the hill beside the climb. In the valley the lap turns right
 * round the wide outer loop (gravel, banked at its far end) and the joker goes
 * straight on round the tight inner loop (asphalt). They rejoin on the gravel
 * diagonal, over a small jump, just before the grid straight comes in.
 *
 * The timing line is just past where the grid straight merges with the lap (the
 * poster map's chequered flag is about 80 m earlier): there the start run counts
 * as the run-up to lap 1, as on the other tracks.
 *
 * Everything that isn't in the drawing (scale, widths, elevation, banking, grid,
 * scenery) is set here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, loadDrawing, polylineLength, snapSidewaysByColour } from './lib/drawingTrace';
import type { BankDef, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-04-layout.png');
const OUT = resolve(ROOT, 'tracks/track-04.json');
const CHECK = resolve(ROOT, 'tracks/source/track-04-trace-check.png');

/** Main lap length (m), from Luke and the poster map. */
const LAP_LENGTH_M = 913;
/** The timing line, just past where the grid straight merges with the lap (px). */
const START_LINE_PX: [number, number] = [440, 664];
const MAIN_WIDTH = 14;
/** Luke's surface split: 60% asphalt, 40% gravel. */
const GRAVEL_SHARE = 0.4;
/** Height of the hairpin above the bottom of Eau Rouge, as a share of the targets below (sets how steep the climb is). */
const HILL = 0.84;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions). */
type W = [number, number] | [number, number, 1];

// Main lap, in driving order from the timing line (down into Eau Rouge).
const MAIN: W[] = [
  [440, 664, 1], [465, 677], [495, 688], [530, 694], [575, 691], [630, 677], [688, 650],
  // Up the Raidillon.
  [762, 590], [838, 511], [885, 448], [922, 385], [955, 318], [1000, 250], [1050, 200], [1105, 163], [1165, 138],
  // The hairpin at the top of the hill (left), then back down beside the climb.
  [1222, 108], [1250, 84], [1257, 56], [1243, 31], [1210, 26], [1150, 42], [1080, 75], [1010, 122], [950, 182], [900, 250],
  [855, 300], [780, 358], [720, 405], [660, 452],
  // The joker carries straight on; the lap turns right into the outer loop.
  [620, 480, 1], [580, 492, 1], [540, 487], [505, 465], [482, 432], [460, 375], [432, 305], [395, 215], [365, 150], [330, 105], [300, 82],
  [250, 60], [200, 38], [150, 26], [105, 38], [70, 70], [40, 120], [25, 170], [35, 215], [67, 255], [100, 283, 1], [132, 315, 1],
  // The gravel diagonal, past the joker's merge, to the line.
  [160, 346, 1], [196, 387, 1], [234, 434, 1], [271, 480, 1], [308, 525, 1], [345, 571, 1], [380, 612, 1], [412, 645, 1],
];

// Joker (asphalt, gravel at its end): straight on down the hill and round the tight inner loop.
const JOKER: W[] = [
  [680, 437, 1], [640, 468, 1], [595, 503, 1], [550, 537, 1], [510, 567], [462, 587], [425, 575], [408, 545], [392, 480], [360, 350], [330, 230], [305, 175], [268, 143],
  [230, 126], [192, 119], [152, 135], [130, 178], [141, 235], [155, 290, 1], [174, 342, 1], [205, 398, 1], [240, 441, 1],
];

// Start spur: the old Formula 1 start straight.
const START: W[] = [25, 65, 105, 145, 185, 225, 265, 305, 345, 380].map((x): W => [x, 398 + (x - 25) * 0.6385, 1]);
START.push([424, 654, 1]);

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = yellow (gravel), 0 = background. */
const inkClass = ([r, , b, a]: [number, number, number, number]) => (a < 160 ? 0 : r < 90 ? 1 : r > 180 && b < 150 ? 2 : 0);

function trace(pts: W[]): P[] {
  return pts.map((p, i) => {
    if (p[2] === 1) return [p[0], p[1]];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSidewaysByColour(drawing, [p[0], p[1]], [next[0] - prev[0], next[1] - prev[1]], 16, (c) => Math.min(1, inkClass(c)));
  });
}

const mainPx = catmullRom(trace(MAIN), true, 2);
// Junction ends sit exactly on the lap's spline.
const onMain = (p: P): P => mainPx.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best));
const jokerPts = trace(JOKER);
jokerPts[0] = onMain(jokerPts[0]);
jokerPts[jokerPts.length - 1] = onMain(jokerPts[jokerPts.length - 1]);
const startPts = trace(START);
startPts[startPts.length - 1] = onMain(startPts[startPts.length - 1]);
const jokerPx = catmullRom(jokerPts, false, 2);
const startPx = catmullRom(startPts, false, 2);

const mainLenPx = polylineLength(mainPx, true);
const SCALE = LAP_LENGTH_M / mainLenPx; // metres per px
const toM = ([x, y]: P): P => [round((x - START_LINE_PX[0]) * SCALE), round((y - START_LINE_PX[1]) * SCALE)];
function round(v: number) {
  return Math.round(v * 100) / 100;
}
/** A drawing position in track metres. */
const at = (x: number, y: number) => toM([x, y]);

// Surfaces along a route from the drawing's colour (yellow = gravel).
function surfaceRuns(px: P[]) {
  const runs: { from: number; to: number; type: 'asphalt' | 'dirt' }[] = [];
  let s = 0;
  for (let i = 0; i < px.length; i++) {
    if (i > 0) s += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    const type = inkClass(colourAt(drawing, px[i][0], px[i][1])) === 2 ? 'dirt' : 'asphalt';
    const last = runs[runs.length - 1];
    if (last && last.type === type) last.to = round(s);
    else runs.push({ from: round(s), to: round(s), type });
  }
  // Merge away blips shorter than 3 m (anti-aliased edges).
  const out: typeof runs = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (r.to - r.from < 3 && last) last.to = r.to;
    else if (last && last.type === r.type) last.to = r.to;
    else out.push({ ...r });
  }
  return out;
}

// Thin the route to control points about every 6 m (see trace-track-02.ts).
function controlPoints(px: P[], everyM: number, closed: boolean): P[] {
  const out: P[] = [px[0]];
  let acc = 0;
  for (let i = 1; i < px.length; i++) {
    acc += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    if (acc >= everyM) {
      out.push(px[i]);
      acc = 0;
    }
  }
  if (!closed) {
    const last = px[px.length - 1];
    if (acc < everyM / 2 && out.length > 1) out.pop();
    out.push(last);
  }
  return out.map(toM);
}

const mainCtrl = controlPoints(mainPx, 6, true);
const jokerCtrl = controlPoints(jokerPx, 6, false);
const startCtrl = controlPoints(startPx, 6, false);
const startLen = polylineLength(startCtrl, false);
const jokerLen = polylineLength(jokerCtrl, false);

/**
 * The old start straight's own frame, in metres: u along it from the back of the
 * grid towards Eau Rouge, v to the right of it, where the old pits are.
 */
const U: P = (() => {
  const [ax, az] = startCtrl[0];
  const [bx, bz] = startCtrl[12];
  const l = Math.hypot(bx - ax, bz - az);
  return [(bx - ax) / l, (bz - az) / l];
})();
const uv = (u: number, v: number): P => [round(startCtrl[0][0] + U[0] * u - U[1] * v), round(startCtrl[0][1] + U[1] * u + U[0] * v)];
/** The same place as a drawing position. */
const pxOf = (u: number, v: number): P => {
  const [x, z] = uv(u, v);
  return [x / SCALE + START_LINE_PX[0], z / SCALE + START_LINE_PX[1]];
};

// --- Elevation ---------------------------------------------------------------------
// The lie of the land, in broad strokes (metres above the bottom of Eau Rouge):
// the hill the Raidillon climbs, and the straight coming down from La Source.
const LAND: { px: P; r: number; h: number }[] = [
  { px: [1330, -40], r: 170, h: 27 },
  { px: [1900, -260], r: 200, h: 27 },
  { px: [-700, -80], r: 190, h: 21 },
  { px: [-900, 500], r: 190, h: 20 },
];
const land = (x: number, z: number) =>
  LAND.reduce((h, b) => {
    const [bx, bz] = at(...b.px);
    return h + b.h * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (b.r * b.r));
  }, 3);
// Height targets (m) at drawing positions: down the grid straight, flat through
// Eau Rouge, then up the Raidillon (up to about 21%) and back down beside it.
const TARGETS: [number, number, number][] = [
  // The grid straight, down from La Source.
  [25, 398, 8.4], [100, 446, 7.0], [180, 497, 5.3], [260, 548, 3.8],
  // Line, Eau Rouge.
  [330, 552, 2.9], [418, 650, 1.5], [500, 689, 0.4], [575, 691, 0], [640, 673, 0.6],
  // Up the Raidillon.
  [700, 641, 2.4], [762, 590, 6], [838, 511, 12.6], [885, 448, 17.6], [922, 385, 22.2], [955, 318, 26], [1000, 250, 29], [1050, 200, 31], [1105, 163, 32.4],
  [1165, 138, 33.3], [1222, 108, 34], [1257, 56, 34.2], [1210, 26, 34],
  // Down the other side of the median.
  // Its heights follow the climb's across the slope, so neither road leans much.
  [1150, 42, 33.4], [1080, 75, 32.4], [1010, 122, 31], [950, 182, 28.6], [900, 250, 25], [855, 300, 20.6], [780, 358, 13.4], [720, 405, 8.2], [660, 452, 4.2],
  // The valley: the outer loop and the joker.
  [600, 490, 2.2], [540, 487, 1.9], [482, 432, 2], [432, 305, 2.6], [365, 150, 3.2], [250, 60, 3.6], [150, 26, 3.8], [40, 120, 4], [30, 200, 4], [90, 275, 4],
  [160, 346, 3.9], [234, 434, 3.5],
  [510, 567, 1.4], [440, 583, 1.4], [392, 480, 1.8], [330, 230, 2.8], [230, 126, 3.4], [130, 178, 3.8],
  // The Formula 1 track on to the Kemmel straight; the ground outside the Raidillon.
  [1330, 70, 34.4], [1440, 40, 34.6], [560, 780, 0.4], [660, 770, 0.8], [760, 700, 4], [560, 860, 0],
];

// The old pits stand level with the straight as it climbs towards La Source; the modern ones sit above them.
const STRAIGHT: [number, number][] = [[-35, 10.6], [-70, 13.2], [-105, 15.8], [-140, 18.2], [-175, 20.4], [-215, 22.4], [-255, 23.6]];
for (const [u, h] of [[0, 8.4], [30, 6.6], [60, 4.7], [92, 3], ...STRAIGHT] as [number, number][]) {
  if (u < 0) TARGETS.push([...pxOf(u, 0), h]);
  if (u > -200) TARGETS.push([...pxOf(u, 30), h]);
  if (u > -200) TARGETS.push([...pxOf(u, 56), h + 0.8]);
  TARGETS.push([...pxOf(u, 84), h * 0.55 + 11.5], [...pxOf(u, 108), h * 0.4 + 15.5]);
}
for (const [u, v, h] of [[150, 112, 16], [210, 113, 15], [280, 116, 14], [350, 122, 13], [430, 150, 13], [490, 215, 14], [520, 300, 15]]) TARGETS.push([...pxOf(u, v), h]);

const pts = TARGETS.map(([x, y, h]) => ({ p: at(x, y), h: h > 5 && x > 640 ? 5 + (h - 5) * HILL : h }));
// Level shoulders 20 m either side of each target, unless that lands near
// another road, so each road is level across (banks add the tilt).
{
  const routes = [mainCtrl, jokerCtrl, startCtrl].map((points, i) => new TrackPath({ closed: i === 0, width: 14, points }));
  const near = (x: number, z: number) => routes.some((r) => r.project(x, z).dist < 15);
  for (const t of [...pts]) {
    const [r, pr] = routes.map((r) => [r, r.project(t.p[0], t.p[1])] as const).sort((a, b) => a[1].dist - b[1].dist)[0];
    if (pr.dist > 8) continue;
    const q = r.sample(pr.s);
    for (const side of [-1, 1]) {
      const x = t.p[0] - q.tz * 20 * side;
      const z = t.p[1] + q.tx * 20 * side;
      if (!near(x, z) && !pts.some((o) => Math.hypot(o.p[0] - x, o.p[1] - z) < 12)) pts.push({ p: [round(x), round(z)], h: t.h });
    }
  }
}
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
// The broad shapes first, then bumps for what is left (a regularised RBF fit).
const plane = { h0: 3, dhdx: 0, dhdz: 0 };
const R = 40;
const K = pts.map((a) => pts.map((b) => Math.exp(-(((a.p[0] - b.p[0]) ** 2 + (a.p[1] - b.p[1]) ** 2) / (R * R)))));
const amps = solve(
  K.map((row, i) => row.map((v, j) => v + (i === j ? 0.05 : 0))),
  pts.map(({ p, h }) => h - land(p[0], p[1])),
);
const bumps = [
  ...LAND.map((b) => ({ x: at(...b.px)[0], z: at(...b.px)[1], r: b.r, h: b.h })),
  ...pts.map(({ p }, i) => ({ x: p[0], z: p[1], r: R, h: round(amps[i]) })),
];

// --- Banking -------------------------------------------------------------------------
// A banked arc through three drawing positions on a corner's centreline (in either order of travel).
function bankThrough(p0: P, p1: P, p2: P, slope: number): BankDef {
  const [[ax, az], [bx, bz], [cx, cz]] = [at(...p0), at(...p1), at(...p2)];
  const d = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz));
  const [a2, b2, c2] = [ax * ax + az * az, bx * bx + bz * bz, cx * cx + cz * cz];
  const x = (a2 * (bz - cz) + b2 * (cz - az) + c2 * (az - bz)) / d;
  const z = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
  const TAU = Math.PI * 2;
  const wrap = (v: number) => ((v % TAU) + TAU) % TAU;
  let a0 = Math.atan2(az - z, ax - x);
  let a1 = Math.atan2(cz - z, cx - x);
  const mid = Math.atan2(bz - z, bx - x);
  if (wrap(mid - a0) > wrap(a1 - a0)) [a0, a1] = [a1, a0];
  // Pad the arc a little so the banking eases in before the corner and out after it.
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  return { x: round(x), z: round(z), r: round(Math.hypot(ax - x, az - z)), slope, halfWidth: 8, edge: 8, a0: r3(a0 - 0.2), a1: r3(a1 + 0.2), fade: 0.5 };
}
const banks: BankDef[] = [
  // The wide gravel bend at the far end of the outer loop (about 7 degrees).
  bankThrough([150, 26], [48, 104], [28, 195], 0.12),
];

// --- Scenery helpers -----------------------------------------------------------------
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: mainCtrl });
const sMain = (x: number, y: number) => Math.round(mainPath.project(...at(x, y)).s);

/** The jump, on the gravel diagonal between the joker's merge and the line. */
const JUMP_PX: P = [262, 469];
const pxPath = (pts: P[]) => pts.map((p) => at(...p));
/** A landmark whose front runs between two drawing positions. */
const frontPx = (a: P, b: P) => {
  const [ax, az] = at(...a);
  const [bx, bz] = at(...b);
  const l = Math.hypot(bx - ax, bz - az);
  return { x: ax, z: az, dirX: Math.round(((bx - ax) / l) * 1e4) / 1e4, dirZ: Math.round(((bz - az) / l) * 1e4) / 1e4, length: round(l) };
};
/** The same along the old start straight: a front `length` m long from u, v (its back is away from the straight). */
const frontUV = (u: number, v: number, length: number) => {
  const [x, z] = uv(u, v);
  return { x, z, dirX: Math.round(U[0] * 1e4) / 1e4, dirZ: Math.round(U[1] * 1e4) / 1e4, length };
};
// The rest of the Formula 1 track: down from La Source onto the start straight, and on to Kemmel.
const F1_LA_SOURCE = ([[520, 300], [490, 215], [430, 150], [350, 122], [230, 114], [110, 112], [20, 110], [-80, 108], [-190, 105], [-235, 99], [-260, 82], [-268, 58], [-262, 32], [-246, 12], [-222, 2], [-190, 0], [-150, 0], [-100, 0], [-50, 0], [0, 0]] as P[]).map(([u, v]) => uv(u, v));
const F1_KEMMEL = pxPath([[1246, 99], [1300, 78], [1400, 45], [1520, 10], [1700, -45], [1900, -110], [2150, -190]]);
// The old pit lane, beside the straight, and its exit up the outside of the Raidillon.
const PIT_LANE: P[] = [...([[-222, 12], [-205, 17], [-185, 18], [-100, 18], [0, 18], [70, 18], [98, 19], [118, 22]] as P[]).map(([u, v]) => uv(u, v)), ...pxPath([[570, 768], [655, 742], [738, 684], [803, 616], [850, 555], [882, 503]])];
const f1 = new TrackPath({ closed: false, width: 14, points: F1_LA_SOURCE });
const sF1 = (u: number) => Math.round(f1.project(...uv(u, 0)).s);

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'ardennes' },
  // --- The Formula 1 circuit around it
  { type: 'circuit', id: 'f1-la-source', points: F1_LA_SOURCE, width: 14, runoff: 2.4, green: false, kerbs: false, walls: true },
  { type: 'circuit', id: 'f1-kemmel', points: F1_KEMMEL, width: 13, runoff: 3, green: true, kerbs: false, walls: true },
  { type: 'circuit', id: 'pit-lane', points: PIT_LANE, width: 9, runoff: 0 },
  // The old pits: the pit wall, the terraces, the bridge over the straight.
  { type: 'barrier', path: 'f1-la-source', from: sF1(-196), to: sF1(0), side: 'right', style: 'pitwall', gap: 3.2 },
  { type: 'barrier', path: 'start', from: 0, to: 118, side: 'right', style: 'pitwall', gap: 3.2 },
  { type: 'landmark', style: 'old-pits', ...frontUV(-120, 26, 198), depth: 11 },
  { type: 'landmark', style: 'bridge', ...frontPx(pxOf(-62, -11), pxOf(-62, 24)), depth: 3, legs: [21] },
  { type: 'ground', points: ([[-215, 9], [100, 9], [118, 30], [104, 72], [-60, 74], [-215, 60]] as P[]).map(([u, v]) => uv(u, v)), colour: '#7c7c7a' },
  { type: 'landmark', style: 'tents', ...frontUV(40, 42, 40), depth: 13 },
  { type: 'landmark', style: 'trucks', ...frontUV(-110, 44, 110), depth: 14 },
  { type: 'landmark', style: 'trucks', ...frontUV(84, 40, 18), depth: 14 },
  { type: 'landmark', style: 'farmhouse', ...frontUV(10, 60, 24), depth: 12 },
  { type: 'landmark', style: 'farmhouse', ...frontUV(-24, 62, 16), depth: 10 },
  { type: 'landmark', style: 'modern-pits', ...frontUV(-180, 76, 192), depth: 16 },
  // The timbered house and the restaurant below Eau Rouge, and the stream that names it.
  { type: 'landmark', style: 'chalet', ...frontUV(120, 44, 17), depth: 11 },
  { type: 'landmark', style: 'restaurant', ...frontUV(141, 42, 30), depth: 14 },
  { type: 'landmark', style: 'water', ...frontPx([640, 772], [650, 830]), depth: 4, points: pxPath([[628, 776], [650, 830], [640, 890], [676, 960], [660, 1050], [700, 1140]]) },
  // --- Eau Rouge and the Raidillon
  // Red and yellow kerbs: the left-hander at the bottom, the long right-hander up the hill, the left at the crest.
  { type: 'kerb', path: 'main', from: 16, to: 76, side: 'left', width: 2.2 },
  { type: 'kerb', path: 'main', from: 56, to: 196, side: 'right', width: 1.7 },
  { type: 'kerb', path: 'main', from: 96, to: 284, side: 'left', width: 1.7 },
  { type: 'kerb', path: 'main', from: 232, to: 300, side: 'right', width: 1.7 },
  { type: 'kerb', path: 'main', from: 284, to: 324, side: 'left', width: 0.8 },
  { type: 'kerb', path: 'main', from: 402, to: 486, side: 'right', width: 1.7 },
  // Outside of the climb: concrete at the bottom, tyres round the top.
  { type: 'barrier', path: 'main', from: 0, to: 128, side: 'right', style: 'concrete', gap: 2.4, banners: true },
  { type: 'barrier', path: 'main', from: 128, to: 270, side: 'right', style: 'tyres', gap: 2.6 },
  { type: 'barrier', path: 'main', from: 270, to: 330, side: 'right', style: 'tyres', gap: 3.2 },
  // The median between the climb and the way back down: tyres and sponsor cloths, open road above.
  { type: 'barrier', path: 'main', from: 18, to: 96, side: 'left', style: 'concrete', gap: 2.6, banners: true },
  { type: 'barrier', path: 'main', from: 96, to: 176, side: 'left', style: 'tyres', gap: 2.6, colours: ['black', 'black', 'yellow'], block: 5 },
  { type: 'barrier', path: 'main', from: 176, to: 326, side: 'left', style: 'none' },
  { type: 'barrier', path: 'main', from: 326, to: 440, side: 'left', style: 'none' },
  // Outside of the way back down: tyres in long red and yellow blocks.
  { type: 'barrier', path: 'main', from: 330, to: 492, side: 'right', style: 'tyres', gap: 2.6, block: 9 },
  // The grass between the pit exit and the track, and the bare plot in the middle of the valley.
  { type: 'ground', points: pxPath([[420, 706], [500, 734], [575, 734], [660, 704], [740, 640], [790, 600], [770, 640], [700, 700], [600, 748], [500, 750]]), colour: '#76964f' },
  { type: 'ground', points: pxPath([[520, 636], [600, 642], [690, 606], [770, 532], [812, 470], [765, 440], [690, 494], [560, 596]]), colour: '#5e5349' },
  { type: 'landmark', style: 'digger', ...frontPx([640, 590], [665, 575]), depth: 4 },
  // --- Spectators
  // The big stand over the joker and the outer loop.
  { type: 'landmark', style: 'stand', ...frontPx([497, 275], [329, -9]), depth: 24, tiers: 19 },
  // The stand at the top of the hill, by the hairpin.
  { type: 'landmark', style: 'stand', ...frontPx([1178, -26], [968, 82]), depth: 18, tiers: 13 },
  { type: 'crowd', path: 'main', from: 408, to: 470, side: 'right', depth: 12 },
  { type: 'crowd', path: 'main', from: 176, to: 262, side: 'right', depth: 9 },
  { type: 'crowd', path: 'main', from: 640, to: 730, side: 'right', depth: 8 },
];

// The drawing gives 62% asphalt: the gravel of the outer loop starts a little earlier to make it Luke's 60/40.
const mainRuns = surfaceRuns(mainPx);
{
  const gravel = mainRuns.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
  const shift = LAP_LENGTH_M * GRAVEL_SHARE - gravel;
  const last = mainRuns[mainRuns.length - 1];
  last.from = round(last.from - shift);
  mainRuns[mainRuns.length - 2].to = round(mainRuns[mainRuns.length - 2].to - shift);
}

const track: TrackDef = {
  id: 'track-04',
  name: 'Spa-Francorchamps',
  notes: 'The rallycross circuit at Spa-Francorchamps, Belgium. Traced from tracks/source/track-04-layout.png by scripts/trace-track-04.ts.',
  metresPerDrawingPx: round(SCALE * 10000) / 10000,
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: 11, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 14, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: { main: mainRuns, joker: surfaceRuns(jokerPx), start: surfaceRuns(startPx) },
  elevation: { plane, bumps, banks },
  startLine: { path: 'main', s: 0 },
  // The grid is at the top of the old start straight, beside the old pits.
  grid: { path: 'start', frontRowGap: round(startLen - 40), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [],
  cameras: [],
  scenery,
};

// The jump: a small ridge across the gravel diagonal, after the joker rejoins and before the line.
{
  const s = sMain(...JUMP_PX);
  const p = mainPath.sample(s);
  track.elevation.ridges = [
    { x: round(p.x), z: round(p.z), dirX: Math.round(p.tx * 1000) / 1000, dirZ: Math.round(p.tz * 1000) / 1000, h: 0.4, up: 8, down: 14, halfWidth: 8.5, edge: 5 },
  ];
  track.jumps = [{ path: 'main', s, note: 'Small jump after the joker' }];
}

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
const dirt = track.surfaces.main!.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
console.log(`main ${polylineLength(mainCtrl, true).toFixed(0)} m (${((1 - dirt / LAP_LENGTH_M) * 100).toFixed(0)}% asphalt / ${((dirt / LAP_LENGTH_M) * 100).toFixed(0)}% gravel), joker ${jokerLen.toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('surfaces', track.surfaces);
console.log('bumps', bumps.length, 'max |amp|', Math.max(...bumps.map((b) => Math.abs(b.h))).toFixed(1), 'jump', track.jumps[0]);
console.log('banks', banks);

// Check image: traced routes over the drawing.
const img = await loadImage(DRAWING);
const SC = 2;
const c = createCanvas(img.width * SC, img.height * SC);
const ctx = c.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, c.width, c.height);
ctx.drawImage(img, 0, 0, c.width, c.height);
const draw = (line: P[], closed: boolean, colour: string, raw: W[]) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x * SC, y * SC) : ctx.moveTo(x * SC, y * SC)));
  if (closed) ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = colour;
  for (const [x, y] of raw) {
    ctx.beginPath();
    ctx.arc(x * SC, y * SC, 4, 0, Math.PI * 2);
    ctx.fill();
  }
};
draw(mainPx, true, '#ff2bd6', MAIN);
draw(jokerPx, false, '#20d0ff', JOKER);
draw(startPx, false, '#40ff60', START);
writeFileSync(CHECK, c.toBuffer('image/png'));
