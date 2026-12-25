/**
 * npx tsx scripts/make-track-19.ts
 *
 * Builds tracks/track-19.json: the World RX circuit at Silverstone, laid out
 * inside the Stowe circuit between the Wing and the Hangar Straight. The
 * waypoints were traced from the centrelines on the event's plan, which Luke
 * sent, and the scale is set by the official lap length. The drawing Luke
 * approved is tracks/source/track-19-layout.png.
 *
 * Positions below are pixels of that plan (the part round the track, enlarged
 * five times), x right and y down; `at` turns them into metres from the line.
 * `site` does the same for the wider plan (enlarged three times), which the
 * surroundings were read from.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { catmullRom, polylineLength } from './lib/drawingTrace';
import { control, dist, eased, nearest, resampled, round, unit, type P } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-19.json');
/** The official lap (World RX, 2018). */
const LAP_LENGTH_M = 972;
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

// The lap from the finish line, clockwise.
const MAIN: P[] = [
  [1145, 391], [1251, 336], [1311, 304], [1355, 295], [1395, 318], [1414, 360], [1415, 421], [1378, 538], [1345, 679], [1320, 763], [1300, 805], [1260, 815], [1215, 800], [1159, 773],
  [1105, 757], [1052, 771], [1018, 818], [1017, 880], [1032, 941], [1050, 1010], [1045, 1080], [1028, 1149], [1014, 1220], [1000, 1290], [985, 1380], [965, 1470], [953, 1540], [930, 1613],
  [881, 1652], [830, 1655], [773, 1639], [725, 1599], [689, 1546], [630, 1503], [558, 1477], [449, 1457], [329, 1440], [208, 1421], [153, 1391], [146, 1330], [164, 1282], [207, 1252],
  [269, 1251], [339, 1265], [400, 1274], [454, 1268], [513, 1232], [546, 1179], [555, 1110], [557, 1041], [582, 979], [632, 922], [704, 853], [753, 772], [799, 698], [856, 609], [905, 545], [987, 481], [1071, 432],
];
const JOKER: P[] = [[340, 1262], [429, 1294], [500, 1315], [570, 1301], [636, 1285], [700, 1250], [735, 1205], [719, 1170], [673, 1143], [654, 1104], [654, 1030], [665, 961], [700, 850]];
/** The grid straight, up to where the lap joins it. */
const START: P[] = [[540, 742], [610, 700], [725, 632], [850, 563], [915, 527]];

const lapPx = catmullRom(MAIN, true, 2);
const SCALE = LAP_LENGTH_M / polylineLength(lapPx, true);
const at = (x: number, y: number): P => [round((x - MAIN[0][0]) * SCALE), round((y - MAIN[0][1]) * SCALE)];
const site = (x: number, y: number): P => at((x / 3 - 180) * 5, (y / 3 - 30) * 5);
const metres = (list: P[]) => list.map((p) => at(...p));

const loop = eased(resampled(metres(lapPx), true), 2.5, true);
const first = nearest(loop, [0, 0]);
const mainLine = [...loop.slice(first), ...loop.slice(0, first)];
const jokerPts = metres(catmullRom(JOKER, false, 2));
jokerPts[0] = mainLine[nearest(mainLine, jokerPts[0])];
jokerPts[jokerPts.length - 1] = mainLine[nearest(mainLine, jokerPts[jokerPts.length - 1])];
const jokerLine = eased(resampled(jokerPts, false), 2, false);
// From the merge the grid straight runs along the lap, and ends 7 m before the line.
const merged = mainLine.slice(-90, -7).filter((p) => p[0] > at(985, 0)[0]);
const startLine = eased(resampled([...metres(START), ...merged], false), 4, false);

const points = { main: control(mainLine, true), joker: control(jokerLine, false), start: control(startLine, false) };
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: points.main });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: points.joker });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: points.start });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const sMain = (x: number, y: number) => Math.round(mainPath.project(...at(x, y)).s);
const sJoker = (x: number, y: number) => Math.round(jokerPath.project(...at(x, y)).s);

