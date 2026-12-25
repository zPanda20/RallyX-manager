/**
 * npx tsx scripts/make-track-20.ts
 *
 * Builds tracks/track-20.json: Lohéac, the real rallycross circuit in Brittany.
 * Nobody publishes a plan of it, so the routes run down the middle of the gaps
 * between the walls, guard rails and grass islands that OpenStreetMap has for
 * the place (© OpenStreetMap contributors, ODbL), and the heights and the two
 * spectator banks come from the French national ground survey (IGN, Licence
 * Ouverte). tracks/source/track-20-trace-check.png lays the routes over those
 * walls, and the drawing Luke approved is tracks/source/track-20-layout.png.
 *
 * Positions below are pixels on the trace check (2.6 to a metre, north up);
 * `at` turns them into metres from the start line.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash2 } from '../src/sim/rng';
import { TrackPath } from '../src/track/trackPath';
import type { SurfaceRun, SurfaceType, TrackDef } from '../src/track/trackTypes';
import { control, dist, eased, GroundFit, nearest, round, smoothed, unit, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-20.json');
const START_LINE: P = [705, 1147];
const PX_PER_M = 2.6;
/** The published length of the lap (m). */
const LAP = 1088;
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 10;

const MAIN: P[] = [
  [705, 1147], [680, 1097], [657, 1045], [647, 995], [652, 950], [675, 913], [715, 893], [760, 877], [810, 857], [865, 830],
  [908, 790], [935, 740], [948, 690], [949, 630], [933, 540], [912, 480], [896, 430], [876, 350], [859, 275], [858, 228],
  [876, 196], [912, 185], [948, 210], [994, 245], [1043, 283], [1081, 320], [1103, 361], [1118, 408], [1140, 495], [1166, 585],
  [1195, 675], [1211, 730], [1213, 780], [1200, 840], [1168, 900], [1125, 950], [1080, 977], [1025, 977], [970, 967], [920, 970],
  [880, 990], [857, 1025], [855, 1065], [870, 1110], [888, 1155], [892, 1205], [872, 1245], [832, 1263], [790, 1258], [752, 1228],
];
/** The joker, down through the infield to where it swings in beside the lap ... */
const JOKER_IN_FIELD: P[] = [[950, 206], [985, 229], [1006, 258], [1003, 295], [992, 335], [997, 375], [1015, 420], [1027, 475], [1036, 525], [1062, 564], [1097, 581], [1130, 604], [1151, 647]];
/** ... runs `BESIDE` m from it (centre to centre) between these two points, with one wall between the two roads ... */
const JOKER_BESIDE: [P, P] = [[1202, 700], [1182, 880]];
const BESIDE = 13.4;
/** ... and comes back onto the lap before turn 6. */
const JOKER_MERGE: P[] = [[1092, 925], [1045, 955], [985, 968]];
/** The grid stands on the way in from the paddock, behind turn 7. */
const START: P[] = [[858, 1478], [775, 1300], [738, 1218], [712, 1161]];

/** Road heights (m) round the lap, one every 24 m or so from the start line. */
const MAIN_HEIGHTS = [43.2, 43, 42.9, 42.5, 42.2, 42.2, 42.1, 41.7, 41.3, 41, 40.5, 40, 39.6, 39.2, 39.3, 39.5, 39.7, 40, 40.1, 39.7, 39.2, 39, 39, 39, 39, 39, 39.3, 39.6, 40, 40.1, 40.3, 40.8, 41.1, 41.4, 41.9, 42.3, 42.6, 42.9, 43, 43.2, 43.2, 43.5, 43.9, 43.9, 43.5].map((h) => h - 37);
const JOKER_HEIGHTS = [39.4, 39, 39, 39, 39.4, 39.7, 40, 40.4, 41, 41.6, 42.3].map((h) => h - 37);
const START_HEIGHTS = [43.6, 43.8, 43.9, 43.8, 43.6, 43.4].map((h) => h - 37);

// --- Plan ---------------------------------------------------------------------------

const metres = ([x, z]: P): P => [(x - START_LINE[0]) / PX_PER_M, (z - START_LINE[1]) / PX_PER_M];
/** A smooth line through the points, with a point every metre. */
const through = (points: P[], closed: boolean, sigma: number): P[] => {
  const path = new TrackPath({ closed, width: 1, points });
  const n = Math.round(path.length);
  return eased(Array.from({ length: closed ? n : n + 1 }, (_, i) => path.pointAt((i * path.length) / n) as P), sigma, closed);
};
const traced = through(MAIN.map(metres), true, 5);
/** The trace is within a few metres of the published length; this makes it exact. */
const SCALE = LAP / new TrackPath({ closed: true, width: 1, points: control(traced, true) }).length;
const at = (x: number, z: number): P => metres([x, z]).map((v) => round(v * SCALE)) as P;

