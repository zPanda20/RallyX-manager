/**
 * npx tsx scripts/trace-track-03.ts
 *
 * Builds tracks/track-03.json from Luke's drawing (tracks/source/track-03-layout.png),
 * based on Hell-Lånke in Norway: black = asphalt, grey = gravel. The waypoints
 * below were placed by hand along each route and are snapped sideways onto the
 * middle of the drawn band. Also writes tracks/source/track-03-trace-check.png.
 *
 * How the drawing is read: the grid is on the short straight at the bottom
 * right (by race control), facing west. It merges with the end of the lap and
 * climbs steeply to turn 1, the long right-hander at the bottom left. The lap
 * runs up and east to the turn 3 hairpin (left), back west and north to the
 * banked gravel hairpin at the top left (turn 6), down the long gravel descent
 * through turn 8, east to the turn 9 hairpin at the far right, and steeply back
 * up to the line. The joker (gravel, 2a) leaves on the outside before turn 1,
 * runs out west to a banked hairpin and rejoins after turn 1.
 *
 * The timing line is just past where the grid straight merges with the lap (the
 * drawing's chequered flag is about 65 m earlier, on the lap's return): there
 * the start run counts as the run-up to lap 1, as on the other tracks.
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
const DRAWING = resolve(ROOT, 'tracks/source/track-03-layout.png');
const OUT = resolve(ROOT, 'tracks/track-03.json');
const CHECK = resolve(ROOT, 'tracks/source/track-03-trace-check.png');

/** Main lap length (m): Hell-Lånke is 1.019 km. */
const LAP_LENGTH_M = 1019;
/** The timing line, just past where the grid straight merges with the lap (px). */
const START_LINE_PX: [number, number] = [660, 1008.5];
const MAIN_WIDTH = 16;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions, and points by the chequered flag). */
type W = [number, number] | [number, number, 1];

// Main lap, in driving order from the timing line (heading west, up the climb to turn 1).
const MAIN: W[] = [
  [660, 1008.5, 1], [620, 1012], [580, 1011], [520, 1016], [460, 1021], [400, 1027], [350, 1031], [305, 1032],
  // Turn 1: the long right-hander up the west side.
  [268, 1024], [240, 1005], [222, 975], [212, 940], [208, 900], [210, 860], [218, 825], [232, 795], [252, 770], [278, 750],
  [310, 735], [350, 722], [395, 712], [440, 703], [485, 696], [530, 688], [565, 680],
  // Turn 3: the left hairpin, then back west.
  [592, 668], [610, 650], [620, 628], [622, 605], [615, 580], [600, 560], [578, 543], [550, 530], [515, 521], [478, 516],
  [440, 513], [405, 508], [370, 500], [335, 488], [305, 468], [282, 442], [262, 410], [243, 377], [225, 348], [207, 318],
  [193, 288], [183, 255], [177, 220], [175, 185],
  // Turn 6: the banked gravel hairpin at the top left.
  [176, 160], [182, 130], [195, 100], [212, 75], [235, 52], [262, 37], [292, 30], [322, 32], [350, 42], [375, 55],
  [400, 75], [430, 100], [460, 127], [490, 153], [520, 180],
  // The long gravel descent through turns 7 and 8.
  [550, 207], [578, 235], [600, 262], [618, 290], [636, 320], [655, 352], [675, 385], [695, 418], [715, 452], [735, 487],
  [752, 518], [768, 548], [785, 578], [805, 605], [830, 624], [862, 633],
  // Asphalt east to the turn 9 hairpin, then steeply back up to the line.
  [900, 636], [940, 634], [980, 630], [1020, 624], [1060, 614], [1100, 604], [1140, 598], [1180, 600], [1212, 614],
  // Turn 9, on the measured band centres.
  [1231.5, 640, 1], [1247, 660, 1], [1256, 680, 1], [1260, 700, 1], [1260.5, 720, 1], [1258.5, 740, 1], [1252.5, 760, 1],
  [1241.5, 780, 1], [1222, 800], [1190, 815], [1150, 825], [1110, 835],
  [1070, 847], [1030, 860], [990, 873], [952, 887, 1], [915, 902, 1], [878, 918, 1],
  // Down the diagonal and bending onto the grid straight (laid on the measured band centres: the two bands merge here).
  [842, 936.5, 1], [815, 949, 1], [790, 961, 1], [766, 973, 1], [744, 984, 1], [724, 993, 1], [706, 999.5, 1], [688, 1004, 1],
];