// --- Surfaces, read off the plan ----------------------------------------------------------
const runs = (length: number, ends: number[], types: SurfaceRun['type'][]): SurfaceRun[] => types.map((type, i) => ({ from: i ? ends[i - 1] : 0, to: ends[i] ?? round(length), type }));
const surfaces = {
  main: runs(mainPath.length, [sMain(1180, 780), sMain(955, 1495), sMain(805, 1645), sMain(783, 735)], ['asphalt', 'dirt', 'asphalt', 'dirt', 'asphalt']),
  joker: runs(jokerPath.length, [sJoker(635, 1283), sJoker(650, 1110)], ['dirt', 'asphalt', 'dirt']),
  start: runs(startPath.length, [], ['asphalt']),
};

// --- The two jumps. The plan gives where they are; the heights are our own. The site is level. ----
const jumps = [
  { at: [1000, 1287], h: 1.1, up: 14, down: 34, note: 'The big jump, on the way down to turn 5' },
  { at: [712, 832], h: 0.5, up: 9, down: 20, note: 'The small jump, where the joker comes back in' },
].map((j) => {
  const s = sMain(j.at[0], j.at[1]);
  const p = mainPath.sample(s);
  return { s, note: j.note, ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 4), dirZ: round(p.tz, 4), h: j.h, up: j.up, down: j.down, halfWidth: MAIN_WIDTH / 2 + 1, edge: 5 } };
});