let mainLine = traced.map(([x, z]): P => [x * SCALE, z * SCALE]);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);

const beside = JOKER_BESIDE.map((p) => sMain(...p));
const jokerLine = through(
  [
    ...JOKER_IN_FIELD.map((p) => at(...p)),
    ...Array.from({ length: Math.floor((beside[1] - beside[0]) / 6) + 1 }, (_, k) => mainPath.pointAt(beside[0] + k * 6, BESIDE) as P),
    ...JOKER_MERGE.map((p) => at(...p)),
  ],
  false,
  2.5,
);
const startLine = through(START.map((p) => at(...p)), false, 4);
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const S = Math.floor(startPath.length);
const sJoker = (x: number, z: number) => Math.round(jokerPath.project(...at(x, z)).s);
/** Distance from the nearest road's edge (m), for a point in metres. */
const clear = (p: P) => Math.min(...[mainPath, jokerPath, startPath].map((r) => r.project(...p).dist - r.width / 2));

// --- Heights --------------------------------------------------------------------------

/** Heights spread evenly along a line, with a value for each of its points. */
const spread = (line: P[], heights: number[], closed: boolean, sigma: number) =>
  smoothed(
    line.map((_, i) => {
      const t = (i / (closed ? line.length : line.length - 1)) * (closed ? heights.length : heights.length - 1);
      const k = Math.floor(t);
      const [a, b] = [heights[k % heights.length], heights[closed ? (k + 1) % heights.length : Math.min(heights.length - 1, k + 1)]];
      return a + (b - a) * (t - k);
    }),
    sigma,
    closed,
  );
const mainHeight = spread(mainLine, MAIN_HEIGHTS, true, 9);
/** A side road is level with the lap where the two run together. */
const joining = (line: P[], own: number[]) =>
  smoothed(
    line.map((p, i) => {
      const n = nearest(mainLine, p);
      const w = Math.max(0, Math.min(1, (dist(mainLine[n], p) - 14.5) / 14));
      return mainHeight[n] * (1 - w) + own[i] * w;
    }),
    5,
    false,
  );
const jokerHeight = joining(jokerLine, spread(jokerLine, JOKER_HEIGHTS, false, 5));
const startHeight = joining(startLine, spread(startLine, START_HEIGHTS, false, 5));

const ground = new GroundFit(4);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap((p, i) => (i % 5 ? [] : [{ x: p[0], z: p[1], h: heights[i], w: 2 }])));
  const land: Sample[] = [];
  for (let x = -200; x <= 320; x += 18)
    for (let z = -470; z <= 220; z += 18) {
      if (clear([x, z]) < 6) continue;
      let [sum, weight] = [0, 0];
      for (const s of road) {
        const w = 1 / (dist([s.x, s.z], [x, z]) ** 2 + 1);
        sum += w * s.h;
        weight += w;
      }
      land.push({ x, z, h: sum / weight, w: 1 });
    }
  ground.add([...land, ...road], 46, 52, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };

const jumpS = sJoker(1019, 440);
const crest = jokerPath.sample(jumpS);
const ridge = { x: round(crest.x), z: round(crest.z), dirX: round(crest.tx, 4), dirZ: round(crest.tz, 4), h: 0.5, up: 9, down: 20, halfWidth: 5.5, edge: 2 };

// --- Surfaces -------------------------------------------------------------------------

// From satellite pictures: gravel from the way out of turn 1 up to turn 3, and from turn 4 down to turn 7.
const gravel: [number, number][] = [[sMain(715, 893), sMain(858, 228)], [sMain(1099, 350), sMain(886, 1149)]];
const surfaces: SurfaceRun[] = [];
{
  let from = 0;
  for (const [a, b] of gravel) {
    surfaces.push({ from, to: a, type: 'asphalt' }, { from: a, to: b, type: 'dirt' });
    from = b;
  }
  surfaces.push({ from, to: round(mainPath.length), type: 'asphalt' });
}
/** Where the joker is back on the gravel of the lap. */
const back = sJoker(1092, 925) + 4;
const jokerSurfaces: SurfaceRun[] = [{ from: 0, to: back, type: 'asphalt' }, { from: back, to: round(jokerPath.length), type: 'dirt' }];