// Joker (gravel): leaves on the outside before turn 1, out west to the banked
// hairpin (2a), and back east to rejoin after turn 1. The ends are set onto
// the lap's spline below.
const JOKER: W[] = [
  // Where it leaves, the gravel band runs under the lap's band: laid on its measured centre.
  [430, 1031, 1], [390, 1034.5, 1], [350, 1036.5, 1], [315, 1035.5, 1], [285, 1031, 1], [260, 1025, 1], [240, 1019, 1],
  [220, 1010.5, 1], [200, 998.5, 1], [180, 982.5], [140, 948.5], [100, 915.5], [78, 890], [55, 858], [37, 818], [27, 792], [25, 768], [32, 746], [48, 731], [72, 722], [100, 719],
  [135, 720], [175, 722], [215, 721], [255, 719], [295, 716], [335, 713], [375, 709], [412, 705, 1], [450, 700, 1],
];

// Start spur: the grid straight from race control, merging with the lap.
// The band is straight: its measured centre is y = 974.5 + (1000 - x) / 10.
const START: W[] = [1120, 1080, 1040, 1000, 960, 920, 880, 840, 800, 760, 725, 690].map((x): W => [x, 974.5 + (1000 - x) / 10, 1]);

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = grey (gravel), 0 = background. Anti-aliased edges count as background. */
const inkClass = ([r, g, b, a]: [number, number, number, number]) => (a < 160 ? 0 : r < 50 && g < 50 && b < 50 ? 1 : r > 105 && r < 160 && Math.abs(r - g) < 12 && Math.abs(r - b) < 12 ? 2 : 0);

function trace(pts: W[], prefer: number): P[] {
  return pts.map((p, i) => {
    if (p[2] === 1) return [p[0], p[1]];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSidewaysByColour(drawing, [p[0], p[1]], [next[0] - prev[0], next[1] - prev[1]], 22, inkClass, prefer);
  });
}

const mainPx = catmullRom(trace(MAIN, 1), true, 2);
// Junction ends sit exactly on the lap's spline.
const onMain = (p: P): P => mainPx.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best));
const jokerPts = trace(JOKER, 2);
jokerPts[0] = onMain(jokerPts[0]);
jokerPts[jokerPts.length - 1] = onMain(jokerPts[jokerPts.length - 1]);
const startPts = trace(START, 1);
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

