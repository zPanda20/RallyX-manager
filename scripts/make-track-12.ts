/**
 * npx tsx scripts/make-track-12.ts
 *
 * Builds tracks/track-12.json: Angola, a custom track on the coast near Luanda.
 * Luke mixed three concepts ("Beach run" as the base, the baobab joker of
 * "Baobabs" and the infield jump of "Clifftop") and drew the joker section. The
 * drawing he approved is tracks/source/track-12-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-12.json');
const START_LINE: P = [300, 65];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;

// The lap, from the start line down the straight (clockwise).
const MAIN = corners([
  [300, 65, 0],
  // The kink at the end of the straight, right, left over the top, and down to the beach.
  [300, 232, 60], [251, 338, 24], [194, 238, 26], [118, 335, 50], [40, 368, 38],
  // The beach, up through the gap in the cliffs, then the infield with the jump.
  [40, 10, 45], [165, 10, 34], [178, 160, 30], [238, 160, 30], [238, 18, 31], [300, 18, 31],
]);
// The joker carries straight on at turn 1, loops round and rejoins before turn 2.
const JOKER_OUT = at(276, 284);
const JOKER_IN = at(213, 271);
const JOKER = corners([[249, 342, 22], [193, 347, 21], [219, 284, 30]]);
// The grid straight. It ends 8 m before the line: a car has to be on the lap when it crosses it.
const START = [at(300, -70), at(300, 57)];

/** The top of the cliffs, and road heights (m) round the lap. The beach is at 0. */
const PLATEAU = 14;
const HEIGHTS = (
  [
    [300, 65, 14], [300, 205, 14], [290, 234, 13.6], [250, 310, 11.3], [195, 258, 8.3], [150, 295, 5], [112, 333, 2.4], [50, 358, 0.6], [40, 320, 0], [40, 70, 0], [54, 22, 0.8],
    [150, 14, 9.5], [172, 90, 12.5], [208, 189, 13.5], [238, 100, 14], [299, 50, 14],
  ] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);