// --- Scenery ----------------------------------------------------------------------------

type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map((p) => at(...p));
/** A landmark whose front runs from a to b (on the trace); its depth goes to the right of that direction. */
const front = (a: P, b: P) => {
  const [p, q] = [at(...a), at(...b)];
  return { x: p[0], z: p[1], dirX: round(unit(p, q)[0], 4), dirZ: round(unit(p, q)[1], 4), length: round(dist(p, q)) };
};
const landmark = (style: string, a: P, b: P, depth: number, more: object = {}) => ({ type: 'landmark', style, ...front(a, b), depth, ...more });
const scattered = (style: string, points: P[], length = 1, more: object = {}) => ({ type: 'landmark', style, x: points[0][0], z: points[0][1], dirX: 1, dirZ: 0, length, depth: 1, points, ...more });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });

/** The two real spectator banks: the line of each one's crest. */
const EAST_BANK: P[] = [[1047, 182], [1110, 253], [1179, 416], [1233, 572], [1275, 722], [1282, 823], [1255, 905], [1186, 995], [1110, 1080], [1043, 1147], [955, 1238]];
const WEST_BANK: P[] = [[814, 470], [832, 545], [846, 640], [844, 722], [800, 768], [740, 800], [678, 829], [614, 866], [576, 931], [554, 990]];

const T = { t1: sMain(652, 940), t2: sMain(935, 740), t3: sMain(870, 200), t4: sMain(1099, 350), t5: sMain(1213, 780), t6: sMain(856, 1040), t7: sMain(880, 1235) };
/** Where the lap opens onto the joker, and where the two part from their shared wall. */
const mouth = { out: sMain(948, 210) - 6, in: sMain(1045, 285) };
const wall = { from: beside[0] - 4, to: beside[1] - 2 };
const TYRES = { gap: 2.6, colours: ['#f4f4f0', '#1c1d20'], block: 4 };
const RAIL = { gap: 3 };

/** The hedged lanes of the bocage: rows of oaks round the circuit and along its fields. */
const hedges: P[][] = [
  spots([[270, 145], [520, 118], [760, 88], [1000, 66], [1195, 40]]),
  spots([[1190, 150], [1290, 560], [1395, 930]]),
  spots([[772, 120], [764, 400], [772, 560], [788, 660], [770, 742]]),
  spots([[230, 1560], [420, 1690], [640, 1760]]),
  spots([[1590, 90], [1600, 400], [1640, 680]]),
  spots([[1400, 990], [1560, 1230], [1700, 1500]]),
  spots([[-330, 700], [-120, 1010], [180, 1190], [330, 1390], [300, 1560]]),
  spots([[1050, 1700], [1330, 1500], [1520, 1260]]),
];
const oaks: P[] = [];
hedges.forEach((line, n) => {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    for (let d = 0; d < dist(a, b); d += 8.5) {
      const k = Math.round(d) + i * 500;
      const t = d / dist(a, b);
      const p: P = [round(a[0] + (b[0] - a[0]) * t + (hash2(k, n) - 0.5) * 4, 1), round(a[1] + (b[1] - a[1]) * t + (hash2(k, n + 40) - 0.5) * 4, 1)];
      if (hash2(k, n + 80) > 0.86 || clear(p) < 26) continue;
      oaks.push(p);
    }
  }
});