// Surfaces along the main route from the drawing's colour (grey = gravel).
function surfaceRuns(px: P[]) {
  const runs: { from: number; to: number; type: 'asphalt' | 'dirt' }[] = [];
  let s = 0;
  for (let i = 0; i < px.length; i++) {
    if (i > 0) s += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    const [r, g, b, a] = colourAt(drawing, px[i][0], px[i][1]);
    const type = a > 128 && r > 80 && r < 200 && Math.abs(r - g) < 15 && Math.abs(r - b) < 15 ? 'dirt' : 'asphalt';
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

// --- Elevation ---------------------------------------------------------------------
// Height targets (m) at drawing positions. The low point is the turn 9 hairpin;
// the lap climbs very sharply out of it, keeps climbing up the start straight to
// turn 1, stays high round turns 1-5, peaks at the turn 6 hairpin and drops down
// the long gravel descent. The joker stays nearly flat.
const TARGETS: [number, number, number][] = [
  // The grid straight and the steep climb from the line to turn 1.
  [1120, 963, 7.5], [1000, 975, 9], [880, 987, 11], [790, 996, 12.2],
  [660, 1008, 13], [580, 1011, 15.5], [460, 1021, 18.5], [350, 1031, 21.2], [260, 1018, 22.8], [222, 975, 23.5],
  // Turns 1-3: level round turn 1, easing down to the turn 3 hairpin.
  [210, 900, 24], [250, 772, 24], [400, 712, 23.8], [565, 680, 22.8], [622, 605, 22.2],
  // Back west and up to the top of the hill at turn 6.
  [520, 522, 22.8], [400, 507, 24], [300, 463, 26], [243, 377, 27.5], [195, 290, 29], [176, 200, 30.5],
  [200, 90, 31.5], [290, 30, 31.8], [380, 58, 31.2], [460, 127, 30], [525, 180, 28.5],
  // The long gravel descent and the run east to the bottom of turn 9.
  [600, 262, 26], [655, 352, 23], [715, 452, 19.8], [768, 548, 16.5], [830, 624, 13.2], [900, 636, 10.5], [990, 630, 7.5], [1060, 614, 5],
  [1180, 600, 2.5], [1240, 640, 1], [1260, 700, 0.3],
  // Very steeply back up out of turn 9, then on up the diagonal to the line.
  [1245, 778, 2.5], [1205, 812, 5.5], [1110, 835, 8.5], [990, 873, 10.5], [860, 927, 11.6],
  // The joker: level all the way round, a little below turn 1.
  [245, 1005, 22.3], [180, 982, 22.3], [100, 915, 22.3], [55, 858, 22.4], [27, 790, 22.5], [60, 725, 22.6], [175, 722, 23],
  [295, 716, 23.5],
];

// A level base, then Gaussian bumps through the targets (a regularised RBF
// fit), so the field matches the targets and is smooth.
const pts = TARGETS.map(([x, y, h]) => ({ p: at(x, y), h }));
// Level shoulders: the same height 20 m either side of each target, unless
// that lands near another road. That keeps each road level across (banks add
// the tilt) and lets the ground settle to the base level further out.
{
  const routes = [mainCtrl, jokerCtrl, startCtrl].map((points, i) => new TrackPath({ closed: i === 0, width: 14, points }));
  const near = (x: number, z: number) => routes.some((r) => r.project(x, z).dist < 15);
  for (const t of [...pts]) {
    const [r, pr] = routes.map((r) => [r, r.project(t.p[0], t.p[1])] as const).sort((a, b) => a[1].dist - b[1].dist)[0];
    const q = r.sample(pr.s);
    for (const side of [-1, 1]) {
      const x = t.p[0] - q.tz * 20 * side;
      const z = t.p[1] + q.tx * 20 * side;
      if (!near(x, z)) pts.push({ p: [round(x), round(z)], h: t.h });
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
// Level at the targets' mean: away from the track the ground settles back to
// that, so the circuit sits in a bowl among the hills like the real one.
const plane = { h0: round(pts.reduce((a, q) => a + q.h, 0) / pts.length), dhdx: 0, dhdz: 0 };
const R = 40;
const K = pts.map((a) => pts.map((b) => Math.exp(-(((a.p[0] - b.p[0]) ** 2 + (a.p[1] - b.p[1]) ** 2) / (R * R)))));
const resid = pts.map(({ p, h }) => h - (plane.h0 + plane.dhdx * p[0] + plane.dhdz * p[1]));
const amps = solve(K.map((row, i) => row.map((v, j) => v + (i === j ? 0.05 : 0))), resid);
const bumps = pts.map(({ p }, i) => ({ x: p[0], z: p[1], r: R, h: round(amps[i]) }));

// --- Banking -------------------------------------------------------------------------
// Fit a banked arc to the tightest part of a corner: centre of curvature,
// radius and angular extent from the traced route.
function bankFor(points: P[], closed: boolean, nearPx: P, slope: number, minK: number): BankDef {
  const path = new TrackPath({ closed, width: 14, points });
  const [nx, nz] = at(...nearPx);
  const s0 = path.project(nx, nz).s;
  // Grow the arc both ways while the curvature stays above minK.
  const kAt = (s: number) => path.sample(s).k;
  const sign = Math.sign(kAt(s0));
  let a = s0;
  let b = s0;
  while (b - s0 < 150 && Math.abs(kAt(b + 1)) > minK && Math.sign(kAt(b + 1)) === sign) b += 1;
  while (s0 - a < 150 && Math.abs(kAt(a - 1)) > minK && Math.sign(kAt(a - 1)) === sign) a -= 1;
  // Centre: mean of the centres of curvature over the arc.
  let cx = 0;
  let cz = 0;
  let n = 0;
  for (let s = a; s <= b; s += 1) {
    const q = path.sample(s);
    const rr = 1 / q.k; // signed: positive = centre on the right (-tz, tx)
    cx += q.x - q.tz * rr;
    cz += q.z + q.tx * rr;
    n++;
  }
  cx /= n;
  cz /= n;
  let rSum = 0;
  for (let s = a; s <= b; s += 1) {
    const q = path.sample(s);
    rSum += Math.hypot(q.x - cx, q.z - cz);
  }
  const r = rSum / n;
  const ang = (s: number) => {
    const q = path.sample(s);
    return Math.atan2(q.z - cz, q.x - cx);
  };
  // Pad the arc a little so the banking eases in before the corner and out after it.
  let a0 = ang(a);
  let a1 = ang(b);
  const mid = ang((a + b) / 2);
  const TAU = Math.PI * 2;
  const wrap = (v: number) => ((v % TAU) + TAU) % TAU;
  // Sweep from a0 increasing to a1 must pass through mid; otherwise travel goes the other way.
  if (wrap(mid - a0) > wrap(a1 - a0)) [a0, a1] = [a1, a0];
  const pad = 0.25;
  return {
    x: round(cx),
    z: round(cz),
    r: round(r),
    slope,
    halfWidth: 9,
    edge: 9,
    a0: Math.round((a0 - pad) * 1000) / 1000,
    a1: Math.round((a1 + pad) * 1000) / 1000,
    fade: 0.45,
  };
}
const banks: BankDef[] = [
  // Turn 6: the heavily banked gravel hairpin (about 13.5 degrees).
  bankFor(mainCtrl, true, [250, 40], 0.24, 1 / 70),
  // The joker's far end (about 6 degrees).
  bankFor(jokerCtrl, false, [30, 780], 0.1, 1 / 35),
];

// --- Scenery helpers -----------------------------------------------------------------
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: mainCtrl });
const sMain = (x: number, y: number) => Math.round(mainPath.project(...at(x, y)).s);
const rect = (x0: number, y0: number, x1: number, y1: number) => {
  const [a, b] = at(x0, y0);
  const [c, d] = at(x1, y1);
  return { x0: Math.min(a, c), z0: Math.min(b, d), x1: Math.max(a, c), z1: Math.max(b, d) };
};

const track: TrackDef = {
  id: 'track-03',
  name: 'Hell-Lanke',
  notes: 'Based on Hell-Lånke, Norway. Traced from tracks/source/track-03-layout.png by scripts/trace-track-03.ts.',
  metresPerDrawingPx: round(SCALE * 10000) / 10000,
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: 12, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 16, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: {
    main: surfaceRuns(mainPx),
    joker: [{ from: 0, to: round(jokerLen), type: 'dirt' }],
  },
  elevation: { plane, bumps, banks },
  startLine: { path: 'main', s: 0 },
  // The grid fills the straight by race control: back row near its start.
  grid: { path: 'start', frontRowGap: round(startLen - 30), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 12 },
  jumps: [],
  cameras: [],
  scenery: [
    { type: 'theme', name: 'nordic' },
    // Team paddock east of race control, at the foot of the hill.
    { type: 'paddock', ...rect(1150, 880, 1290, 1030) },
    // Race control, just behind the grid.
    { type: 'building', style: 'cabin', ...rect(1135, 995, 1175, 1030), face: 'north' },
    // Terraced stand by the grid and the line, looking up the climb to turn 1.
    { type: 'grandstand', path: 'start', from: 8, to: Math.round(startLen - 12), side: 'left', tiers: 8 },
    // Spectators on the grass banks: up the start climb, round turn 1, the turn 3
    // hairpin, the top of turn 6, along the gravel descent and round turn 9.
    { type: 'crowd', path: 'main', from: sMain(640, 1006), to: sMain(330, 1032), side: 'left', depth: 14 },
    { type: 'crowd', path: 'main', from: sMain(230, 800), to: sMain(395, 712), side: 'left', depth: 10 },
    { type: 'crowd', path: 'main', from: sMain(600, 660), to: sMain(560, 535), side: 'left', depth: 12 },
    { type: 'crowd', path: 'main', from: sMain(195, 100), to: sMain(375, 55), side: 'left', depth: 14 },
    { type: 'crowd', path: 'main', from: sMain(600, 262), to: sMain(752, 518), side: 'left', depth: 12 },
    { type: 'crowd', path: 'main', from: sMain(1215, 612), to: sMain(1190, 815), side: 'left', depth: 16 },
    // A red farm on the hillside beyond turn 9, and another west of the joker.
    { type: 'building', style: 'barn', ...rect(1380, 560, 1440, 600), face: 'south' },
    { type: 'building', style: 'house', ...rect(1395, 640, 1430, 668), face: 'south' },
    { type: 'building', style: 'barn', ...rect(-160, 560, -100, 600), face: 'south' },
  ],
};

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
const runs = track.surfaces.main!;
const dirt = runs.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
console.log(`main ${polylineLength(mainCtrl, true).toFixed(0)} m (${((1 - dirt / LAP_LENGTH_M) * 100).toFixed(0)}% asphalt / ${((dirt / LAP_LENGTH_M) * 100).toFixed(0)}% gravel), joker ${jokerLen.toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('surfaces', runs);
console.log('plane', plane, 'bumps', bumps.length, 'max |amp|', Math.max(...bumps.map((b) => Math.abs(b.h))).toFixed(1));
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
