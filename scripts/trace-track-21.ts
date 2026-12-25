/**
 * npx tsx scripts/trace-track-21.ts
 *
 * Builds tracks/track-21.json: the Ancol rallycross circuit in Jakarta. Traced
 * from the event map Luke sent (tracks/source/track-21-layout.png, enlarged four
 * times). White = tarmac, cyan = clay, yellow = the joker. The waypoints below
 * were placed by hand along each route and are snapped sideways onto the middle
 * of the drawn band. Also writes tracks/source/track-21-trace-check.png.
 *
 * What the map doesn't say comes from satellite pictures of December 2026
 * (Copernicus Sentinel-2): the clay is orange-red, the joker is new tarmac, the
 * land is flat, and the bay, the neighbourhood, the warehouses and the stadium
 * stand where they do here. The map is drawn north up. The heights of the jump
 * and the banking are our own.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, polylineLength } from './lib/drawingTrace';
import { round } from './lib/trackDesign';
import { BAY_LEVEL } from '../src/track/jakarta';
import { TrackPath } from '../src/track/trackPath';
import type { SurfaceRun, SurfaceType, TrackDef } from '../src/track/trackTypes';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-21-layout.png');
const OUT = resolve(ROOT, 'tracks/track-21.json');
const CHECK = resolve(ROOT, 'tracks/source/track-21-trace-check.png');

/** The map's own figure. It also says 1575 m for a joker lap, but the joker it draws is only about 13 m longer than the lap. */
const LAP_LENGTH_M = 1371;
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions, and places under a label). */
type W = [number, number] | [number, number, 1];

/** y of the start straight's centreline at a map x. */
const gridY = (x: number) => 1192 - ((x - 75) * 64) / 1205;
const onGrid = (x: number): W => [x, gridY(x), 1];
/** The finish line (px). */
const START_LINE_PX: P = [548, gridY(548)];

// Main lap, in driving order from the finish line.
const MAIN: W[] = [onGrid(548), onGrid(700), onGrid(900), onGrid(1100), onGrid(1230), [1300, 1122],
  // Corner 1.
  [1355, 1090], [1383, 1030], [1370, 960], [1330, 905], [1270, 835], [1215, 760], [1175, 680],
  // Up on to the clay and round the banked corner 2.
  [1158, 600], [1160, 520], [1178, 430, 1], [1210, 360], [1265, 308], [1340, 289, 1], [1410, 315], [1465, 375], [1492, 450], [1500, 550], [1503, 650],
  // Corner 3 and the hairpin.
  [1508, 760], [1530, 850], [1580, 935], [1620, 1000], [1680, 1025], [1740, 1000], [1768, 940], [1750, 880], [1700, 835], [1665, 770],
  // The back straight, with the little kink before the jump.
  [1650, 680], [1637, 590], [1630, 520, 1], [1628, 470, 1], [1612, 410, 1], [1600, 330],
  // The long corner 6, then 7 where the joker leaves.
  [1580, 240], [1530, 155], [1450, 93], [1350, 67], [1250, 88], [1170, 145], [1100, 205], [1040, 233, 1], [980, 238], [900, 230],
  // Tarmac again: 8 to 11.
  [800, 217], [700, 228], [620, 275], [565, 345], [548, 420], [575, 490], [640, 545], [740, 614], [830, 677], [880, 720], [893, 775], [870, 835], [815, 850, 1], [740, 838], [660, 822], [600, 822], [545, 845], [480, 900], [390, 960], [310, 1015], [270, 1068], [288, 1118], [345, 1147, 1], [430, 1163, 1]];
// Joker: through the infield, inside corners 8 and 9.
const JOKER: W[] = [[1055, 230, 1], [1010, 246, 1], [965, 275], [900, 330], [840, 390], [785, 427], [745, 395], [718, 340], [688, 320], [655, 340, 1], [645, 385], [670, 450], [735, 505], [820, 560], [900, 615], [950, 680], [968, 760], [945, 830], [890, 864], [840, 858, 1], [790, 847, 1]];

