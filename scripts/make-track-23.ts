/**
 * npx tsx scripts/make-track-23.ts
 *
 * Builds tracks/track-23.json: Puerto Rico, a rallycross lap inside the real
 * circuit at El Tuque, west of Ponce, on a point between the open sea and a
 * bay. The lap uses the real drag strip and back straight, and leaves them for
 * the beach and the infield. The drawing Luke approved is
 * tracks/source/track-23-layout.png; the shore, the old circuit and the heights
 * come from the USGS 1 m ground survey (tracks/source/track-23-ground.json).
 *
 * Positions below are metres on that survey, x east and z south; `at` moves
 * them so the start line is the origin.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash2 } from '../src/sim/rng';
import { inlandOf } from '../src/track/harbour';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, nearest, resampled, round, smoothed, splined, unit, type P } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-23.json');
const START_LINE: P = [715, 770];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));

const MAIN_WIDTH = 15;
const JOKER_WIDTH = 12;

// The lap: down the drag strip, along the beach, round the point, back up between the bay and the kart track, and the infield esses.
const MAIN = spots([
  [676, 719], [721, 773], [769, 830], [811, 882], [833, 926], [848, 970], [868, 1008], [894, 1034], [926, 1064], [958, 1076], [980, 1058], [980, 1032],
  [960, 1004], [934, 974], [900, 928], [868, 888], [838, 848], [813, 814], [789, 776], [781, 742], [794, 716], [826, 699], [856, 685], [873, 657],
  [864, 628], [838, 616], [812, 626], [796, 646], [776, 659], [754, 651], [736, 633], [710, 624], [682, 629], [660, 643], [648, 664], [655, 692],
]);
const [JOKER_OUT, JOKER_IN] = spots([[870, 668], [650, 658]]);
const JOKER = spots([[886, 632], [902, 592], [894, 560], [862, 553], [810, 562], [750, 571], [716, 580], [692, 598], [664, 596], [647, 618]]);
const START = spots([[583, 600], [630, 660]]);
/** The dirt: the beach, and the infield. The rest of the lap is the old circuit's asphalt. */
const DIRT: [P, P][] = [[[808, 890], [950, 1074]], [[866, 631], [649, 675]]];
const JUMP: P = [857, 988];

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(splined(MAIN, true, 24), true), 4, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = eased(resampled(splined([mainLine[nearest(mainLine, JOKER_OUT)], ...JOKER, mainLine[nearest(mainLine, JOKER_IN)]], false, 24), false), 3, false);
// It joins the lap before the line, because the lap comes back onto the strip there.
const startLine = resampled(splined([...START, mainLine[mainLine.length - 14], mainLine[mainLine.length - 1]], false, 24), false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const S = Math.floor(startPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
/** Distance from the nearest road's edge (m). */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));

// --- Heights: the real ground, smoothed as a road would be ------------------------------------

