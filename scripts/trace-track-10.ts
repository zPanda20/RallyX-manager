/**
 * npx tsx scripts/trace-track-10.ts
 *
 * Builds tracks/track-10.json from Luke's drawing (tracks/source/track-10-layout.png,
 * enlarged three times): the rallycross circuit at Yas Marina, Abu Dhabi, raced at
 * night. Black = asphalt, yellow = sand. The waypoints below were placed by hand
 * along each route and are snapped sideways onto the middle of the drawn band.
 * Also writes tracks/source/track-10-trace-check.png.
 *
 * How the drawing is read (the event map Luke sent marks the start, the joker and
 * the line): the grid is on the stub at the bottom, facing right, which is the
 * Formula 1 run up to the north hairpin. The lap turns left off it, round the
 * Formula 1 hairpin, down the Formula 1 back straight, then through the infield on
 * asphalt and sand. The joker leaves by the inner road and rejoins on the start
 * straight.
 *
 * Laid over Luke's satellite picture (scaled 1.549 and turned 90.9 degrees), the
 * drawing's hairpin and both its straights land on the Formula 1 track, so the
 * grandstands, the other Formula 1 roads and the painted run-off below are traced
 * from that picture, in the drawing's own pixels.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, loadDrawing, polylineLength, snapSidewaysByColour } from './lib/drawingTrace';
import type { TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-10-layout.png');
const OUT = resolve(ROOT, 'tracks/track-10.json');
const CHECK = resolve(ROOT, 'tracks/source/track-10-trace-check.png');

/** Luke's figures. */
const LAP_LENGTH_M = 1200;
const DIRT_SHARE = 0.37;
const MAIN_WIDTH = 15;
const JOKER_WIDTH = 12;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions). */
type W = [number, number] | [number, number, 1];

/** y of the start straight's centreline at a drawing x. */
const gridY = (x: number) => 564.5 - ((x - 400) * 57) / 600;
const onGrid = (x: number): W => [x, gridY(x), 1];
/** The timing line, just past where the start straight merges with the lap (px). */
const START_LINE_PX: P = [955, gridY(955)];

// Main lap, in driving order from the timing line.
const MAIN: W[] = [
  onGrid(955), onGrid(985), [1012, 502, 1], [1028, 486, 1], [1034, 455], [1042, 400], [1056, 366], [1083, 348], [1115, 352], [1180, 377], [1260, 408], [1340, 440], [1385, 459],
  // The Formula 1 hairpin, and the back straight.
  [1430, 465], [1463, 447], [1478, 410], [1468, 372], [1435, 345], [1350, 315], [1200, 261], [1050, 208], [900, 154], [835, 130],
  [800, 124], [768, 137], [750, 165], [735, 203], [714, 228], [688, 229], [652, 218], [635, 200], [636, 172], [645, 138], [641, 118], [618, 101],
  // Along the top: sand, a stretch of asphalt with the jump, and sand again.
  [560, 82], [495, 62], [430, 45], [350, 37], [280, 27], [220, 23], [184, 36], [145, 70], [90, 121], [40, 167], [23, 200], [27, 243], [48, 274], [80, 284], [107, 273],
  [150, 234], [190, 195], [213, 178], [242, 175, 1], [300, 194, 1],
  // The sand diagonal back to the start straight.
  [360, 217], [460, 252], [560, 288], [620, 315], [680, 346], [730, 379], [780, 424], [825, 470], [865, 497, 1], [905, 512, 1],
];
// Joker: the inner road, all asphalt, then along the start straight to the merge.
const JOKER: W[] = [
  [213, 178, 1], [242, 180, 1], [264, 202, 1], [288, 233, 1], [325, 256, 1], [375, 274], [430, 294], [458, 316], [470, 346], [462, 380], [460, 405], [474, 425], [505, 441], [535, 467], [570, 500, 1], [608, 522, 1], [650, 533, 1], [700, 534, 1], onGrid(760), onGrid(820), onGrid(870), [905, 513, 1],
];
// Start spur: ends a few metres before the timing line (ending on it confuses the lap count).
const START: W[] = [402, 440, 480, 520, 560, 600, 640, 680, 720, 760, 800, 840, 880, 915, 935].map(onGrid);

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = yellow (dirt), 0 = background. */
const inkClass = ([r, , b, a]: [number, number, number, number]) => (a < 160 ? 0 : r < 130 ? 1 : b < 170 ? 2 : 0);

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

