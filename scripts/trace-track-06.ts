/**
 * npx tsx scripts/trace-track-06.ts
 *
 * Builds tracks/track-06.json from Luke's drawing (tracks/source/track-06-layout.png):
 * the rallycross circuit at Istanbul Park, Türkiye, black = asphalt, yellow = dirt.
 * The waypoints below were placed by hand along each route and are snapped
 * sideways onto the middle of the drawn band. Also writes
 * tracks/source/track-06-trace-check.png.
 *
 * How the drawing is read: the drawing's bottom straight is the Formula 1 main
 * straight, its long diagonal is the Formula 1 back straight, and the joker is
 * Formula 1 turn 12. The grid is on the stub at the right, in front of the F1 pit
 * building, running up the drawing. The lap turns left onto the back straight,
 * left through the link (the joker carries on round turn 12), right and left
 * through turns 13 and 14 onto the main straight, then left off it onto the dirt
 * infield and back to the grid straight.
 *
 * The timing line is just past where the grid straight merges with the lap.
 *
 * Everything that isn't in the drawing (scale, widths, elevation, grid, scenery)
 * is set here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, loadDrawing, polylineLength, snapSidewaysByColour } from './lib/drawingTrace';
import type { TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-06-layout.png');
const OUT = resolve(ROOT, 'tracks/track-06.json');
const CHECK = resolve(ROOT, 'tracks/source/track-06-trace-check.png');

/** Luke's figures. */
const LAP_LENGTH_M = 1346;
const DIRT_SHARE = 0.42;
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 12;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions). */
type W = [number, number] | [number, number, 1];

/** x of the grid straight's centreline at a drawing height. */
const gridX = (y: number) => 1228 + ((y - 170) * 32) / 520;
const onGrid = (y: number): W => [gridX(y), y, 1];
/** The timing line, just past where the grid straight merges with the lap (px). */
const START_LINE_PX: P = [gridX(335), 335];

// Main lap, in driving order from the timing line.
const MAIN: W[] = [
  onGrid(335), onGrid(270), onGrid(210), [1225, 150], [1212, 119], [1185, 108], [1140, 107], [1095, 98], [1050, 78], [1000, 50], [940, 28], [880, 20, 1], [830, 28], [790, 45],
  // The back straight.
  [700, 92], [600, 145], [500, 198], [400, 251], [330, 288, 1], [290, 310, 1],
  // The joker carries straight on round turn 12; the lap takes the link.
  [250, 338, 1], [212, 380, 1], [193, 430, 1], [197, 485, 1], [222, 536, 1], [262, 568, 1], [310, 578, 1], [355, 577],
  // Turns 13 and 14, then the main straight.
  [455, 573], [510, 588], [543, 628], [550, 680], [541, 735], [520, 850], [499, 965], [492, 1010], [503, 1057], [535, 1085], [580, 1092], [620, 1087], [700, 1071], [800, 1051], [900, 1031], [990, 1013],
  // Left off it, onto the dirt.
  [1030, 993], [1051, 955], [1048, 910], [1025, 885], [990, 875], [950, 881], [890, 893], [830, 907], [785, 908], [750, 885], [736, 840], [742, 780], [760, 700], [785, 590], [803, 520], [807, 480], [796, 440], [770, 420], [735, 416],
  [650, 417], [560, 419], [475, 420], [440, 412], [424, 385], [432, 360], [455, 345], [550, 296], [650, 244], [740, 198], [790, 189], [830, 202], [857, 230],
  [880, 282], [910, 350], [940, 420], [955, 470], [957, 520], [952, 570], [940, 640], [925, 722], [926, 757], [945, 777], [975, 778], [1020, 770], [1060, 750], [1090, 718], [1110, 685], [1128, 652],
  // Back onto the grid straight.
  [1160, 592], [1190, 537], [1213, 493, 1], [1231, 452, 1], [1240, 412, 1], onGrid(372),
];
// Joker: Formula 1 turn 12, all asphalt.
const JOKER: W[] = [
  [330, 288, 1], [290, 308, 1], [250, 328, 1], [205, 351, 1], [150, 372, 1], [100, 384, 1], [55, 395, 1], [29, 410, 1], [20, 434, 1], [28, 457, 1], [46, 472, 1], [120, 507, 1], [200, 545, 1], [255, 565, 1], [305, 576, 1], [355, 577, 1],
];
// Start spur: ends a few metres before the timing line (ending on it confuses the lap count).
const START: W[] = [690, 660, 630, 600, 570, 540, 510, 480, 450, 420, 390, 365].map(onGrid);

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = yellow (dirt), 0 = background. */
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