const img = await loadImage(DRAWING);
const canvas = createCanvas(img.width, img.height);
const ctx = canvas.getContext('2d');
ctx.drawImage(img, 0, 0);
const rgba = ctx.getImageData(0, 0, img.width, img.height).data;
type Ink = 'white' | 'cyan' | 'yellow' | null;
const inkAt = (x: number, y: number): Ink => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
  return r > 190 && g > 190 && b > 190 ? 'white' : r < 120 && g > 190 && b > 170 ? 'cyan' : r > 170 && g > 150 && b < 110 ? 'yellow' : null;
};

/** Move each free waypoint sideways to the middle of its band. */
function snapped(points: W[], inks: Ink[], closed: boolean): P[] {
  const n = points.length;
  return points.map((p, i) => {
    if (p[2]) return [p[0], p[1]];
    const a = points[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
    const b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const at = (d: number): P => [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
    const on = (d: number) => inks.includes(inkAt(...at(d)));
    // The nearest ink to either side, then the band's two edges from there.
    let start = 0;
    while (start < 30 && !on(start) && !on(-start)) start++;
    if (!on(start)) start = -start;
    let [hi, lo] = [start, start];
    while (hi < start + 45 && on(hi)) hi++;
    while (lo > start - 45 && on(lo)) lo--;
    if (hi - lo < 25 || hi - lo > 60) throw new Error(`no clear band at ${p}`);
    return at((hi + lo) / 2);
  });
}

const mainPx = catmullRom(snapped(MAIN, ['white', 'cyan'], true), true, 2);
// The joker's ends sit exactly on the lap.
const onMain = (p: P): P => mainPx.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best));
const jokerPts = snapped(JOKER, ['yellow'], false);
jokerPts[0] = onMain(jokerPts[0]);
jokerPts[jokerPts.length - 1] = onMain(jokerPts[jokerPts.length - 1]);
const jokerPx = catmullRom(jokerPts, false, 2);
// Start spur: ends a few metres before the finish line (ending on it confuses the lap count).
const startPx: P[] = Array.from({ length: 60 }, (_, i) => 78 + (i * 452) / 59).map((x) => [x, gridY(x)]);

const SCALE = LAP_LENGTH_M / polylineLength(mainPx, true); // metres per px
/** A map position in track metres. */
const at = (x: number, y: number): P => [round((x - START_LINE_PX[0]) * SCALE), round((y - START_LINE_PX[1]) * SCALE)];

/** Thin a route to control points about `everyM` apart (see trace-track-02.ts). */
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
  if (acc < everyM / 2 && out.length > 1) out.pop();
  if (!closed) out.push(px[px.length - 1]);
  return out.map((p) => at(...p));
}

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: controlPoints(mainPx, 5, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: controlPoints(jokerPx, 4, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: controlPoints(startPx, 6, false) });
const [L, J, G] = [mainPath.length, jokerPath.length, startPath.length];
const sMain = (x: number, y: number) => round(mainPath.project(...at(x, y)).s);
const sJoker = (x: number, y: number) => round(jokerPath.project(...at(x, y)).s);

// --- Surfaces: where the map changes from white to cyan ---------------------------------
const clay = [sMain(1185, 712), sMain(1503, 657), sMain(1588, 948), sMain(848, 222)];
const run = (from: number, to: number, type: SurfaceType): SurfaceRun => ({ from, to: round(to), type });
const surfaces = [run(0, clay[0], 'asphalt'), run(clay[0], clay[1], 'dirt'), run(clay[1], clay[2], 'asphalt'), run(clay[2], clay[3], 'dirt'), run(clay[3], L, 'asphalt')];

// --- Elevation: flat, but for the jump and the banked corner 2 -----------------------------
const jumpS = Math.round(sMain(1629, 490));
const lip = mainPath.sample(jumpS);
/** The circle through three points of the banked corner. */
function circle(a: P, b: P, c: P) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const sq = (p: P) => p[0] ** 2 + p[1] ** 2;
  const x = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d;
  const z = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d;
  return { x: round(x), z: round(z), r: round(Math.hypot(a[0] - x, a[1] - z)) };
}
const bend = circle(at(1210, 360), at(1340, 289), at(1465, 375));

