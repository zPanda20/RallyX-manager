/**
 * npx tsx scripts/make-track-16.ts
 *
 * Builds tracks/track-16.json: Mexico, a custom stadium track where the lap
 * passes under and then over itself. Luke mixed two concepts: "Over and under"
 * as the base, with an S-bend and the two small jumps of "The bowl" on the run
 * down to the underpass, a plain bridge, and a pyramid beside the joker. The
 * drawing he approved is tracks/source/track-16-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bridgeHeight, Track } from '../src/track/track';
import type { BankDef, BridgeDef, SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-16.json');
const START_LINE: P = [215, 300];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;

// The lap, from the start line east in front of the main stand (anticlockwise).
const MAIN = corners([
  [215, 300, 0],
  // The banked turn 1, turn 2, and the banked turn 3 at the top.
  [345, 300, 45.9], [345, 208, 45.9], [205, 208, 32], [205, 70, 39], [125, 70, 38],
  // The S-bend, then straight down over the two jumps and under the bridge.
  [102, 182, 17], [66, 178, 20], [38.8, 385, 36],
  // Round the loop and back over the bridge.
  [-45, 385, 40], [-45, 300, 40],
]);
// The joker goes round the outside of turn 3.
const JOKER_OUT = at(205, 125);
const JOKER_IN = at(114, 123);
const JOKER = corners([[205, 25, 36], [125, 25, 36], [125, 70, 80]]);
// The grid stands on the lap's own straight, between the bridge and the line. It ends 8 m before the line.
const START = [at(106, 300), at(207, 300)];

/** Road heights (m) round the lap. The road under the bridge is at the bottom of a cutting. */
const FLOOR = 0;
const DIP = -2.6;
const HEIGHTS = (
  [
    [215, 300, 0], [320, 300, 0], [320, 208, 1], [205, 180, 3], [165, 70, 4], [116, 115, 3], [90, 180, 1.2], [60, 222, 0], [56, 258, -0.3], [52, 284, DIP], [48, 316, DIP], [41, 358, 0], [0, 385, 0], [-45, 345, 0], [0, 300, 0], [100, 300, 0],
  ] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);
const BRIDGE: BridgeDef = { x: at(50, 0)[0], z: at(0, 300)[1], dirX: 1, dirZ: 0, up: 38, flat: 22, down: 42, base: FLOOR, top: 3 };

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = (() => {
  const line: Corner[] = [[...mainLine[nearest(mainLine, JOKER_OUT)], 0], ...JOKER, [...mainLine[nearest(mainLine, JOKER_IN)], 0]];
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
/** Distance from the nearest road's edge (m). */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));

// --- Heights --------------------------------------------------------------------------

const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
const mainHeight = heightsAlong(mainLine, HEIGHTS, 7);
/** The joker is level with the lap where they meet, and rises to 5 m at its far end. */
const jokerHeight = jokerLine.map((p, i) => {
  const near = nearest(mainLine, p);
  const w = ease((dist(mainLine[near], p) - 8) / 24);
  return mainHeight[near] * (1 - w) + (4.6 + 0.4 * Math.sin((i / jokerLine.length) * Math.PI)) * w;
});
const startHeight = startLine.map(() => FLOOR);

const ground = new GroundFit(FLOOR);
{
  // The stadium floor follows the roads, except the one up on the bridge.
  const onBridge = ([x, z]: P) => Math.abs(z - BRIDGE.z) < 3 && bridgeHeight(BRIDGE, x, z) !== null;
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap((p, i) => (i % 3 || onBridge(p) ? [] : [{ x: p[0], z: p[1], h: Math.max(heights[i], FLOOR), w: 2 }])));
  const land: Sample[] = [];
  const [x0, z0] = at(-130, -90);
  const [x1, z1] = at(430, 470);
  for (let x = x0; x <= x1; x += 12)
    for (let z = z0; z <= z1; z += 12) {
      const n = routes.map(([line, heights]) => ({ i: nearest(line, [x, z]), line, heights })).map((q) => ({ d: dist(q.line[q.i], [x, z]), h: Math.max(FLOOR, q.heights[q.i]) })).reduce((a, b) => (b.d < a.d ? b : a));
      if (n.d > 13) land.push({ x, z, h: FLOOR + (n.h - FLOOR) * (1 - ease((n.d - 14) / 50)), w: 1 });
    }
  ground.add([...land, ...road], 34, 40, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const jumps = ([[59.6, 227], [55.7, 256]] as P[]).map(([x, z]) => {
  const s = sMain(x, z);
  const p = mainPath.sample(s);
  return { s, ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.6, up: 10, down: 20, halfWidth: 9.5, edge: 5 } };
});
const bank = (x: number, z: number, r: number, slope: number, from: number, to: number): BankDef => ({ x: at(x, z)[0], z: at(x, z)[1], r, slope, halfWidth: 9, edge: 5, a0: round((from * Math.PI) / 180), a1: round((to * Math.PI) / 180), fade: 0.35 });
const banks = [bank(299, 254, 46, 0.24, -82, 82), bank(164, 109, 39, 0.2, 228, 338)];