// --- Scenery --------------------------------------------------------------------------------
type Side = 'left' | 'right';
/** A landmark whose front runs from a to b (metres); its depth is to the right of that. */
const front = (a: P, b: P) => ({ x: a[0], z: a[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const landmark = (style: string, a: P, b: P, more: object = {}) => ({ type: 'landmark', style, ...front(a, b), ...more });
const placed = (style: string, list: P[], length: number) => ({ type: 'landmark', style, x: list[0][0], z: list[0][1], dirX: 1, dirZ: 0, length, depth: 1, points: list });
const on = (path: TrackPath, s: number, lat = 0): P => path.pointAt(s, lat).map((v) => round(v)) as P;

const T = { t1: sMain(1395, 325), t2: sMain(1300, 805), t3: sMain(1040, 785), t4: sMain(1050, 1010), t5: sMain(890, 1648), t6: sMain(670, 1530), t7: sMain(146, 1340), t8: sMain(520, 1230), t9: sMain(570, 1000), t10: sMain(905, 545) };

/** Where the grid straight has become part of the lap. */
const MERGE = Math.round(startPath.project(...at(1000, 476)).s);

/** Walls along one side of a route: painted tyres where `tyres` says, concrete blocks in between. */
const walls = (path: string, length: number, side: Side, tyres: [number, number][], more: object = {}) => {
  const out: object[] = [];
  let s = 0;
  for (const [a, b] of [...tyres, [length, length]]) {
    if (a - s > 3) out.push({ type: 'barrier', path, from: s, to: a, side, style: 'concrete', gap: 2.8, ...more });
    if (b > a) out.push({ type: 'barrier', path, from: a, to: b, side, style: 'tyres', gap: 2.6, colours: ['#1f3f7a', 'white', '#c8202f', 'white'], block: 5 });
    s = b;
  }
  return out as TrackDef['scenery'];
};
const kerb = (from: number, to: number, side: Side, path = 'main') => ({ type: 'kerb', path, from, to, side, width: 1.6, colours: ['red', 'white'] });

// The Stowe circuit: on from behind the grid, right round the site and back to turn 2.
const STOWE: P[] = [points.start[0], ...([[760, 585], [660, 640], [560, 690], [460, 742], [398, 785], [372, 850], [370, 920], [382, 985], [425, 1030], [500, 1058], [600, 1088], [668, 1115], [700, 1165], [702, 1220], [690, 1290], [712, 1335], [780, 1360], [900, 1385], [1000, 1408], [1070, 1414], [1122, 1385], [1146, 1320], [1175, 1200], [1215, 1030], [1262, 850], [1300, 705], [1322, 625]] as P[]).map((p) => site(...p))];
// The Grand Prix circuit: down the Hangar Straight, round Stowe, up to Vale and Club, and along the pit straight
// past the Wing. The far side, behind the trees, is a short cut back to the Hangar Straight.
const GRAND_PRIX: P[] = ([[1500, -760], [1800, -740], [2060, -620], [2200, -400], [2215, -120], [2150, 160], [2060, 420], [1960, 700], [1870, 920], [1780, 1140], [1690, 1350], [1600, 1560], [1520, 1750], [1440, 1880], [1320, 1960], [1180, 1970], [1040, 1910], [880, 1800], [700, 1660], [520, 1510], [360, 1390], [230, 1320], [130, 1335], [40, 1420], [-80, 1510], [-230, 1535], [-350, 1470], [-410, 1360], [-370, 1240], [-280, 1130], [-150, 965], [-25, 786], [146, 535], [317, 284], [488, 34], [660, -216], [800, -420], [940, -560], [1120, -650], [1320, -720], [1500, -760]] as P[]).map((p) => site(...p));
const gp = new TrackPath({ closed: false, width: 15, points: GRAND_PRIX });
const sGp = (x: number, y: number) => Math.round(gp.project(...site(x, y)).s);

/** The concrete round the grid straight and turn 1. */
const PAD = ([[850, 515], [1010, 412], [1180, 300], [1280, 210], [1360, 118], [1495, 200], [1475, 250], [1345, 610], [1290, 600], [1330, 330], [1100, 440], [885, 575]] as P[]).map((p) => site(...p));
/** Keep trees off the site inside the Stowe circuit and off the concrete. */
const OPEN: P[] = [];
for (let x = 420; x <= 1440; x += 70) for (let y = 150; y <= 1380; y += 70) {
  const inside = [STOWE.concat(PAD.slice(0, 1)), PAD].some((ring) => ring.reduce((hit, a, i) => {
    const b = ring[(i + 1) % ring.length];
    const p = site(x, y);
    return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0] ? !hit : hit;
  }, false));
  if (inside) OPEN.push(site(x, y));
}
const [p0, p1] = [site(585, 330), site(830, 425)];

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'silverstone', dust: '#c4b08c' },
  { type: 'clouds', count: 16 },
  { type: 'paddock', x0: p0[0], z0: p0[1], x1: p1[0], z1: p1[1] },
  placed('paved-area', PAD, 1),
  placed('clearing', OPEN, 21),
  // --- The circuits already there
  { type: 'circuit', id: 'stowe', points: STOWE, width: 11, runoff: 0, green: true, kerbs: true, walls: false },
  { type: 'circuit', id: 'grand-prix', points: GRAND_PRIX, width: 15, runoff: 8, green: true, kerbs: true, walls: true },
  // --- Buildings
  landmark('the-wing', site(600, 112), site(83, 862), { depth: 28 }),
  landmark('stowe-garages', site(1282, 985), site(1340, 720), { depth: 13 }),
  // --- Stands: the one on the plan along the grid straight, and the Grand Prix ones round it
  landmark('stand', site(1312, 172), site(970, 356), { depth: 15, tiers: 14 }),
  { type: 'grandstand', path: 'grand-prix', from: sGp(700, 1660), to: sGp(360, 1390), side: 'right', tiers: 12, seats: ['#24509a', '#24509a', '#e9ecef'] },
  { type: 'grandstand', path: 'grand-prix', from: sGp(-80, 1510), to: sGp(-410, 1360), side: 'left', tiers: 14, seats: ['#24509a', '#24509a', '#e9ecef'] },
  { type: 'grandstand', path: 'grand-prix', from: sGp(1520, 1750), to: sGp(1180, 1970), side: 'left', tiers: 14, seats: ['#24509a', '#e9ecef'] },
  { type: 'crowd', path: 'main', from: T.t4 + 6, to: jumps[0].s + 46, side: 'left', depth: 6 },
  { type: 'crowd', path: 'main', from: T.t6 + 26, to: T.t7 - 22, side: 'left', depth: 9 },
  { type: 'crowd', path: 'main', from: T.t7 - 8, to: T.t7 + 34, side: 'left', depth: 7 },
  // --- Smaller things
  placed('earth-bank', metres([[948, 700], [928, 800], [907, 900], [886, 1000], [868, 1082]]), 2),
  placed('earth-bank', metres([[322, 1347], [400, 1352], [480, 1362], [580, 1378], [690, 1386], [775, 1362], [826, 1310], [842, 1230]]), 1.8),
  landmark('rx-gantry', on(startPath, 48, 9.4), on(startPath, 48, -9.4), { depth: 1.6, label: 'Great Britain' }),
  placed('union-flags', [...[0, 14, 28, 42, 56].map((s) => on(startPath, s, -19)), site(1395, 165), site(1430, 186), site(1465, 207)], 11),
  landmark('tents', site(905, 180), site(790, 250), { depth: 20 }),
  landmark('screen', site(1030, 960), site(1056, 992), { depth: 2, length: 12 }),
  { type: 'landmark', style: 'helipad', x: site(1640, 400)[0], z: site(1640, 400)[1], dirX: 1, dirZ: 0, length: 1, depth: 1 },
  // --- Barriers: concrete, with painted tyres where cars run wide and on the apexes
  ...walls('main', L, 'left', [[T.t1 - 22, T.t1 + 24], [T.t2 - 20, T.t2 + 18], [T.t5 - 24, T.t5 + 26], [T.t7 - 26, T.t7 + 30], [T.t9 - 16, T.t9 + 14]], { banners: true, fence: true }),
  ...walls('main', L, 'right', [[T.t1 - 8, T.t1 + 8], [T.t3 - 24, T.t3 + 26], [T.t5 - 10, T.t5 + 10], [T.t6 - 20, T.t6 + 18], [T.t7 - 10, T.t7 + 12]]),
  ...walls('joker', J, 'left', [[sJoker(719, 1170) + 4, sJoker(654, 1104) + 6]]),
  ...walls('joker', J, 'right', [[sJoker(700, 1250) - 6, sJoker(719, 1170) + 2]]),
  ...walls('start', MERGE, 'left', [], { banners: true, fence: true }),
  ...walls('start', Math.round(startPath.project(...at(870, 552)).s), 'right', [], { banners: true }),
  kerb(T.t1 - 18, T.t1 + 20, 'right'), kerb(T.t2 - 12, T.t2 + 12, 'right'), kerb(T.t5 - 14, T.t5 + 14, 'right'), kerb(T.t10 - 8, T.t10 + 26, 'right'),
];

const track: TrackDef = {
  id: 'track-19',
  name: 'Silverstone',
  notes: 'The World RX circuit at Silverstone, inside the Stowe circuit. Traced from the event plan by scripts/make-track-19.ts; the drawing is tracks/source/track-19-layout.png.',
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: points.main },
    joker: { closed: false, width: JOKER_WIDTH, points: points.joker, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: points.start, to: { path: 'main' } },
  },
  surfaces,
  elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps: [], ridges: jumps.map((j) => j.ridge) },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 100, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.2, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: jumps.map((j) => ({ path: 'main', s: j.s, note: j.note })),
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const dirt = surfaces.main.filter((r) => r.type === 'dirt').reduce((v, r) => v + r.to - r.from, 0) / mainPath.length;
console.log(`main ${mainPath.length.toFixed(0)} m, ${(dirt * 100).toFixed(0)}% dirt, joker ${J} m, start ${startPath.length.toFixed(0)} m, turns`, T, 'jumps', jumps.map((j) => j.s));