/** A route's direction at a drawing position. */
const JUMP_PX: P = [470, 55];
const jumpAt = mainPath.sample(sMain(...JUMP_PX));

// --- Elevation ---------------------------------------------------------------------
// Yas Marina is built on level ground. A few soft rises and dips in the infield, and the jump.
const hill = (x: number, y: number, r: number, h: number) => ({ x: at(x, y)[0], z: at(x, y)[1], r, h });
const bumps = [
  hill(60, 190, 55, -1.1), // down into the far left hairpin
  hill(700, 175, 38, -0.9), // the dip through the link
  hill(330, 120, 60, 0.9),
  hill(560, 300, 45, 1.0), // over the sand diagonal
  hill(1250, 360, 80, 0.6),
];
const ridges = [{ x: round(jumpAt.x), z: round(jumpAt.z), dirX: round(jumpAt.tx * 100) / 100, dirZ: round(jumpAt.tz * 100) / 100, h: 1, up: 10, down: 28, halfWidth: MAIN_WIDTH / 2 + 1.5, edge: 6 }];

// --- Scenery -------------------------------------------------------------------------
const pxPath = (pts: P[]) => pts.map((p) => at(...p));
const m = (px: number) => Math.round(px * SCALE * 100) / 100;
const S_SPLIT = sMain(242, 175);
const S_MERGE = sMain(905, 512);
const L_JOKER = Math.floor(jokerPath.length);
const L_START = Math.floor(startPath.length);