// --- Surfaces -----------------------------------------------------------------------------
const dirtFrom = sMain(212, 190);
const dirtTo = sMain(96, 300);
const surfaces: SurfaceRun[] = [
  { from: 0, to: dirtFrom, type: 'asphalt' },
  { from: dirtFrom, to: dirtTo, type: 'dirt' },
  { from: dirtTo, to: round(mainPath.length), type: 'asphalt' },
];

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
const landmark = (style: string, points: P[], length = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth: 1, points: spots(points) });
const stand = (a: P, b: P, tiers: number, roof = false) => ({ type: 'landmark', style: 'estadio', ...front(a, b), depth: round(tiers * 0.95 + 3), tiers, roof });
/** Cut-paper banners across the road at (x, z), which runs along x or z there. */
const papel = (x: number, z: number, along: 'x' | 'z') => ({ type: 'landmark', style: 'papel-picado', ...(along === 'x' ? front([x, z - 12.5], [x, z + 12.5]) : front([x + 12.5, z], [x - 12.5, z])), depth: 1 });

const T = { t1: sMain(345, 254), t2: sMain(214, 199), t3: sMain(165, 70), t4: sMain(99, 172), t5: sMain(70, 184), loop: sMain(-5, 385), loopEnd: sMain(-33, 312) };
const cross = sMain(50, 285) + 15;
const crossing = new Track({ paths: { main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) }, joker: { closed: false, width: 12, points: control(jokerLine, false) }, start: { closed: false, width: 16, points: control(startLine, false) } }, surfaces: {}, elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps: [], bridge: BRIDGE } } as unknown as TrackDef).crossing!;
const [rampFrom, rampTo] = crossing.over.map(Math.round);
/** Pink, turquoise, yellow, orange: the colours of a Mexican street party. */
const FIESTA = { colours: ['#e0218a', '#f6f1e4', '#12a5a0', '#f6f1e4', '#f7b71d', '#f6f1e4'] };
const TYRES = { colours: ['#e0218a', '#f7b71d', '#12a5a0'], block: 4 };
/** Seats follow the outside of turn 1 in five straight blocks. */
const turnOne = [62, 37, 12, -13, -38].map((a) => {
  const p = (deg: number): P => [299 + Math.cos((deg * Math.PI) / 180) * 71, 254 + Math.sin((deg * Math.PI) / 180) * 71];
  return stand(p(a - 1), p(a - 24), 15);
});

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'mexico', dust: '#c79a6e' },
  { type: 'clouds', count: 7 },
  { type: 'landmark', style: 'volcano', x: 0, z: 0, dirX: -0.5, dirZ: -0.866, length: 2300, depth: 1 },
  // --- The stadium: the main stand, and seats most of the way round
  stand([96, 322], [212, 322], 22, true),
  stand([218, 322], [318, 322], 22, true),
  ...turnOne,
  stand([318, 186], [238, 186], 14),
  stand([226, 152], [226, 62], 13),
  stand([212, 5], [118, 5], 14),
  stand([-67, 306], [-67, 378], 14),
  stand([-36, 405], [34, 405], 13),
  stand([42, 190], [34, 254], 10),
  // --- The pyramid
  { type: 'landmark', style: 'step-pyramid', ...front([75, 67], [75, 156]), depth: 66 },
  // --- Inside: the flag, the big screen, gardens, and the painted skull in the loop
  { type: 'landmark', style: 'mexico-flag', ...front([150, 176], [160, 176]), length: 46, depth: 4 },
  { type: 'landmark', style: 'screen', ...front([196, 268], [174, 268]), depth: 3 },
  { type: 'landmark', style: 'calavera', ...front([-6, 336], [4, 336]), length: 11, depth: 11 },
  landmark('marigolds', [[-20, 330], [-22, 340], [-18, 352], [-6, 358], [6, 356], [14, 346], [14, 332], [2, 326], [138, 170], [142, 182], [154, 188], [166, 184], [168, 172], [112, 262], [124, 266], [136, 262], [230, 250], [244, 246], [258, 252]], 4),
  landmark('agaves', [[88, 214], [94, 226], [90, 238], [100, 246], [106, 232], [118, 216], [126, 228], [134, 212], [178, 214], [186, 226], [176, 236], [240, 258], [252, 262], [266, 256], [270, 244], [150, 130], [162, 138], [172, 128], [84, 64], [90, 50]], 2),
  landmark('cardons', [[98, 236], [112, 226], [130, 220], [182, 216], [248, 254], [262, 248], [158, 130], [168, 136], [84, 52], [-4, 170], [-16, 190], [-8, 214], [8, 236], [-28, 240], [-60, 200], [-90, 260], [-104, 330], [-60, 60], [-40, 20], [20, 20], [270, 110], [300, 130], [330, 90], [280, 60], [390, 160], [410, 200]], 7),
  papel(118, 300, 'x'), papel(166, 300, 'x'), papel(236, 300, 'x'), papel(274, 300, 'x'), papel(205, 150, 'z'),
  { type: 'paddock', x0: at(216, 0)[0], z0: at(0, 360)[1], x1: at(350, 0)[0], z1: at(0, 402)[1] },
  // --- Barriers. The bridge has walls of its own.
  ...both('main', 0, T.t1 - 62, 'concrete', { banners: true, fence: true }),
  ...both('main', rampTo + 2, L, 'concrete', { banners: true, fence: true }),
  barrier('main', T.t1 - 62, T.t1 + 70, 'right', 'tyres', TYRES),
  barrier('main', T.t1 - 62, T.t1 + 70, 'left', 'blocks', FIESTA),
  ...both('main', T.t1 + 70, T.t2 - 24, 'concrete', { banners: true }),
  barrier('main', T.t2 - 24, T.t2 + 26, 'left', 'tyres', TYRES),
  barrier('main', T.t4 - 20, T.t4 + 14, 'left', 'tyres', TYRES),
  barrier('main', T.t5 - 14, T.t5 + 22, 'right', 'tyres', TYRES),
  ...both('main', T.t5 + 22, cross - 13, 'blocks', { ...FIESTA, gap: 2 }),
  ...both('main', cross + 13, T.loop - 54, 'blocks', { ...FIESTA, gap: 2 }),
  barrier('main', T.loop - 54, rampFrom - 2, 'left', 'tyres', TYRES),
  barrier('joker', sJoker(195, 35) - 24, sJoker(135, 35) + 24, 'right', 'tyres', TYRES),
  // --- Spectators standing at the fences
  crowd('main', T.t2 - 26, T.t2 + 30, 'left', 7),
  crowd('main', T.loop - 40, T.loop - 28, 'left', 8),
  crowd('joker', sJoker(195, 35) - 20, sJoker(135, 35) + 20, 'right', 6),
];