// --- Scenery ----------------------------------------------------------------------------------
type Side = 'left' | 'right';
const px = (...points: P[]): P[] => points.map((p) => at(...p));
/** A landmark whose front runs from a to b (metres); its depth is to the right of that. */
const front = (a: P, b: P) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { x: a[0], z: a[1], dirX: round((b[0] - a[0]) / l, 4), dirZ: round((b[1] - a[1]) / l, 4), length: round(l) };
};
/** A landmark made of separate things at `points` (metres). */
const scattered = (style: string, points: P[], dir: P = [1, 0]) => ({ type: 'landmark', style, x: points[0][0], z: points[0][1], dirX: dir[0], dirZ: dir[1], length: 1, depth: 1, points });
const wall = (path: string, from: number, to: number, side: Side, more: object = {}) => ({ type: 'barrier', path, from, to, side, style: 'concrete', gap: 3, ...more });
/** Red and white, like the flag. */
const tyres = (path: string, from: number, to: number, side: Side) => ({ type: 'barrier', path, from, to, side, style: 'tyres', gap: 3, colours: ['#d0202b', '#f3f2ee'], block: 4 });
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
const T = { t1: sMain(1383, 1030), t2: sMain(1340, 289), t3: sMain(1508, 760), t4: sMain(1680, 1025), t5: sMain(1665, 770), t6: sMain(1350, 67), t7: sMain(980, 238), t8: sMain(548, 420), t9: sMain(893, 775), t10: sMain(600, 822), t11: sMain(270, 1068) };

/** The shore of the bay, west to east and then north past the sandy cove (the land is on its right). */
const SHORE: P[] = [[-3200, 420], [-1700, 250], [-1100, 123], [-857, 47], [-668, 0], [-560, -80], [-479, -150], [-410, -172], [-344, -185], [-270, -215], [-209, -250], [-160, -292], [-114, -344], [-78, -392], [-60, -439], [-74, -500], [-40, -600], [20, -760], [60, -960], [160, -1300], [400, -3200]];
const COVE = SHORE.slice(7, 14);

const TARMAC = '#5d5b5a';
const SAND = '#e2d1a6';
const PALE = '#cfc4ae';
const GRASS = '#7fa552';
const CLAY = '#c46d3f';
const CLAY_LIGHT = '#d08b57';
/** A line beside the lap, `out` m to the outside, swinging out from it and back in over `ease` m at its ends. */
const outside = (from: number, to: number, out: number, ease: number): P[] =>
  Array.from({ length: Math.ceil((to - from) / 6) + 1 }, (_, i, all = Math.ceil((to - from) / 6)) => {
    const s = from + ((to - from) * i) / all;
    const k = Math.min(1, (s - from) / ease, (to - s) / ease);
    return mainPath.pointAt(s, 3 + (out - 3) * k * k * (3 - 2 * k)).map((v) => round(v)) as P;
  });
/** A stretch of the old Formula E circuit: its tarmac lies round the outside of the lap. */
const oldCircuit = (points: P[], width: number) => [
  { line: points, width: width + 1.6, colour: '#e4e2dc' },
  { line: points, width, colour: TARMAC },
];
/** The clay side of the circuit: everything there is clay, spilling over what was there before. */
const CLAY_SIDE = px([1130, 760], [1080, 560], [1090, 330], [930, 290], [830, 250], [840, 160], [1010, 150], [1160, 30], [1330, -45], [1530, 10], [1680, 160], [1740, 420], [1790, 740], [1890, 900], [1840, 1080], [1690, 1140], [1540, 1060], [1400, 820], [1290, 820]);
const paint = {
  type: 'paint',
  x0: -150, z0: -290, x1: 325, z1: 118,
  shapes: [
    { area: [[-150, -290], [325, -290], [325, 118], [-150, 118]], colour: GRASS },
    { area: CLAY_SIDE, colour: CLAY },
    // Paler, drier clay inside the banked corner.
    { area: px([1230, 560], [1250, 420], [1340, 350], [1420, 430], [1440, 640], [1450, 800], [1340, 800], [1240, 690]), colour: CLAY_LIGHT },
    // The pale sand of the infield, with a lawn against the joker.
    { area: px([350, 1090], [560, 915], [870, 930], [1010, 850], [1030, 700], [1150, 740], [1330, 960], [1330, 1070], [1250, 1100], [600, 1130]), colour: SAND },
    { area: px([640, 590], [820, 715], [840, 790], [780, 800], [640, 780], [520, 800], [420, 890], [330, 940], [440, 760], [560, 640]), colour: SAND },
    { area: px([830, 470], [930, 380], [1050, 300], [1090, 420], [1090, 640], [1030, 660], [930, 560]), colour: SAND },
    // South of the straight: hard standing for the stand and the paddock.
    { area: [[-74, 9], [200, 9], [192, 70], [160, 108], [-70, 112]], colour: PALE },
    { area: [[-150, 9], [175, -6], [215, 10], [215, 30], [-150, 34]], colour: TARMAC },
    // The Formula E circuit round the outside, and its long straight running on behind the grid.
    ...oldCircuit(outside(T.t6 - 105, T.t9 - 28, 18, 45), 12),
    { area: [[-150, -9], [-90, -9], [-90, 14], [-150, 17]], colour: TARMAC },
  ],
};