const SCALE = LAP_LENGTH_M / polylineLength(mainPx, true); // metres per px
const round = (v: number) => Math.round(v * 100) / 100;
const toM = ([x, y]: P): P => [round((x - START_LINE_PX[0]) * SCALE), round((y - START_LINE_PX[1]) * SCALE)];
/** A drawing position in track metres. */
const at = (x: number, y: number) => toM([x, y]);

// Surfaces along a route from the drawing's colour (yellow = dirt).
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
  return runs;
}

// Thin the route to control points about `everyM` apart (see trace-track-02.ts).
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
    if (acc < everyM / 2 && out.length > 1) out.pop();
    out.push(px[px.length - 1]);
  }
  return out.map(toM);
}

const mainCtrl = controlPoints(mainPx, 5, true);
const jokerCtrl = controlPoints(jokerPx, 4, false);
const startCtrl = controlPoints(startPx, 6, false);
const startLen = polylineLength(startCtrl, false);
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: mainCtrl });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: jokerCtrl });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: startCtrl });
const sMain = (x: number, y: number) => Math.round(mainPath.project(...at(x, y)).s);

/**
 * The Formula 1 main straight's own frame: t metres along it (away from turn 14)
 * from beside the hairpin onto the dirt, d metres to its left, where the pits are.
 */
const D0: P = [1000, 1011.5];
const DIR: P = (() => {
  const l = Math.hypot(400, 80);
  return [400 / l, -80 / l];
})();
const f1Px = (t: number, d: number): P => [D0[0] + (DIR[0] * t + DIR[1] * d) / SCALE, D0[1] + (DIR[1] * t - DIR[0] * d) / SCALE];
const f1M = (t: number, d: number) => toM(f1Px(t, d));

// --- Elevation ---------------------------------------------------------------------
/** The hillside with the Türkiye letters: a grass ridge in the infield, facing the grid. */
const RIDGE: { px: P; r: number; h: number }[] = [225, 265, 305, 345, 385, 425].map((y) => ({ px: [1046, y], r: 15, h: 3.1 }));
const land = (x: number, z: number) =>
  RIDGE.reduce((h, b) => {
    const [bx, bz] = at(...b.px);
    return h + b.h * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (b.r * b.r));
  }, 5);
// Height targets (m) at drawing positions: level in front of the pits, down the
// back straight to the joker, up through turns 13 and 14, and a rolling infield.
const TARGETS: [number, number, number][] = [
  [1260, 690, 6.6], [1252, 560, 6.4], [1244, 430, 6.3], [1236, 300, 6.4], [1228, 180, 6.9],
  [1190, 108, 7.4], [1100, 100, 8.2], [1000, 50, 9], [880, 20, 9.2], [790, 45, 8.6], [690, 97, 7.2], [580, 155, 5.4], [480, 208, 3.8], [380, 262, 2.4], [290, 309, 1.4],
  [200, 440, 0.6], [150, 372, 0.6], [55, 395, 0], [20, 434, -0.1], [55, 474, 0], [140, 514, 0.4], [230, 545, 0.8], [320, 578, 1.2], [455, 573, 2.2],
  [548, 660, 3.4], [528, 800, 4.6], [499, 965, 5.6], [500, 1050, 6], [580, 1092, 6.2], [700, 1071, 6.3], [850, 1041, 6.4], [1000, 1012, 6.6], [1050, 940, 6.4],
  // The dirt: down away from the pits, along the bottom, up to the crest, and rolling back to the line.
  [975, 876, 5.9], [880, 896, 5], [785, 908, 4.2], [736, 840, 3.6], [750, 740, 3.6], [775, 630, 4], [800, 535, 4.1], [800, 450, 3.7], [735, 416, 3.4], [620, 418, 3], [500, 420, 2.7], [424, 385, 2.6],
  [470, 337, 3], [560, 291, 4], [650, 244, 5], [740, 198, 5.8], [800, 190, 6], [857, 230, 5.8], [890, 305, 5], [925, 385, 4.4], [952, 480, 4.4], [950, 580, 4.9], [930, 690, 5.5], [935, 768, 5.8], [1020, 770, 6], [1090, 718, 6.2], [1150, 610, 6.3], [1200, 520, 6.3],
  // Around: outside the joker and turns 13 and 14, and the back straight as it comes down from turn 11.
  [-120, 420, -0.4], [60, 650, 0], [-60, 250, 0.4], [250, 800, 2.6], [300, 1000, 4.6], [1000, -67, 10], [1200, -170, 11.4], [1450, -300, 13], [1750, -450, 14], [2050, -590, 14.4],
];
// The pits, the main straight and the paddock stand on a level shelf.
for (const t of [60, 110, 160, 210, 260, 310, 360, 410, 460]) for (const d of [-60, -25, 0, 30, 60, 90, 120, 160, 200]) TARGETS.push([...f1Px(t, d), 6.8]);
for (const t of [-90, -40, 10]) for (const d of [-60, -28]) TARGETS.push([...f1Px(t, d), 6.4]);