const VILLAGE: P = [1590, 1010];
/** The village along its street, east of the circuit. */
const houses = Array.from({ length: 16 }, (_, k) => {
  const row = k % 2;
  const u = Math.floor(k / 2) * 21;
  const base = at(...VILLAGE);
  const [dx, dz] = unit([0, 0], [0.62, -0.78]);
  const p: P = [base[0] + dx * u + (row ? 17 * -dz : 0), base[1] + dz * u + (row ? 17 * dx : 0)];
  const length = round(13 + hash2(k, 3) * 7, 1);
  // Two rows that face each other across the street.
  return { type: 'landmark', style: 'stone-house', x: round(row ? p[0] : p[0] + dx * length), z: round(row ? p[1] : p[1] + dz * length), dirX: round(row ? dx : -dx, 4), dirZ: round(row ? dz : -dz, 4), length, depth: 8 };
});

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'breton', dust: '#d9bf92' },
  { type: 'clouds', count: 22 },
  // --- The two spectator banks, where they really stand
  scattered('grass-bank', spots(EAST_BANK), 3.4),
  scattered('grass-bank', spots(WEST_BANK), 3),
  // --- The start: the big stand beside it, flags, the paddock behind
  { type: 'landmark', style: 'stand', ...front([604, 1046], [708, 1282]), depth: 20, tiers: 14 },
  landmark('breton-flags', [846, 640], [844, 722], 1),
  landmark('breton-flags', [935, 1290], [985, 1238], 1),
  landmark('breton-flags', [990, 85], [880, 92], 1),
  landmark('breton-flags', [1233, 572], [1275, 722], 1),
  { type: 'ground', points: spots([[790, 1475], [905, 1385], [905, 1330], [1290, 905], [1398, 985], [848, 1580]]), colour: '#8a8782' },
  { type: 'ground', points: spots([[735, 1395], [800, 1330], [925, 1500], [850, 1580]]), colour: '#8a8782' },
  landmark('trucks', [1010, 1335], [1320, 990], 14),
  landmark('trucks', [975, 1290], [1255, 978], 14),
  landmark('trucks', [905, 1440], [1000, 1345], 14),
  landmark('crepe-stalls', [1345, 875], [1300, 720], 4),
  landmark('crepe-stalls', [640, 762], [748, 712], 4),
  landmark('screen', [1012, 742], [1046, 760], 1.6),
  // --- Race control in the infield, on the paved yard
  { type: 'ground', points: spots([[1040, 700], [1122, 712], [1088, 854], [1010, 846], [990, 840]]), colour: '#8d8a84' },
  landmark('restaurant', [1088, 762], [1068, 836], 9),
  landmark('tents', [1040, 800], [1054, 745], 6),
  // --- The asphalt circuit next door
  { type: 'circuit', id: 'asphalt', points: spots([[-330, 830], [-190, 700], [-20, 592], [165, 478], [300, 385], [430, 290], [540, 215], [612, 178], [676, 178], [710, 226], [704, 300], [692, 370], [690, 430], [655, 492], [580, 524], [400, 578], [215, 640], [160, 662], [158, 702], [215, 712], [262, 716], [276, 748], [258, 790], [180, 806], [90, 838], [36, 905], [-60, 960], [-200, 1000], [-330, 1040]]), width: 10, runoff: 0, kerbs: true },
  // --- The manor with the motor museum, the village and its church
  { type: 'landmark', style: 'manoir', ...front([1545, 880], [1470, 1010]), depth: 13 },
  ...houses,
  { type: 'landmark', style: 'breton-church', ...front([1770, 850], [1812, 797]), depth: 11 },
  { type: 'landmark', style: 'stone-house', ...front([250, 1330], [300, 1330]), depth: 9 },
  { type: 'landmark', style: 'stone-house', ...front([355, 1385], [330, 1420]), depth: 8 },
  { type: 'landmark', style: 'stone-house', ...front([1180, -40], [1130, -36]), depth: 9 },
  scattered('oaks', oaks, 9),
  scattered('cows', spots([[180, 360], [215, 330], [240, 372], [160, 420], [1420, 300], [1450, 340], [1480, 290], [1400, 380], [350, 1100], [390, 1130]] as P[])),
  // --- Barriers. Guard rails round the outside, concrete round the infield, as in real life.
  barrier('start', 0, S - 44, 'left', 'concrete', { banners: true }),
  barrier('start', 0, 52, 'right', 'concrete', { banners: true }),
  barrier('main', L - 24, L, 'left', 'concrete', { gap: 4, banners: true }),
  barrier('main', 0, T.t1 - 16, 'left', 'concrete', { gap: 4, banners: true, fence: true }),
  barrier('main', T.t1 - 16, T.t1 + 46, 'left', 'tyres', TYRES),
  barrier('main', T.t1 + 46, T.t2 + 10, 'left', 'armco', RAIL),
  barrier('main', T.t2 + 10, T.t3 - 30, 'left', 'armco', RAIL),
  barrier('main', T.t3 - 30, T.t3 + 28, 'left', 'tyres', TYRES),
  barrier('main', T.t3 + 28, T.t4 - 14, 'left', 'armco', { gap: 2 }),
  barrier('main', T.t4 - 14, T.t4 + 30, 'left', 'tyres', { ...TYRES, gap: 2 }),
  barrier('main', T.t4 + 30, T.t5 + 90, 'left', 'armco', { gap: 2 }),
  barrier('main', T.t5 + 90, T.t6 + 40, 'left', 'armco', RAIL),
  barrier('main', T.t7 - 48, T.t7 + 26, 'left', 'tyres', TYRES),
  barrier('main', 0, T.t1 - 22, 'right', 'concrete', { banners: true }),
  barrier('main', T.t2 - 30, T.t3 - 34, 'right', 'concrete', { gap: 3, banners: true }),
  barrier('main', mouth.in, wall.from - 24, 'right', 'concrete', { gap: 2 }),
  // One wall between the lap and the joker.
  barrier('main', wall.from, wall.to, 'right', 'shared', { gap: round((BESIDE - MAIN_WIDTH / 2 - JOKER_WIDTH / 2) / 2), colours: ['#f4f4f0', '#1c1d20'] }),
  barrier('main', wall.from - 24, wall.from, 'right', 'none'),
  barrier('main', wall.to, wall.to + 60, 'right', 'none'),
  barrier('joker', 34, sJoker(1036, 525) - 8, 'left', 'blocks', { gap: 1.8 }),
  barrier('joker', 34, sJoker(1027, 475), 'right', 'blocks', { gap: 1.8 }),
  barrier('joker', sJoker(1027, 475), sJoker(1062, 564) + 14, 'right', 'tyres', { ...TYRES, gap: 1.8 }),
  barrier('joker', sJoker(1036, 525) - 8, J, 'left', 'none'),
  barrier('joker', sJoker(1130, 604) + 6, back - 4, 'right', 'concrete', { gap: 1.8, banners: true }),
  barrier('main', T.t6 - 34, T.t6 + 46, 'right', 'concrete', { gap: 2.6 }),
  // --- Kerbs: "big kerbs", Loeb said
  ...([[T.t1 - 28, T.t1 + 34, 'right'], [T.t3 - 26, T.t3 + 26, 'right'], [T.t4 - 22, T.t4 + 14, 'right'], [T.t7 - 30, T.t7 + 34, 'right']] as [number, number, Side][]).map(([from, to, side]) => ({ type: 'kerb', path: 'main', from, to, side, width: 1.6, colours: ['red', 'white'] })),
  { type: 'kerb', path: 'joker', from: sJoker(1036, 525) - 6, to: sJoker(1062, 564) + 14, side: 'left', width: 1.2, colours: ['red', 'white'] },
  { type: 'kerb', path: 'joker', from: sJoker(1097, 581), to: sJoker(1151, 647) + 6, side: 'right', width: 1.2, colours: ['red', 'white'] },
  // --- Spectators along the fences where there is no bank
  { type: 'crowd', path: 'main', from: T.t3 - 60, to: T.t3 + 60, side: 'left', depth: 9 },
  { type: 'crowd', path: 'main', from: T.t7 - 40, to: T.t7 + 6, side: 'left', depth: 6 },
];