/** Low tide: how far the sea has drawn back from the beach road's old high-water line (m). Luke asked for it: the tides in Angola are strong. */
const TIDE = 30;
/** Low ground: the sand between the sea and the foot of the cliffs. */
const BEACH: P[] = [[-100, -8], [8, -8], [58, -7], [90, -3], [84, 38], [88, 80], [110, 126], [112, 170], [112, 205], [100, 250], [82, 290], [84, 330], [92, 352], [80, 372], [56, 381], [8, 386], [-100, 386]].map(([x, z]) => at(x, z));
/** The shore, headland to headland, with the sand between. */
const SAND: P[] = [[15, -14], [21, 40], [12, 95], [16, 150], [10, 215], [18, 262], [12, 318], [17, 390]].map(([x, z]) => at(x - TIDE, z));
const SHORE: P[] = [
  ...([[-900, -2600], [-420, -1100], [-150, -430], [-60, -170], [-44, -90], [-38, -46], [-14, -24]] as P[]).map(([x, z]) => at(x - TIDE, z)),
  ...SAND,
  ...([[-18, 402], [-44, 430], [-50, 520], [-110, 700], [-330, 1300], [-800, 2700]] as P[]).map(([x, z]) => at(x - TIDE, z)),
];
/** Sand the tide has just left: dark and wet, from the water to a wavering line up the beach. */
const WET: P[] = [...SAND.map(([x, z]): P => [x - 14, z]), ...[[4, 388], [0, 350], [7, 300], [1, 250], [6, 200], [-1, 150], [5, 100], [0, 50], [6, 10], [2, -10]].map(([x, z]) => at(x, z))];
const SEA_LEVEL = -1.6;

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = (() => {
  const out = nearest(mainLine, JOKER_OUT);
  const back = nearest(mainLine, JOKER_IN);
  // It leaves and rejoins along the lap, so a few metres at each end lie on it.
  const line: Corner[] = [[...mainLine[out], 0], ...JOKER, [...mainLine[back - 4], 20], [...mainLine[back], 0]];
  return eased(resampled(rounded(line, false), false), 2, false);
})();
const startLine = resampled(START, false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
const sJoker = (x: number, z: number) => Math.round(jokerPath.project(...at(x, z)).s);

// --- Heights --------------------------------------------------------------------------

const mainHeight = heightsAlong(mainLine, HEIGHTS, 11);
/** The joker falls steadily from where it leaves the lap to where it comes back. */
const jokerHeight = jokerLine.map((p, i) => {
  const [a, b] = [mainHeight[nearest(mainLine, jokerLine[0])], mainHeight[nearest(mainLine, jokerLine[jokerLine.length - 1])]];
  const own = a + ((b - a) * i) / (jokerLine.length - 1);
  const near = nearest(mainLine, p);
  const w = Math.max(0, Math.min(1, (dist(mainLine[near], p) - 9) / 12));
  return mainHeight[near] * (1 - w) + own * w;
});
const startHeight = startLine.map(() => PLATEAU);
const inside = (poly: P[], x: number, z: number) => poly.reduce((odd, [xi, zi], i) => {
  const [xj, zj] = poly[(i + poly.length - 1) % poly.length];
  return zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi ? !odd : odd;
}, false);

const ground = new GroundFit(PLATEAU);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  // The land passes close to the roads; the road profiles below do the rest.
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap(([x, z], i) => (i % 3 ? [] : [{ x, z, h: heights[i], w: 2 }])));
  const nearestRoad = (x: number, z: number) =>
    routes.map(([line, heights]) => ({ i: nearest(line, [x, z]), line, heights })).map((n) => ({ d: dist(n.line[n.i], [x, z]), h: n.heights[n.i] })).reduce((a, b) => (b.d < a.d ? b : a));
  // The land: flat sand below, the plateau above, and a steep edge between them. The road's own valley opens out into both.
  const land: Sample[] = [];
  const [x0, z0] = at(-102, -130);
  const [x1, z1] = at(400, 470);
  for (let x = x0; x <= x1; x += 9)
    for (let z = z0; z <= z1; z += 9) {
      const n = nearestRoad(x, z);
      if (n.d < 13) continue;
      const t = Math.max(0, Math.min(1, (n.d - 14) / 26));
      const top = n.h + (PLATEAU - n.h) * t * t * (3 - 2 * t);
      land.push({ x, z, h: inside(BEACH, x, z) ? 0 : n.h < 1 && n.d < 30 ? PLATEAU : top, w: 1 });
    }
  ground.add([...land, ...road], 40, 48, 0.3);
  // Fine bumps only where the edge of the beach is steep.
  const edge = resampled(BEACH, true, 4);
  ground.add([...land, ...road], 14, 16, 0.06, (x, z) => dist(edge[nearest(edge, [x, z])], [x, z]) < 30);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const jump = (() => {
  const s = sMain(171, 85);
  const p = mainPath.sample(s);
  return { s, ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.9, up: 10, down: 26, halfWidth: 9.5, edge: 5 } };
})();