/** Everything flat on the ground, traced from the satellite picture. */
const TARMAC = '#3f3e44';
const TARMAC_OLD = '#57565b';
const TEAL = '#1fa3bb';
const EDGE = '#4d8fc4';
const GRASS = '#46603a';
const PAVING = '#a5a19a';
const SAND = '#a08a68';
const road = (points: P[], width: number, colour = TARMAC, kerbs = true) => [
  { line: pxPath(catmullRom(points, false, 12)), width: m(width + 7), colour: EDGE },
  ...(kerbs ? [{ line: pxPath(catmullRom(points, false, 12)), width: m(width + 6), colour: '#e9e7e2', dash: [1.6, 1.6], dashColour: '#c4313a' }] : []),
  { line: pxPath(catmullRom(points, false, 12)), width: m(width), colour },
];
const F1_BACK: P[] = [[-110, -176], [0, -132], [130, -88], [300, -30], [480, 32], [620, 78], [780, 130], [900, 154]];
const F1_IN: P[] = [[-110, 446], [-20, 452], [80, 476], [180, 508], [270, 545], [340, 562], [402, gridY(402)], [600, gridY(600)], [800, gridY(800)], [1000, gridY(1000)]];
const F1_CHICANE: P[] = [[1000, 508], [1100, 490], [1200, 478], [1300, 470], [1400, 466]];
const paint = {
  type: 'paint',
  x0: at(-115, 0)[0], z0: at(0, -265)[1], x1: at(1700, 0)[0], z1: at(0, 720)[1],
  shapes: [
    // Paved forecourts, the car parks and the verges round the outside.
    { area: pxPath([[-115, -265], [1700, -265], [1700, 720], [-115, 720]]), colour: SAND },
    { area: pxPath([[400, -205], [1020, -5], [1640, 130], [1640, -120], [760, -230], [420, -240]]), colour: PAVING },
    { area: pxPath([[470, 575], [1000, 520], [1050, 610], [1500, 555], [1660, 440], [1670, 560], [1560, 630], [1060, 700], [480, 705]]), colour: PAVING },
    { area: pxPath([[-115, 480], [100, 505], [300, 570], [320, 640], [460, 640], [440, 690], [-60, 700], [-115, 640]]), colour: GRASS },
    // The green infield.
    { area: pxPath([[-115, -145], [30, -115], [130, -60], [480, 60], [760, 145], [1010, 238], [1020, 460], [1000, 480], [640, 520], [300, 560], [120, 480], [-115, 420]]), colour: GRASS },
    // Formula 1 run-off along the back straight and round the hairpin, out to the grandstand.
    { area: pxPath([[-115, -208], [0, -170], [130, -124], [330, -62], [560, 5], [940, 122], [1090, 148], [1310, 226], [1420, 264], [1500, 298], [1536, 334], [1543, 368], [1530, 416], [1490, 456], [1430, 480], [1200, 503], [1000, 520], [1000, 470], [1400, 440], [1430, 330], [900, 150], [500, 20], [130, -85], [-115, -165]]), colour: TARMAC_OLD },
    { area: pxPath([[1008, 236], [1400, 350], [1450, 370], [1470, 410], [1430, 470], [1060, 505], [1000, 500], [1025, 440], [1010, 340]]), colour: TARMAC_OLD },
    // The infield side of the hairpin: tarmac, the service road, then the blue.
    { area: pxPath([[1020, 235], [1410, 370], [1440, 400], [1420, 435], [1380, 440], [1290, 405], [1110, 335], [1060, 345], [1030, 380], [1012, 300]]), colour: TARMAC_OLD },
    { area: pxPath([[1015, 240], [1090, 262], [1240, 312], [1370, 362], [1402, 385], [1398, 415], [1375, 422], [1330, 400], [1230, 350], [1080, 292], [1045, 292], [1035, 352], [1010, 335], [980, 336], [1000, 320]]), colour: '#9aa0a8' },
    { area: pxPath([[1037, 355], [1047, 295], [1080, 292], [1150, 318], [1230, 350], [1330, 400], [1290, 398], [1150, 345], [1100, 325], [1062, 332]]), colour: TEAL },
    { area: pxPath([[1070, 470], [1074, 420], [1085, 388], [1110, 376], [1300, 446], [1180, 460]]), colour: TEAL, stripes: { width: 1.6, gap: 4.4, colour: TARMAC } },
    { line: pxPath([[1015, 236], [1100, 262], [1250, 316], [1400, 367]]), width: 2.2, colour: TEAL },
    // The Formula 1 roads the rallycross leaves alone.
    ...road([[122, 300], [125, 380], [127, 430], [105, 478]], 42),
    ...road([[520, 40], [508, 90], [490, 128], [440, 140], [400, 146], [372, 168], [356, 212], [350, 262]], 28),
    ...road([[395, 143], [480, 168], [560, 200], [640, 232]], 28, TARMAC, false),
    ...road([[775, 128], [764, 180], [742, 225]], 26),
    ...road([[495, 300], [522, 345], [512, 405]], 28),
    ...road([[590, 452], [640, 488], [720, 520]], 28),
    ...road(F1_BACK, 38),
    ...road(F1_IN, 47),
    ...road(F1_CHICANE, 40),
    // Service roads.
    { line: pxPath([[385, 200], [600, 272], [795, 340], [860, 350], [900, 366], [1015, 460]]), width: 3.2, colour: '#9aa0a8' },
    { line: pxPath([[800, 343], [860, 342], [985, 335], [1020, 305]]), width: 4.5, colour: '#9aa0a8' },
    { line: pxPath([[765, 230], [780, 272], [812, 336]]), width: 4.5, colour: '#9aa0a8' },
    { line: pxPath([[262, 42], [300, 70], [375, 118]]), width: 4.5, colour: '#9aa0a8' },
    { line: pxPath([[330, 575], [335, 620], [400, 625], [600, 600], [1000, 545]]), width: 8, colour: TARMAC },
    { line: pxPath([[-115, -65], [-20, -48], [15, 0], [30, 120], [45, 260], [20, 335], [-115, 350]]), width: 7, colour: '#8d8a84' },
    // The big striped run-off areas inside the start straight.
    { area: pxPath([[152, 350], [310, 339], [370, 341], [400, 352], [490, 386], [484, 398], [420, 400], [370, 425], [300, 465], [230, 490], [190, 493], [130, 480], [148, 450], [160, 410]]), colour: TEAL, stripes: { width: 1.7, gap: 4.6, colour: TARMAC } },
    { area: pxPath([[288, 520], [305, 505], [370, 460], [430, 441], [470, 437], [510, 450], [560, 480], [602, 516], [560, 521], [430, 533], [330, 527]]), colour: TEAL, stripes: { width: 1.7, gap: 4.6, colour: TARMAC } },
  ],
};