/** Houses in rows with lanes between them, a few plots empty. Seeded by position. */
const chance = (i: number, k: number) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;
const houses: P[] = [];
for (let row = 0, i = 0; row < 17; row++)
  for (let col = 0; col < 31; col++, i++) {
    const lane = Math.floor(col / 2) * 5 + Math.floor(row / 2) * 1.5;
    const [x, z] = [-555 + col * 13.5 + lane + chance(i, 1) * 2, 58 + row * 15 + Math.floor(row / 2) * 6 + chance(i, 2) * 2 + (col > 24 ? 0 : 6)];
    if (chance(i, 3) < 0.1 || x > -72) continue;
    houses.push([round(x), round(z)]);
  }

for (let i = 0; i < 230; i++) {
  // South-east of the circuit, looser and greener.
  const [x, z] = [215 + (i % 23) * 15 + chance(i, 5) * 4, 135 + Math.floor(i / 23) * 19 + chance(i, 6) * 5];
  if (chance(i, 7) > 0.3) houses.push([round(x), round(z)]);
}
/** The wood between the circuit and the harbour. */
const wood: P[] = Array.from({ length: 130 }, (_, i): P => [round(-70 + chance(i, 8) * 400), round(-300 - chance(i, 9) * 95)]);

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'jakarta', dust: '#cc7443' },
  { type: 'clouds', count: 16 },
  { type: 'coast', shore: SHORE, seaward: [-0.7071, -0.7071], level: BAY_LEVEL, surf: COVE, boats: [[-300, -262, 0.5], [-262, -285, 2.4], [-420, -230, 1.1], [-215, -330, 0.2]].map(([x, z, yaw]) => ({ x, z, yaw })) },
  { type: 'ground', points: [...COVE, [-95, -330], [-140, -262], [-215, -205], [-330, -140], [-470, -118]], colour: '#e8d8ae' },
  // Parks: the wood north of the track, the old lawn to the west, green edges to the south and east.
  { type: 'ground', planted: true, colour: '#6f9a48', points: [[-120, -300], [-60, -395], [-40, -440], [130, -430], [330, -400], [420, -300], [340, -296], [-60, -296]] },
  { type: 'ground', planted: true, colour: '#6f9a48', points: [[-470, -110], [-330, -132], [-262, -175], [-230, -140], [-300, 20], [-470, 28]] },
  { type: 'ground', planted: true, colour: '#6b9546', points: [[-60, 240], [205, 200], [205, 330], [560, 330], [560, 380], [-60, 380]] },
  { type: 'ground', planted: true, colour: '#6f9a48', points: [[328, -290], [455, -290], [455, 125], [328, 125]] },
  { type: 'ground', planted: true, colour: '#6f9a48', points: [[-148, -286], [-100, -286], [-40, -200], [-70, -120], [-148, -160]] },
  // The ground under the paint, where the banking is steep enough to show it.
  { type: 'ground', points: CLAY_SIDE, colour: CLAY },
  paint,
  // --- Beside the track: the two stands, race control's screen, the paddock behind the start straight.
  { type: 'landmark', style: 'stand', ...front([20, 16.5], [124, 11]), tiers: 13, depth: 15 },
  { type: 'landmark', style: 'stand', ...front([261, -92], [251, -182]), tiers: 13, depth: 15 },
  { type: 'landmark', style: 'white-sheds', ...front([283, -88], [274, -224]), depth: 32 },
  { type: 'paddock', x0: -62, z0: 42, x1: 66, z1: 104 },
  { type: 'landmark', style: 'tents', ...front([84, 48], [150, 45]), depth: 20 },
  { type: 'landmark', style: 'screen', ...front([112, -34], [90, -33]), depth: 3 },
  { type: 'landmark', style: 'warung', ...front([-58, 37], [10, 34]), depth: 5 },
  { type: 'landmark', style: 'bajaj', ...front([146, 26], [186, 24]), depth: 4 },
  { type: 'landmark', style: 'indonesia-flags', ...front([2, -14], [112, -20]), depth: 1 },
  { type: 'landmark', style: 'indonesia-flags', ...front([287, -70], [284, -12]), depth: 1 },
  // Ondel-ondel: a pair by the finish line, and a pair at the jump.
  scattered('ondel-ondel', [[-16, 15.4], [-11, 15.2]], [0, -1]),
  scattered('ondel-ondel', [[217, -150], [217.6, -145]], [1, 0]),
  { type: 'palms', points: [...outside(T.t7 + 40, T.t8 + 20, 31, 1).filter((_, i) => i % 2 === 0), ...px([600, 960], [700, 985], [800, 1005], [900, 1000], [1000, 975], [1090, 930], [1010, 1050], [860, 1070], [900, 330], [1010, 400], [1040, 520]), ...Array.from({ length: 16 }, (_, i): P => [-90 - i * 26, round(28 + 6 * Math.sin(i))]), ...Array.from({ length: 12 }, (_, i): P => [round(-150 - i * 24), round(-232 + i * 8.5)])] },
  // --- The city: the hall to the west, houses and sheds to the south, then the toll road, the stadium and the towers.
  { type: 'landmark', style: 'round-hall', ...front([-204, -128], [-118, -128]), depth: 86 },
  scattered('kampung', houses),
  { ...scattered('jungle', wood), length: 11 },
  { type: 'landmark', style: 'white-sheds', ...front([500, 60], [470, -260]), depth: 90 },
  { type: 'landmark', style: 'white-sheds', ...front([180, -560], [520, -500]), depth: 70 },
  { type: 'landmark', style: 'white-sheds', ...front([-24, 172], [160, 122]), depth: 100 },
  scattered('toll-road', [[-1100, 800], [-760, 760], [-552, 695], [-330, 612], [-90, 520], [150, 432], [420, 350], [698, 290], [1100, 250]]),
  { type: 'landmark', style: 'jakarta-stadium', ...front([-62, 615], [228, 615]), depth: 252 },
  { type: 'landmark', style: 'ferris-wheel', ...front([-640, 60], [-588, 20]), depth: 10 },
  { type: 'landmark', style: 'monas', ...front([-640, 1500], [-639, 1500]), length: 170, depth: 1 },
  scattered('pinisi', [[-330, -330], [-215, -420], [-470, -300], [-620, -210], [-300, -560]]),
  {
    type: 'skyline',
    towers: Array.from({ length: 58 }, (_, i) => {
      const r = (k: number) => chance(i, k + 20);
      const west = i > 45; // a cluster across the bay
      const [x, z] = west ? [-1750 - r(1) * 420, -260 - r(2) * 700] : [-1500 + i * 58 + r(1) * 40, 1650 + r(2) * 420];
      const tall = west ? 60 : 105 * Math.exp(-(((x + 250) / 620) ** 2));
      return { x: round(x), z: round(z), w: round(24 + r(3) * 18, 1), d: round(22 + r(4) * 16, 1), h: round(45 + r(5) * 55 + tall * (0.5 + r(6)), 1), yaw: round(r(7) * 0.7, 2), style: ['box', 'setback', 'crown', 'box', 'round', 'setback'][i % 6], colour: ['#c3cdd3', '#d6d4cc', '#a8bac5', '#e0dacb', '#b7c4c9'][Math.floor(r(8) * 5)] };
    }),
  },
  // --- Barriers: concrete with sponsors on the tarmac, tyres round the outside of the corners.
  wall('main', 0, T.t1 - 34, 'right', { banners: true, fence: true }),
  tyres('main', T.t1 - 34, T.t1 + 30, 'right'),
  wall('main', T.t1 + 30, T.t4 - 40, 'right', { banners: true }),
  tyres('main', T.t4 - 40, T.t4 + 34, 'right'),
  wall('main', T.t4 + 34, T.t6 - 60, 'right', { banners: true, fence: true }),
  tyres('main', T.t6 - 60, T.t6 + 50, 'right'),
  wall('main', T.t6 + 50, T.t8 - 70, 'right', { banners: true }),
  tyres('main', T.t8 - 70, T.t8 + 34, 'right'),
  wall('main', T.t8 + 34, T.t10 - 24, 'right', { banners: true }),
  tyres('main', T.t10 - 24, T.t10 + 26, 'right'),
  wall('main', T.t10 + 26, T.t11 - 30, 'right', { banners: true }),
  tyres('main', T.t11 - 30, T.t11 + 24, 'right'),
  wall('main', 0, T.t2 - 56, 'left', { banners: true }),
  tyres('main', T.t2 - 56, T.t2 + 56, 'left'),
  // One wall between the joker and corners 8 to 9, where they run side by side.
  { ...wall('main', T.t8 + 26, T.t9 - 2, 'left', { gap: 1.9 }), style: 'shared', colours: ['#d0202b', '#f3f2ee'] },
  { ...wall('joker', sJoker(645, 385) + 4, sJoker(945, 830), 'right'), style: 'none' },
  tyres('joker', sJoker(900, 615), sJoker(890, 864) + 4, 'left'),
  tyres('joker', sJoker(840, 390), sJoker(745, 395), 'left'),
  wall('start', 0, G, 'left', { banners: true }),
  wall('start', 0, G, 'right', { banners: true, fence: true }),
  // --- Spectators standing at the corners.
  crowd('main', T.t1 - 20, T.t1 + 20, 'right', 8),
  crowd('main', T.t4 - 24, T.t4 + 20, 'right', 9),
  crowd('main', T.t6 - 40, T.t6 + 34, 'right', 7),
  crowd('main', T.t10 - 14, T.t10 + 20, 'right', 8),
];