// --- Surfaces -----------------------------------------------------------------------------
const dirtFrom = sMain(298, 236);
const dirtTo = sMain(300, 45);
const surfaces: SurfaceRun[] = [
  { from: 0, to: dirtFrom, type: 'asphalt' },
  { from: dirtFrom, to: dirtTo, type: 'dirt' },
  { from: dirtTo, to: round(mainPath.length), type: 'asphalt' },
];

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
/** A landmark whose front runs from a to b; it faces left of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
const landmark = (style: string, points: P[], length = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth: 1, points: spots(points) });

const T = { t1: sMain(251, 311), t2: sMain(194, 257), t3: sMain(118, 333), t4: sMain(50, 358), beach: sMain(40, 325), beachEnd: sMain(40, 55), t5: sMain(53, 23), t6: sMain(156, 20), t7: sMain(208, 190), t8: sMain(269, 18) };
/** Red, yellow and black: the colours of Angola's flag. */
const ANGOLA = { colours: ['#cc092f', '#ffcb00', '#1d1e20'], block: 4 };
/** Painted like the fishing boats. */
const BOATS = { colours: ['#1f7fb8', '#f3efe4', '#f2b53a', '#f3efe4'] };

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'luanda', dust: '#c77a45' },
  { type: 'clouds', count: 12 },
  {
    type: 'coast', shore: SHORE, seaward: [-1, 0], level: SEA_LEVEL, surf: SAND,
    boats: [[-22, 95, 0.4], [-45, 160, 2.6], [-30, 235, 0.2], [-70, 300, 1.2], [-110, 60, 2.9], [-140, 210, 0.7]].map(([x, z, yaw]) => ({ x: at(x - TIDE, z)[0], z: at(x, z)[1], yaw })),
  },
  { type: 'ground', points: WET, colour: '#b99a6b' },
  { type: 'ground', points: BEACH, colour: '#e6cf9c' },
  // Luanda's towers across the bay to the north.
  {
    type: 'skyline',
    towers: Array.from({ length: 34 }, (_, i) => {
      const r = (k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
      const [x, z] = at(-560 + i * 21 + r(1) * 14, -1660 + r(2) * 150);
      return { x, z, w: round(20 + r(3) * 14, 1), d: round(18 + r(4) * 12, 1), h: round(34 + r(5) ** 2 * 105, 1), yaw: round(r(6) * 0.6, 2), style: ['box', 'setback', 'box', 'facets', 'round'][i % 5], colour: ['#d9d3c6', '#c7ccd0', '#e3d5bd', '#a9b7c1', '#d2c2ad'][Math.floor(r(7) * 5)] };
    }),
  },
  // --- The start straight: race control, the stands, baobabs behind them
  { type: 'apron', x0: at(311, 0)[0], z0: at(0, -6)[1], x1: at(351, 0)[0], z1: at(0, 34)[1] },
  { type: 'ground', points: spots([[311, -6], [351, -6], [351, 34], [311, 34]]), colour: '#bd7447' },
  { type: 'landmark', style: 'jango', ...front([318, 27], [318, 1]), depth: 26 },
  { type: 'landmark', style: 'stand', ...front([315, 138], [315, 68]), tiers: 13, depth: 16 },
  { type: 'landmark', style: 'stand', ...front([315, 220], [315, 148]), tiers: 13, depth: 16 },
  { type: 'landmark', style: 'angola-flags', ...front([284, 190], [284, 78]), depth: 1 },
  { type: 'landmark', style: 'screen', ...front([272, 214], [272, 234]), depth: 3 },
  // The pit building, along the back of the paddock, with the trucks parked in front.
  { type: 'apron', x0: at(334, 0)[0], z0: at(0, -116)[1], x1: at(440, 0)[0], z1: at(0, -84)[1] },
  { type: 'landmark', style: 'pit-house', ...front([432, -96], [342, -96]), depth: 14 },
  { type: 'paddock', x0: at(334, 0)[0], z0: at(0, -84)[1], x1: at(440, 0)[0], z1: at(0, -26)[1] },
  // The VIP lounge, across the street from turn 1.
  { type: 'apron', x0: at(312, 0)[0], z0: at(0, 230)[1], x1: at(342, 0)[0], z1: at(0, 270)[1] },
  { type: 'landmark', style: 'cuca-bar', ...front([313.5, 267], [313.5, 233]), depth: 24 },
  // --- The street the track is laid on. It carries on behind the grid towards Luanda, and straight ahead where the lap turns off.
  { type: 'circuit', id: 'north', width: MAIN_WIDTH, dashes: true, points: spots([[300, -69], [300, -110], [299, -160], [292, -215], [278, -270], [262, -325], [250, -380], [244, -440], [250, -510], [268, -580], [290, -650]]) },
  { type: 'circuit', id: 'south', width: MAIN_WIDTH, dashes: true, points: spots([[300, 214], [300, 250], [300, 300], [302, 350], [310, 405], [324, 460], [342, 515], [356, 570], [360, 630], [350, 700], [328, 770]]) },
  // Black and white kerbstones on the outside of the street, just inside the wall. Only where the road is asphalt.
  { type: 'curb', path: 'main', side: 'left', from: 0, to: dirtFrom },
  { type: 'curb', path: 'main', side: 'left', from: dirtTo, to: L },
  { type: 'curb', path: 'start', side: 'left' },
  { type: 'curb', path: 'north', side: 'right', clear: 4.2, to: 380 },
  { type: 'curb', path: 'south', side: 'left', clear: 4.2, to: 380 },
  landmark('baobabs', [[262, 268]], 21),
  landmark('baobabs', [[352, 62], [358, 96], [351, 130], [360, 165], [352, 200], [362, 226], [356, 288], [196, 296], [330, 300], [372, 20]], 17),
  landmark('baobabs', [[208, 118], [268, 118], [262, 190], [206, 88], [150, 385], [120, 395], [212, 392], [262, 384], [236, 398], [400, 110], [410, 190], [395, 270], [430, 40], [140, -48], [90, -60], [200, -40], [255, -50], [40, -70], [60, 430], [160, 440], [-10, 440], [340, 390], [148, 215], [146, 120]], 13),
  // --- Barriers: concrete along the straight, tyres in the flag's colours round the bends, boat-coloured blocks on the beach
  ...both('main', 0, dirtFrom, 'concrete', { banners: true, fence: true }),
  ...both('main', dirtTo, L, 'concrete', { banners: true }),
  ...both('start', 0, Math.floor(startPath.length), 'concrete', { banners: true }),
  barrier('main', dirtFrom, T.t1 - 30, 'left', 'concrete', { banners: true }),
  barrier('main', T.t1 - 30, T.t1 + 22, 'left', 'tyres', ANGOLA),
  barrier('main', T.t2 - 32, T.t2 + 34, 'right', 'tyres', ANGOLA),
  barrier('main', T.t4 - 45, T.t4 + 30, 'left', 'tyres', ANGOLA),
  ...both('main', T.beach, T.beachEnd, 'blocks', BOATS),
  barrier('main', T.t5 - 32, T.t5 + 34, 'left', 'tyres', ANGOLA),
  barrier('main', T.t6 - 26, T.t6 + 26, 'left', 'tyres', ANGOLA),
  barrier('main', T.t7 - 45, T.t7 + 45, 'right', 'tyres', ANGOLA),
  barrier('main', T.t8 - 45, dirtTo, 'left', 'tyres', ANGOLA),
  barrier('joker', sJoker(249, 342) - 30, sJoker(193, 347) + 32, 'left', 'tyres', ANGOLA),
  // --- The beach
  landmark('beach-boats', [[23, 60], [19, 82], [4, 122], [20, 171], [22, 180], [-5, 210], [21, 236], [2, 285], [20, 318]]),
  landmark('parasols', [[66, 90], [73, 100], [64, 112], [76, 122], [82, 136], [70, 142], [86, 158], [74, 166], [88, 178], [66, 186], [82, 198], [72, 212], [80, 226], [66, 238], [76, 250], [64, 264]]),
  { type: 'palms', points: spots([[62, 60], [70, 72], [64, 78], [92, 146], [94, 168], [92, 190], [88, 214], [84, 240], [68, 276], [62, 290], [70, 300], [60, 312], [64, 322], [78, 318]]) },
  { type: 'landmark', style: 'angola-flags', ...front([56, 270], [56, 110]), depth: 1 },
  crowd('main', T.beach + 40, T.beachEnd - 40, 'right', 9),
  // --- Spectators at the corners
  crowd('main', T.t1 - 74, T.t1 - 34, 'left', 9),
  crowd('main', T.t2 - 20, T.t2 + 30, 'right', 10),
  crowd('main', T.t6 - 10, T.t6 + 24, 'left', 8),
  crowd('main', jump.s - 20, jump.s + 45, 'right', 8),
  crowd('main', T.t7 - 34, T.t7 + 34, 'right', 9),
  crowd('main', T.t8 - 40, T.t8 + 10, 'left', 9),
  crowd('joker', sJoker(249, 342) - 20, sJoker(193, 347) + 20, 'left', 9),
];

const track: TrackDef = {
  id: 'track-12',
  name: 'Angola',
  notes: "A custom coastal circuit: Luke's mix of three concepts drawn for it (tracks/source/track-12-layout.png). Built by scripts/make-track-12.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: PLATEAU, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: [jump.ridge], banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 70, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [{ path: 'main', s: jump.s, note: 'The infield jump' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((dirtTo - dirtFrom) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m, ${ground.bumps.length} bumps`);
console.log('turns', T, 'jump', jump.s);