/** A landmark whose front runs between two drawing positions (its depth is to the right of that). */
const front = (a: P, b: P) => {
  const [ax, az] = at(...a);
  const [bx, bz] = at(...b);
  const l = Math.hypot(bx - ax, bz - az);
  return { x: ax, z: az, dirX: Math.round(((bx - ax) / l) * 1e4) / 1e4, dirZ: Math.round(((bz - az) / l) * 1e4) / 1e4, length: round(l) };
};
/** A landmark that follows a line of its own: the frame is only its first point. */
const along = (points: P[]) => ({ ...front(points[0], points[1]), points: pxPath(points) });
const everyPx = (a: P, b: P, n: number): P[] => Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)]);

const HAIRPIN_STAND: P[] = [[1040, 520], [1200, 505], [1330, 494], [1430, 482], [1492, 458], [1532, 418], [1545, 366], [1537, 330], [1500, 294], [1420, 259], [1310, 221], [1200, 185], [1088, 145]];
const wall = (path: string, from: number, to: number, side: 'left' | 'right', extra: object = {}) => ({ type: 'barrier', path, from, to, side, style: 'concrete', gap: 2.6, ...extra });
const tyres = (from: number, to: number, side: 'left' | 'right', path = 'main') => ({ type: 'barrier', path, from, to, side, style: 'tyres', gap: 2.6, colours: ['black', 'black', '#1fa3bb'], block: 5 });
const kerb = (from: number, to: number, side: 'left' | 'right', path = 'main') => ({ type: 'kerb', path, from, to, side, width: 1.8, colours: ['red', 'white'] });
const S = {
  t1: sMain(1012, 502), t2: sMain(1083, 348), hairpinIn: sMain(1385, 459), hairpinOut: sMain(1435, 345), t4: sMain(835, 130), t4b: sMain(750, 165), t5: sMain(714, 228), t5b: sMain(636, 172), t6: sMain(641, 118), t6b: sMain(600, 95),
  t7: sMain(220, 23), t8: sMain(40, 167), t8b: sMain(107, 273),
};

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'yas' },
  { type: 'paddock', x0: at(862, 0)[0], z0: at(0, 588)[1], x1: at(1012, 0)[0], z1: at(0, 700)[1] },
  paint,
  // --- The grandstands under their white tents, lit in colour from below.
  { type: 'landmark', style: 'yas-stand', ...along(HAIRPIN_STAND), depth: 31, tiers: 22, colours: ['#ff9a1f', '#ff5a1c', '#e8262a', '#ff5a1c', '#ff9a1f', '#8fd12a', '#17b84f', '#12a86a'] },
  { type: 'landmark', style: 'yas-stand', ...along([[515, 603], [810, 568]]), depth: 24, tiers: 16, colours: ['#1f6fff', '#7a3cff', '#1fb4d8'] },
  // --- The white bridge over the start straight, and the hotel behind the paddock.
  { type: 'landmark', style: 'yas-bridge', ...front([452, 604], [440, 506]), depth: 5 },
  { type: 'landmark', style: 'yas-hotel', ...front([-820, 120], [-880, 640]), depth: 60 },
  { type: 'landmark', style: 'tents', ...front([700, 660], [840, 645]), depth: 14 },
  { type: 'landmark', style: 'trucks', ...front([520, 700], [820, 668]), depth: 14 },
  { type: 'landmark', style: 'screen', ...front([880, 420], [845, 452]), depth: 2 },
  // --- Orange sponge blocks and teal posts on the apexes, as in the photos.
  { type: 'landmark', style: 'apex-blocks', ...front([0, 0], [1, 0]), points: [
    ...([[S.t1 + 4, -1], [S.t2 + 2, 1], [S.t4 + 10, -1], [S.t5 - 4, 1], [S.t6 + 2, -1], [S.t7 + 4, -1], [S.t8b - 14, -1], [S_SPLIT - 12, 1]] as P[]).map(([s, side]) => mainPath.pointAt(s, side * (MAIN_WIDTH / 2 + 1.1)).map(round) as P),
  ] },
  // --- Light: tall floodlight masts round the track, street lamps along the service roads.
  { type: 'floodlights', height: 34, masts: pxPath([[560, 610], [330, 600], [180, 540], [700, 585], [860, 578], [990, 578], [1130, 400], [1290, 345], [1010, 275], [930, 100], [780, 60], [640, 20], [470, -20], [310, -60], [150, -110], [20, -40], [-40, 130], [-30, 270], [60, 350], [230, 100], [330, 130], [400, 330], [560, 380], [690, 420], [860, 300], [600, 180], [830, 200]]) },
  { type: 'lamps', height: 9, points: pxPath([
    ...everyPx([420, -165], [1640, 175], 24), ...everyPx([-110, -225], [360, -90], 9), ...everyPx([-110, 505], [300, 590], 9), ...everyPx([480, 640], [1040, 590], 11), ...everyPx([1080, 640], [1640, 540], 11), ...everyPx([1660, 480], [1690, 190], 6),
    ...everyPx([-60, -60], [40, 330], 6), ...everyPx([420, 720], [1660, 640], 18), ...everyPx([-380, -300], [-420, 560], 14), ...everyPx([-400, -330], [1700, -180], 26),
  ]) },
  { type: 'palms', points: pxPath([
    ...everyPx([430, -140], [1060, 62], 26), ...everyPx([1110, 60], [1600, 165], 18), ...everyPx([-105, -240], [330, -115], 18), ...everyPx([-105, 530], [290, 610], 16), ...everyPx([500, 655], [850, 625], 12), ...everyPx([1660, 190], [1640, 560], 12), ...everyPx([-90, 40], [0, 300], 9), ...everyPx([-390, 40], [-400, 700], 24), ...everyPx([1080, 660], [1600, 565], 16),
  ]) },
  // --- Barriers: grey concrete blocks, black and teal tyres where cars run wide.
  wall('main', 0, S.t1 - 16, 'right', { banners: true }),
  tyres(S.t1 - 14, S.t1 + 26, 'right'),
  wall('main', S.t1 + 28, S.hairpinIn, 'right'),
  tyres(S.hairpinIn + 2, S.hairpinOut + 4, 'right'),
  wall('main', S.hairpinOut + 6, S.t4 - 2, 'right', { banners: true }),
  wall('main', S.t4, S.t5 - 26, 'right'),
  tyres(S.t5b - 6, S.t6 + 22, 'right'),
  wall('main', S.t6 + 24, S.t7 - 12, 'right', { banners: true }),
  tyres(S.t7 - 10, S.t7 + 24, 'right'),
  wall('main', S.t7 + 26, S.t8 - 6, 'right'),
  tyres(S.t8 - 4, S.t8b + 2, 'right'),
  wall('main', S.t8b + 4, S_SPLIT - 2, 'right'),
  wall('main', S_SPLIT, S_MERGE, 'right', { gap: 2 }),
  wall('main', S_MERGE, LAP_LENGTH_M, 'right', { banners: true }),
  wall('main', 0, S.t4b - 10, 'left'),
  tyres(S.t4b - 8, S.t5 + 12, 'left'),
  wall('main', S.t5 + 14, S_SPLIT - 30, 'left'),
  tyres(S_SPLIT - 28, S_SPLIT + 14, 'left'),
  wall('main', S_SPLIT + 16, LAP_LENGTH_M, 'left', { banners: true }),
  wall('joker', 0, L_JOKER, 'left', { gap: 2 }),
  wall('joker', 0, L_JOKER, 'right', { gap: 2.2 }),
  wall('start', 0, L_START, 'left'),
  wall('start', 0, L_START, 'right', { banners: true, fence: true }),
  // --- Kerbs, red and white like the Formula 1 ones.
  kerb(S.t1 - 12, S.t1 + 14, 'left'), kerb(S.t1 + 16, S.t2 - 14, 'right'), kerb(S.t2 - 18, S.t2 + 40, 'right'),
  kerb(S.hairpinIn, S.hairpinOut, 'left'), kerb(S.hairpinOut, S.hairpinOut + 60, 'right'),
  kerb(S.t4 - 14, S.t4b, 'left'), kerb(S.t5 - 16, S.t5b - 8, 'right'), kerb(S.t7 - 6, S.t7 + 24, 'left'), kerb(S.t8 - 10, S.t8b, 'left'),
  kerb(12, 45, 'left', 'joker'), kerb(75, 112, 'right', 'joker'), kerb(112, 150, 'left', 'joker'),
];