const all = (path: TrackPath, type: SurfaceType): SurfaceRun[] => [{ from: 0, to: round(path.length), type }];
const track: TrackDef = {
  id: 'track-20',
  name: 'Lohéac',
  notes: 'The real rallycross circuit at Lohéac in Brittany, France. Traced from the walls and grass islands in OpenStreetMap (© OpenStreetMap contributors, ODbL). Built by scripts/make-track-20.ts.',
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: jokerSurfaces, start: all(startPath, 'asphalt') },
  elevation: { plane: { h0: ground.level, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: [ridge], banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 66, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [{ path: 'joker', s: jumpS, note: 'Small jump on the joker' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const dirt = gravel.reduce((v, [a, b]) => v + b - a, 0) / mainPath.length;
console.log(`main ${mainPath.length.toFixed(1)} m (scale ${SCALE.toFixed(4)}), ${(dirt * 100).toFixed(0)}% gravel, joker ${J} m, start ${S} m, ${ground.bumps.length} bumps, ${oaks.length} oaks`);
console.log('turns', T, 'mouth', mouth, 'wall', wall, 'jump', jumpS);
for (const l of scenery as unknown as { type: string; style: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark') continue;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * l.depth * v, l.z + l.dirZ * l.length * u + l.dirX * l.depth * v]));
  const near = Math.min(...pts.map(clear));
  if (near < 9) console.log(`  ${l.style}: ${near.toFixed(1)} m from the road`);
}