const survey = JSON.parse(readFileSync(resolve(import.meta.dirname, '../tracks/source/track-23-ground.json'), 'utf8')) as { x: number; z: number; step: number; rows: number[][] };
/** Height above the sea on the drawing. */
const surveyed = ([px, pz]: P) => {
  const [u, v] = [(px + START_LINE[0] - survey.x) / survey.step, (pz + START_LINE[1] - survey.z) / survey.step];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const along = (r: number[]) => r[i] + (r[i + 1] - r[i]) * (u - i);
  return along(survey.rows[j]) * (1 - (v - j)) + along(survey.rows[j + 1]) * (v - j);
};
/** The road's lowest place is at 0, this far above the sea. */
const ABOVE_SEA = Math.min(...mainLine.map(surveyed));
const SEA = round(-ABOVE_SEA - 0.4); // low tide
const heights = (line: P[], closed: boolean) => smoothed(line.map((p) => surveyed(p) - ABOVE_SEA), 10, closed);
const mainHeight = heights(mainLine, true);
/** A side road is level with the lap where they meet. */
const beside = (line: P[]) => {
  const own = heights(line, false);
  return smoothed(
    line.map((p, i) => {
      const n = nearest(mainLine, p);
      const w = Math.max(0, Math.min(1, (dist(mainLine[n], p) - 9) / 14));
      return mainHeight[n] * (1 - w) + own[i] * w;
    }),
    5,
    false,
  );
};
/** Road heights every 4 m or so. */
const profile = (h: number[], closed: boolean) => {
  const n = Math.round(h.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(h[Math.min(h.length - 1, Math.round((i * (closed ? h.length : h.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(beside(jokerLine), false), start: profile(beside(startLine), false) };

const jumpS = mainPath.project(...at(...JUMP)).s;
const crest = mainPath.sample(jumpS);
const ridge = { x: round(crest.x), z: round(crest.z), dirX: round(crest.tx, 4), dirZ: round(crest.tz, 4), h: 0.9, up: 11, down: 22, halfWidth: MAIN_WIDTH / 2 + 1, edge: 5 };

// --- Surfaces -----------------------------------------------------------------------------

const dirtRuns = DIRT.map(([a, b]) => [sMain(...a), sMain(...b)]);
const surfaces: SurfaceRun[] = [];
{
  let from = 0;
  for (const [a, b] of dirtRuns) {
    surfaces.push({ from, to: a, type: 'asphalt' }, { from: a, to: b, type: 'dirt' });
    from = b;
  }
  surfaces.push({ from, to: round(mainPath.length), type: 'asphalt' });
}
/** The joker is dirt from where it leaves the lap's asphalt. */
const jokerSurfaces: SurfaceRun[] = (() => {
  let s = 0;
  while (mainPath.project(...(jokerPath.pointAt(s) as P)).dist < (MAIN_WIDTH + JOKER_WIDTH) / 2) s++;
  return [{ from: 0, to: s, type: 'asphalt' }, { from: s, to: round(jokerPath.length), type: 'dirt' }];
})();

// --- The shore, from the survey: down the open sea, round the point, and back round the bay ------------------

const SHORE: P[] = [
  [-2600, 420], [-600, 390], [0, 350], [55, 339], [154, 349], [321, 443], [420, 517], [502, 602], [563, 718], [586, 746], [632, 781], [714, 814], [751, 841], [788, 884], [819, 931],
  [834, 975], [837, 1040], [846, 1053], [873, 1051], [895, 1085], [922, 1121], [950, 1131], [982, 1109], [1034, 1075], [1052, 1073], [1110, 1011], [1115, 991], [1144, 971], [1181, 975],
  [1233, 991], [1365, 989], [1700, 1000], [1700, 930], [1324, 930], [1273, 920], [1164, 928], [1096, 938], [1060, 985], [1011, 1019], [996, 1008], [981, 990], [961, 960], [946, 938], [914, 886],
  [921, 862], [896, 827], [867, 822], [840, 793], [833, 777], [815, 745], [816, 732], [833, 718], [871, 716], [895, 700], [929, 675], [959, 663], [998, 640], [1007, 600], [1026, 567], [1018, 520],
  [997, 479], [990, 430], [1000, 376], [1027, 346], [1064, 317], [1133, 343], [1201, 297], [1305, 278], [1368, 241], [1399, 211], [2000, 120], [2800, 60],
];
const inland = inlandOf(SHORE, [0, 1]);
const upto = (z: number) => SHORE.findIndex((p) => p[1] > z && p[0] > 300);
/** The open-sea side, from the hotel beach to the breakwater. */
const OPEN = SHORE.slice(upto(500), SHORE.findIndex((p) => p[1] === 1040) + 1);
/** Points along a line, `off` m to its left (inland on the open side), `step` m apart. */
const along = (line: P[], step: number, off: number): P[] => resampled(line, false, step).map((p, i, all) => {
  const [ux, uz] = unit(all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]);
  return [round(p[0] + uz * off, 1), round(p[1] - ux * off, 1)];
});
const SAND: P[] = [...along(OPEN, 14, -3), ...along(OPEN, 14, 15).reverse()];

// --- Scenery ------------------------------------------------------------------------------

type Side = 'left' | 'right';
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const landmark = (style: string, points: P[], length = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth: 1, points: spots(points) });
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
/** A point on the drawing at distance s along a route, `lat` m to its right. */
const on = (path: TrackPath, s: number, lat = 0): P => {
  const [x, z] = path.pointAt(((s % path.length) + path.length) % path.length, lat);
  return [round(x + START_LINE[0]), round(z + START_LINE[1])];
};
/** On the drag strip, u m past the start line and v m towards the open sea. */
const STRIP = unit([676, 719], [721, 773]);
const strip = (u: number, v: number): P => [round(START_LINE[0] + STRIP[0] * u - STRIP[1] * v), round(START_LINE[1] + STRIP[1] * u + STRIP[0] * v)];

const T = { t1: sMain(980, 1045), t2: sMain(781, 742), t3: sMain(868, 640), t4: sMain(776, 659), t5: sMain(648, 664), beach: dirtRuns[0][0], beachEnd: dirtRuns[0][1] };
const FLAG = { colours: ['#d8232f', '#f5f3ec', '#1f5fc4', '#f5f3ec'] };
const TYRES = { colours: ['#d8232f', '#f5f3ec', '#1f5fc4'], block: 4 };

/** Trees at random in a box, by the share of places taken, where `ok` allows them. */
const scatter = (box: [number, number, number, number], step: number, share: number, seed: number, ok: (x: number, z: number) => boolean): P[] => {
  const out: P[] = [];
  for (let x = box[0], i = 0; x <= box[2]; x += step, i++)
    for (let z = box[1], j = 0; z <= box[3]; z += step, j++) {
      const p: P = [round(x + (hash2(i, j + seed) - 0.5) * step * 0.8, 1), round(z + (hash2(i + seed, j) - 0.5) * step * 0.8, 1)];
      if (hash2(i + seed, j + seed) < share && ok(...p)) out.push(p);
    }
  return out;
};
const bay = (x: number, z: number) => x > 806 && !(z > 1000 && x < 960) && dist(OPEN[nearest(OPEN, [x, z])], [x, z]) > 45;
/** Mangroves along the edge of the bay and on the marsh, thinner where the cameras look out over the water. */
const mangroves = scatter([808, 560, 1420, 1125], 7.5, 0.62, 300, (x, z) => bay(x, z) && inland(x, z) > -7 && inland(x, z) < 13 && clear(x, z) > 11);
const cays = scatter([900, 700, 1100, 930], 6.5, 0.8, 600, (x, z) => Math.hypot(x - 966, z - 722) < 15 || Math.hypot(x - 1062, z - 800) < 12 || (Math.abs(Math.hypot(x - 905, z - 875) - 84) < 6 && x > 950 && z < 905));

const kart: P[] = [[700, 652], [716, 646], [733, 655], [746, 668], [764, 676], [778, 684], [770, 698], [752, 694], [742, 704], [750, 718], [744, 728], [728, 716], [718, 700], [704, 690], [690, 674]];
const stand = (u: number) => ({ type: 'landmark', style: 'stand', ...front(strip(u - 35, 25), strip(u + 35, 25)), tiers: 12, depth: 15 });

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'puertorico', dust: '#d0b48c' },
  { type: 'clouds', count: 14 },
  { type: 'relief', x: at(survey.x, 0)[0], z: at(0, survey.z)[1], step: survey.step, rows: survey.rows.map((r) => r.map((h) => round(h - ABOVE_SEA, 1))) },
  {
    type: 'coast', shore: spots(SHORE), seaward: [0, 1], level: SEA, colour: '#1f7fae', shallows: '#5fd0cc', surf: spots(OPEN), surfTo: [-0.8, 0.6],
    boats: ([[560, 905, 0.6], [470, 760, 2.2], [690, 1010, 1.4], [380, 930, 0.2], [740, 1180, 2.8], [945, 790, 1], [1000, 860, 2.5], [905, 755, 0.3]] as [number, number, number][]).map(([x, z, yaw]) => ({ x: at(x, z)[0], z: at(x, z)[1], yaw, sail: true })),
  },
  { type: 'ground', points: spots(SAND), colour: '#ecdcb4' },
  // --- What the lap leaves of the real circuit: the strip, the point, the road round the car park, the infield road
  { type: 'circuit', id: 'strip', width: 17, points: spots([[455, 432], [500, 490], [571, 580], [584, 597]]) },
  { type: 'circuit', id: 'point', width: 15, points: spots([[800, 865], [845, 920], [914, 1011], [948, 1056]]) },
  { type: 'circuit', id: 'outer', width: 13, points: spots([[900, 580], [909, 554], [916, 510], [905, 470], [877, 431], [840, 372], [806, 330], [770, 318], [725, 345], [672, 392], [620, 428], [560, 452], [505, 470]]) },
  { type: 'circuit', id: 'infield', width: 10, points: spots([[700, 607], [730, 606], [763, 602], [810, 599], [842, 598]]) },
  { type: 'circuit', id: 'karts', width: 7, kerbs: true, points: spots(splined(kart, true, 24).filter((_, i) => i % 6 === 0).concat([kart[0]])) },
  { type: 'circuit', id: 'highway', width: 20, dashes: true, points: spots([[60, 255], [200, 285], [320, 306], [430, 318], [540, 326], [640, 322], [740, 296], [850, 256], [980, 226], [1110, 196], [1250, 150]]) },
  // --- The strip: race control across from the line, stands with their backs to the sea, kiosks behind them
  { type: 'landmark', style: 'parque-de-bombas', ...front(strip(13, -18), strip(-11, -18)), depth: 12 },
  stand(-40), stand(-116),
  { type: 'landmark', style: 'beach-kiosks', ...front(strip(-22, 54), strip(-112, 54)), depth: 5 },
  { type: 'landmark', style: 'puertorico-flags', ...front(strip(100, -15.5), strip(52, -15.5)), depth: 1 },
  { type: 'landmark', style: 'screen', ...front(strip(42, -18), strip(24, -18)), depth: 3 },
  { type: 'landmark', style: 'ponce-letters', ...front([886, 954], [907, 981]), depth: 2 },
  { type: 'landmark', style: 'puertorico-flags', ...front([912, 1026], [936, 1053]), depth: 1 },
  { ...landmark('breakwater', [[846, 1049], [832, 1054], [800, 1066], [758, 1083]], 5) },
  // --- The paddock and tents in the old car park
  { type: 'paddock', x0: at(740, 0)[0], z0: at(0, 455)[1], x1: at(850, 0)[0], z1: at(0, 535)[1] },
  { type: 'landmark', style: 'tents', ...front([752, 440], [842, 440]), depth: 14 },
  landmark('mangroves', mangroves, 4.6),
  landmark('mangroves', cays, 5.4),
  { type: 'palms', points: spots([
    ...along(OPEN, 13, 17).filter((p, i) => hash2(i, 91) < 0.72 && clear(...p) > 11 && (p[1] < 690 || p[0] > 690)),
    ...Array.from({ length: 11 }, (_, i) => strip(-150 + i * 14, 45.5)),
    ...[0, 1, 2, 3, 4].map((i) => strip(6 + i * 20, 15.5)),
    ...[0, 1, 2, 3].map((i) => strip(-160 - i * 14, 17)),
    [900, 985], [907, 1000], [882, 968], [874, 950], [930, 1018], [946, 1034], [866, 935], [852, 912], [838, 893], [820, 868],
    [1000, 1052], [1004, 1066], [996, 1080], [976, 1100], [952, 1108], [928, 1096], [906, 1082],
    [758, 746], [750, 736], [800, 760], [806, 742], [812, 723], [676, 652], [690, 700], [702, 716],
    [722, 540], [722, 520], [722, 500], [722, 480], [866, 520], [866, 500], [866, 480], [850, 435], [745, 430],
    [830, 580], [800, 584], [770, 588], [740, 590], [835, 640], [808, 604], [700, 645],
  ] as P[]) },
  // --- Barriers: concrete along the asphalt, blocks in the flag's colours by the beach, tyres round the bends
  ...both('main', 0, T.beach - 6, 'concrete', { banners: true, fence: true }),
  ...both('start', 0, S, 'concrete', { banners: true, fence: true }),
  ...both('main', T.beach - 6, T.beachEnd - 30, 'blocks', FLAG),
  barrier('main', T.beachEnd - 30, T.t1 + 34, 'right', 'tyres', TYRES),
  ...both('main', T.t1 + 34, T.t2 - 44, 'concrete', { banners: true }),
  barrier('main', T.t2 - 44, T.t2 + 26, 'left', 'tyres', TYRES),
  barrier('main', T.t3 + 6, T.t3 + 46, 'right', 'tyres', TYRES),
  barrier('main', T.t4 - 24, T.t4 + 24, 'left', 'tyres', TYRES),
  barrier('main', T.t5 - 30, T.t5 + 22, 'right', 'tyres', TYRES),
  barrier('joker', 50, 150, 'right', 'tyres', TYRES),
  // --- Spectators at the fences
  crowd('main', T.t1 - 26, T.t1 + 14, 'right', 7),
  crowd('main', T.t2 - 66, T.t2 - 30, 'left', 6),
  crowd('main', T.t4 - 20, T.t4 + 16, 'left', 7),
  crowd('joker', 96, 190, 'right', 8),
];

const track: TrackDef = {
  id: 'track-23',
  name: 'Puerto Rico',
  notes: 'A rallycross lap inside the real circuit at El Tuque, Ponce (tracks/source/track-23-layout.png). Ground and shore from the USGS 1 m elevation survey, public domain. Built by scripts/make-track-23.ts.',
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: jokerSurfaces, start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: 0.3, dhdx: 0, dhdz: 0 }, bumps: [], profiles, ridges: [ridge], banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 45, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: round(jumpS), note: 'The beach jump' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\s+((?:-?[\d.]+,\s+)+-?[\d.]+)\s+\]/g, (_, v: string) => `[${v.replace(/\s+/g, ' ')}]`) + '\n');