// The drawing gives 30% sand. Stretch the ends of each piece so the split is Luke's 63/37:
// the top one runs on round the top left corner, the next starts in the far left hairpin.
const mainRuns = surfaceRuns(mainPx);
{
  const sand = mainRuns.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
  const extra = LAP_LENGTH_M * DIRT_SHARE - sand;
  console.log(`sand as drawn ${sand.toFixed(0)} m (${((sand / LAP_LENGTH_M) * 100).toFixed(1)}%), stretched by ${extra.toFixed(1)} m`);
  /** Share of the extra metres given to [the start, the end] of each piece of sand. */
  const shares = [[0, 0], [0, 0.36], [0.36, 0], [0.12, 0.16]];
  mainRuns.forEach((r, i) => {
    if (r.type !== 'dirt') return;
    const [a, b] = shares.shift()!;
    r.from = mainRuns[i - 1].to = round(r.from - a * extra);
    r.to = mainRuns[i + 1].from = round(r.to + b * extra);
  });
}

const track: TrackDef = {
  id: 'track-10',
  name: 'Abu Dhabi',
  notes: 'The rallycross circuit at Yas Marina, Abu Dhabi, at night. Traced from tracks/source/track-10-layout.png by scripts/trace-track-10.ts.',
  metresPerDrawingPx: round(SCALE * 10000) / 10000,
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: JOKER_WIDTH, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: { main: mainRuns, joker: [{ from: 0, to: round(jokerPath.length), type: 'asphalt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps, ridges },
  startLine: { path: 'main', s: 0 },
  // Well back on the stub, as on the event map.
  grid: { path: 'start', frontRowGap: round(startLen - 40), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: Math.round(sMain(...JUMP_PX)), note: 'The jump, on the asphalt between the two stretches of sand' }],
  cameras: [],
  scenery,
};

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
console.log(`main ${mainPath.length.toFixed(0)} m, joker ${jokerPath.length.toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px, control points ${mainCtrl.length}`);
console.log('surfaces', mainRuns, 'bumps', bumps.length, 'max |amp|', Math.max(...bumps.map((b) => Math.abs(b.h))).toFixed(1));
// Tightest places and steepest slopes, for checking.
const heightAt = (x: number, z: number) => bumps.reduce((h, b) => h + b.h * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r)), 0);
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