const routes = [mainPath, jokerPath, startPath];
const pts = TARGETS.map(([x, y, h]) => ({ p: at(x, y), h }));
// The ridge's foot stays off the dirt beside it: hold both edges of that road level with its middle.
for (const [x, y, h] of [[875, 270, 5.4], [905, 340, 4.8], [935, 408, 4.4], [956, 490, 4.4]]) {
  const s = mainPath.project(...at(x, y)).s;
  for (const l of [-9, 0, 9]) pts.push({ p: mainPath.pointAt(s, l).map(round) as P, h });
}
// Level shoulders 18 m either side of each target, unless that lands near
// another road, so each road is level across.
for (const t of [...pts]) {
  const [r, pr] = routes.map((r) => [r, r.project(t.p[0], t.p[1])] as const).sort((a, b) => a[1].dist - b[1].dist)[0];
  if (pr.dist > 8) continue;
  const q = r.sample(pr.s);
  for (const side of [-1, 1]) {
    const x = t.p[0] - q.tz * 18 * side;
    const z = t.p[1] + q.tx * 18 * side;
    const onRidge = land(x, z) > 5.3;
    if (!onRidge && !routes.some((r) => r.project(x, z).dist < 14) && !pts.some((o) => Math.hypot(o.p[0] - x, o.p[1] - z) < 12)) pts.push({ p: [round(x), round(z)], h: t.h });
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
// The ridge first, then bumps for what is left (a regularised RBF fit).
const R = 42;
const K = pts.map((a) => pts.map((b) => Math.exp(-(((a.p[0] - b.p[0]) ** 2 + (a.p[1] - b.p[1]) ** 2) / (R * R)))));
const amps = solve(
  K.map((row, i) => row.map((v, j) => v + (i === j ? 0.06 : 0))),
  pts.map(({ p, h }) => h - land(p[0], p[1])),
);
const bumps = [
  ...RIDGE.map((b) => ({ x: at(...b.px)[0], z: at(...b.px)[1], r: b.r, h: b.h })),
  ...pts.map(({ p }, i) => ({ x: p[0], z: p[1], r: R, h: round(amps[i]) })),
];

// --- Scenery helpers -----------------------------------------------------------------
const pxPath = (pts: P[]) => pts.map((p) => at(...p));
const dir4 = (x: number, z: number) => ({ dirX: Math.round(x * 1e4) / 1e4, dirZ: Math.round(z * 1e4) / 1e4 });
/** A landmark whose front runs between two drawing positions (its depth is to the right of that). */
const frontPx = (a: P, b: P) => {
  const [ax, az] = at(...a);
  const [bx, bz] = at(...b);
  const l = Math.hypot(bx - ax, bz - az);
  return { x: ax, z: az, ...dir4((bx - ax) / l, (bz - az) / l), length: round(l) };
};
/** A landmark placed in the main straight's frame: `along` runs with it, `up` runs left away from it, `back` against it. */
const frontF1 = (t: number, d: number, way: 'along' | 'up' | 'back', length: number) => {
  const [x, z] = f1M(t, d);
  const v: P = way === 'along' ? DIR : way === 'back' ? [-DIR[0], -DIR[1]] : [DIR[1], -DIR[0]];
  return { x, z, ...dir4(...v), length };
};
const f1Rect = (t0: number, t1: number, d0: number, d1: number): P[] => [f1M(t0, d0), f1M(t1, d0), f1M(t1, d1), f1M(t0, d1)];

/** The pit building starts this far along the main straight. */
const PITS_T = 96;
const PITS_LENGTH = 290;
const BLUE = '#3d7fe0';
const armco = (path: string, from: number, to: number, side: 'left' | 'right', gap = 2.6) => ({ type: 'barrier', path, from, to, side, style: 'armco', gap, colours: [BLUE] });
const S_SPLIT = sMain(330, 288);
const S_MERGE = sMain(355, 577);
const S_DIRT = sMain(1035, 893);

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'anatolia' },
  { type: 'clouds', count: 14 },
  // --- The Formula 1 circuit: the main straight on to turn 1, and the back straight down from turn 11.
  { type: 'circuit', id: 'f1-main', points: [f1M(-2, 0), f1M(20, 0), f1M(60, 0), f1M(120, 0), f1M(200, 0), f1M(300, 0), f1M(400, 0), f1M(470, 2), f1M(515, 14), f1M(545, 42), f1M(560, 80), f1M(585, 125), f1M(640, 160)], width: 15, runoff: 3, green: false, kerbs: true, walls: true },
  { type: 'circuit', id: 'f1-back', points: pxPath([[790, 42], [850, 11], [950, -41], [1100, -119], [1300, -222], [1500, -326], [1750, -450], [2050, -590], [2300, -640]]), width: 14, runoff: 4, green: true, kerbs: false, walls: true },
  { type: 'circuit', id: 'pit-lane', points: [f1M(38, 10), f1M(52, 17), f1M(66, 19), f1M(120, 19), f1M(200, 19), f1M(300, 19), f1M(400, 19), f1M(440, 15)], width: 10, runoff: 0 },
  { type: 'barrier', path: 'f1-main', from: 44, to: 470, side: 'left', style: 'pitwall', gap: 4 },
  { type: 'ground', points: f1Rect(60, 430, 8, 31), colour: '#8a8a88' },
  // The concrete forecourt, the lawn and the paddock.
  { type: 'ground', points: f1Rect(74, 400, 50, 150), colour: '#83827f' },
  { type: 'ground', points: f1Rect(58, 94, 32, 74), colour: '#6f9a48' },
  // The wide run-off outside turns 12 to 14.
  { type: 'ground', points: pxPath([[-40, 330], [150, 335], [60, 380], [0, 400], [-10, 460], [40, 500], [220, 575], [320, 610], [460, 606], [500, 640], [505, 720], [440, 740], [200, 660], [-20, 570], [-80, 450]]), colour: '#96948e' },
  { type: 'ground', points: pxPath([[470, 930], [455, 1040], [510, 1125], [600, 1135], [600, 1190], [440, 1180], [390, 1060], [420, 920]]), colour: '#96948e' },
  // --- The pit building, its end tower looking down on the dirt
  { type: 'landmark', style: 'istanbul-pits', ...frontF1(PITS_T, 30, 'up', 38), depth: PITS_LENGTH },
  { type: 'landmark', style: 'helipad', ...frontF1(76, 52, 'along', 1), depth: 1 },
  { type: 'landmark', style: 'flagpoles', ...frontF1(88, 34, 'up', 32), depth: 1 },
  { type: 'landmark', style: 'trucks', ...frontF1(150, 88, 'along', 120), depth: 14 },
  { type: 'landmark', style: 'trucks', ...frontF1(130, 116, 'along', 150), depth: 14 },
  { type: 'landmark', style: 'tents', ...frontF1(285, 90, 'along', 60), depth: 26 },
  { type: 'landmark', style: 'trucks', ...frontF1(150, 146, 'along', 110), depth: 14 },
  { type: 'landmark', style: 'rx-gantry', ...frontF1(34, 12, 'back', 1), dirX: -dir4(...DIR).dirZ, dirZ: dir4(...DIR).dirX, length: 24, depth: 1.6 },
  // --- The grandstands: the main one under its long white roof, open ones down to turn 14 and outside turn 13
  { type: 'landmark', style: 'istanbul-stand', ...frontF1(24, -17, 'along', 300), depth: 34, tiers: 28, roof: true },
  { type: 'landmark', style: 'istanbul-stand', ...frontF1(-78, -20, 'along', 92), depth: 20, tiers: 16 },
  { type: 'landmark', style: 'istanbul-stand', ...frontPx([195, 760], [370, 1010]), depth: 20, tiers: 16 },
  // --- The hillside facing the grid
  { type: 'landmark', style: 'turkiye-hill', ...frontPx([1152, 416], [1142, 236]), depth: 1 },
  // --- Barriers: blue armco round everything
  armco('main', 0, S_SPLIT + 4, 'left'),
  armco('main', 0, S_SPLIT, 'right'),
  armco('main', S_SPLIT + 4, S_DIRT, 'left'),
  armco('main', S_SPLIT, S_MERGE, 'right', 2),
  armco('main', S_MERGE, LAP_LENGTH_M, 'right'),
  armco('main', S_DIRT, LAP_LENGTH_M, 'left', 2.2),
  armco('joker', 0, Math.floor(jokerPath.length), 'left', 2),
  armco('joker', 0, Math.floor(jokerPath.length), 'right', 3),
  armco('start', 0, Math.floor(startPath.length), 'left'),
  armco('start', 0, Math.floor(startPath.length), 'right'),
  // --- Kerbs: red and white, on the outside of the exits too
  { type: 'kerb', path: 'main', from: sMain(1212, 119) - 8, to: sMain(1095, 98), side: 'right', width: 1.6, colours: ['red', 'white'] },
  { type: 'kerb', path: 'main', from: sMain(1000, 50) - 10, to: sMain(790, 45) + 20, side: 'right', width: 1.6, colours: ['red', 'white'] },
  { type: 'kerb', path: 'main', from: S_MERGE + 6, to: sMain(541, 735), side: 'left', width: 1.6, colours: ['red', 'white'] },
  { type: 'kerb', path: 'main', from: sMain(499, 965) - 14, to: sMain(700, 1071), side: 'right', width: 1.8, colours: ['red', 'white'] },
  { type: 'kerb', path: 'joker', from: 28, to: Math.floor(jokerPath.length) - 45, side: 'right', width: 1.6, colours: ['red', 'white'] },
  // --- Spectators on the banks
  { type: 'crowd', path: 'main', from: sMain(1000, 50), to: sMain(700, 92), side: 'right', depth: 7 },
  { type: 'crowd', path: 'joker', from: 20, to: 60, side: 'right', depth: 7 },
];