const dirt = dirtRuns.reduce((v, [a, b]) => v + b - a, 0) / mainPath.length;
console.log(`main ${L} m, ${(dirt * 100).toFixed(0)}% dirt, joker ${J} m, grid road ${S} m, sea at ${SEA}, road ${Math.min(...mainHeight).toFixed(2)} to ${Math.max(...mainHeight).toFixed(2)} m, ${mangroves.length + cays.length} mangroves`);
console.log('turns', T, 'jump', round(jumpS));
// Nothing may stand on a road, or in the sea.
const wet = Math.min(...Array.from({ length: L }, (_, s) => inland(...on(mainPath, s))));
console.log(`the lap comes within ${(wet - MAIN_WIDTH / 2).toFixed(1)} m of the water`);
for (const l of scenery as { style?: string; type: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark' && l.type !== 'palms') continue;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * l.depth * v, l.z + l.dirZ * l.length * u + l.dirX * l.depth * v]));
  for (const [x, z] of pts) {
    const p: P = [round(x + START_LINE[0], 0), round(z + START_LINE[1], 0)];
    if (clear(...p) < 6) console.log(`  ${l.style ?? l.type} at ${p}: ${clear(...p).toFixed(1)} m from the road`);
    if (!['mangroves', 'breakwater'].includes(l.style ?? '') && inland(...p) < 2) console.log(`  ${l.style ?? l.type} at ${p}: in the sea`);
  }
}