const track: TrackDef = {
  id: 'track-21',
  name: 'Jakarta',
  notes: 'The Ancol rallycross circuit in Jakarta, Indonesia. Traced from tracks/source/track-21-layout.png by scripts/trace-track-21.ts.',
  metresPerDrawingPx: round(SCALE, 4),
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: controlPoints(mainPx, 5, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: controlPoints(jokerPx, 4, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: controlPoints(startPx, 6, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [run(0, 14, 'dirt'), run(14, J, 'asphalt')], start: [run(0, G, 'asphalt')] },
  elevation: {
    plane: { h0: 0, dhdx: 0, dhdz: 0 },
    bumps: [],
    ridges: [{ x: round(lip.x), z: round(lip.z), dirX: round(lip.tx, 4), dirZ: round(lip.tz, 4), h: 1.3, up: 11, down: 28, halfWidth: MAIN_WIDTH / 2 + 1.5, edge: 6 }],
    banks: [{ ...bend, slope: 0.2, halfWidth: MAIN_WIDTH / 2 + 1, edge: 6, a0: round(Math.PI * 1.07, 3), a1: round(Math.PI * 1.93, 3), fade: 0.35 }],
  },
  startLine: { path: 'main', s: 0 },
  // The back row stands near the end of the stub, as on the map.
  grid: { path: 'start', frontRowGap: 49.5, rowSpacing: 7.2, perRow: 3, lateralSpacing: 4.1, stagger: 1.4, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: jumpS, note: 'The jump on the back straight' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const dirt = surfaces.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
console.log(`main ${L.toFixed(0)} m, ${((dirt / L) * 100).toFixed(0)}% clay (${((dirt / (L + G)) * 100).toFixed(0)}% with the grid road), joker ${J.toFixed(0)} m, start ${G.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('corners', T, 'jump', jumpS, 'houses', houses.length);

// Check image: the traced routes over the map.
const draw = (line: P[], closed: boolean, colour: string) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (closed) ctx.closePath();
  ctx.stroke();
};
draw(mainPx, true, '#ff2bd6');
draw(jokerPx, false, '#2030ff');
draw(startPx, false, '#20a040');
writeFileSync(CHECK, canvas.toBuffer('image/png'));