const track: TrackDef = {
  id: 'track-16',
  name: 'Mexico',
  notes: "A custom stadium circuit that crosses over itself: Luke's mix of concepts drawn for it (tracks/source/track-16-layout.png). Built by scripts/make-track-16.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: FLOOR, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: jumps.map((j) => j.ridge), banks, bridge: BRIDGE },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 34, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: jumps.map((j, i) => ({ path: 'main', s: j.s, note: `Jump ${i + 1} of 2, on the way down to the underpass` })),
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((dirtTo - dirtFrom) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m, ${ground.bumps.length} bumps, bridge ${crossing.over.map(Math.round)}, under ${crossing.under.map(Math.round)}`);
console.log('turns', T, 'jumps', jumps.map((j) => j.s));
for (const l of scenery as { style?: string; type: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark' || l.style === 'papel-picado' || l.style === 'volcano') continue;
  const len = l.style === 'mexico-flag' ? 4 : l.length;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * len * u - l.dirZ * l.depth * v, l.z + l.dirZ * len * u + l.dirX * l.depth * v]));
  const near = Math.min(...pts.map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1])));
  if (near < 7) console.log(`  ${l.style} at ${round(l.x + START_LINE[0], 0)},${round(l.z + START_LINE[1], 0)}: ${near.toFixed(1)} m from the road`);
}