// Move the end of the dirt (before the line) so the split is Luke's 58/42.
const mainRuns = surfaceRuns(mainPx);
{
  const dirt = mainRuns.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
  const shift = LAP_LENGTH_M * DIRT_SHARE - dirt;
  console.log(`dirt as drawn ${dirt.toFixed(0)} m (${((dirt / LAP_LENGTH_M) * 100).toFixed(1)}%), its end moved ${shift.toFixed(1)} m`);
  const i = mainRuns.findIndex((r) => r.type === 'dirt');
  mainRuns[i].to = round(mainRuns[i].to + shift);
  mainRuns[i + 1].from = mainRuns[i].to;
}

const track: TrackDef = {
  id: 'track-06',
  name: 'Istanbul Park',
  notes: 'The rallycross circuit at Istanbul Park, Türkiye. Traced from tracks/source/track-06-layout.png by scripts/trace-track-06.ts.',
  metresPerDrawingPx: round(SCALE * 10000) / 10000,
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: JOKER_WIDTH, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: { main: mainRuns, joker: [{ from: 0, to: round(jokerPath.length), type: 'asphalt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: 5, dhdx: 0, dhdz: 0 }, bumps },
  startLine: { path: 'main', s: 0 },
  // As far back on the stub as five rows allow.
  grid: { path: 'start', frontRowGap: round(startLen - 36.5), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [],
  cameras: [],
  scenery,
};

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
console.log(`main ${mainPath.length.toFixed(0)} m, joker ${jokerPath.length.toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px, control points ${mainCtrl.length}`);
console.log('surfaces', mainRuns, 'bumps', bumps.length, 'max |amp|', Math.max(...bumps.map((b) => Math.abs(b.h))).toFixed(1));
// Tightest places and steepest slopes, for checking.
const heightAt = (x: number, z: number) => bumps.reduce((h, b) => h + b.h * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r)), 5);
for (const [name, p] of [['main', mainPath], ['joker', jokerPath], ['start', startPath]] as const) {
  let [k, ks, g, gs, c, cs] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    const s = p.ss[i];
    if (Math.abs(p.ks[i]) > k) [k, ks] = [Math.abs(p.ks[i]), s];
    const slope = Math.abs(heightAt(...p.pointAt(s + 3)) - heightAt(...p.pointAt(s - 3))) / 6;
    if (slope > g) [g, gs] = [slope, s];
    const cross = Math.abs(heightAt(...p.pointAt(s, 6)) - heightAt(...p.pointAt(s, -6))) / 12;
    if (cross > c) [c, cs] = [cross, s];
  }
  console.log(`${name}: tightest radius ${(1 / k).toFixed(1)} m at s=${ks.toFixed(0)}, steepest ${(g * 100).toFixed(1)}% at ${gs.toFixed(0)}, cross slope ${(c * 100).toFixed(1)}% at ${cs.toFixed(0)}`);
}

// Check image: traced routes over the drawing.
const img = await loadImage(DRAWING);
const c = createCanvas(img.width, img.height);
const ctx = c.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, c.width, c.height);
ctx.drawImage(img, 0, 0);
const draw = (line: P[], closed: boolean, colour: string, raw: W[]) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (closed) ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = colour;
  for (const [x, y] of raw) {
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
};
draw(mainPx, true, '#ff2bd6', MAIN);
draw(jokerPx, false, '#20d0ff', JOKER);
draw(startPx, false, '#40ff60', START);
writeFileSync(CHECK, c.toBuffer('image/png'));
