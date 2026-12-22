/**
 * npx tsx scripts/make-track-15.ts
 *
 * Builds tracks/track-15.json: Iceland, a custom track in black volcanic sand.
 * Luke circled the best parts of three concepts (a banked bowl inside a volcano
 * with the joker on its rim, a big geyser, a glacier with a river to ford) and
 * picked "The ice volcano" from three ways of joining them. The drawing is
 * tracks/source/track-15-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-15.json');
const START_LINE: P = [190, 295];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;
/** The middle of the crater, the lap's radius round it and the joker's up on the rim. */
const CRATER: P = [110, 60];
const BOWL = 90;
const RIM = 110;

// The lap, from the start line west along the straight (clockwise).
const MAIN = corners([
  [190, 295, 0],
  // Turn 1, up over the jump, and round the inside of the crater.
  [20, 295, 36], [20, -30, BOWL], [200, -30, BOWL],
  // Down through the river, and round the geyser.
  [200, 142, 28], [112, 154, 28], [112, 220, 28], [285, 235, 29.7], [285, 295, 29.7],
]);
// The joker climbs to the rim, crosses the ice at the top and drops back in.
const JOKER_OUT = at(20, 122);
const JOKER_IN = at(200, 112);
const JOKER = corners([[0, 74, 60], [0, CRATER[1] - RIM, RIM], [220, CRATER[1] - RIM, RIM], [220, 72, 60]]);
// The grid straight. It ends 8 m before the line: a car has to be on the lap when it crosses it.
const START = [at(342, 295), at(198, 295)];

/** The plain, the rim of the crater, and the glacier's foot. */
const PLAIN = 3;
const RIM_HEIGHT = 15.5;
/** Road heights (m) round the lap. The ford is at 0. */
const HEIGHTS = (
  [
    [190, 295, 3], [70, 295, 3], [20, 235, 4], [20, 170, 6.5], [20, 95, 9.5], [50, -8, 10], [110, -30, 10], [170, -8, 10], [200, 80, 8.5], [190, 138, 4.5], [140, 150, 1.4],
    [112, 172, 0], [112, 204, 0], [180, 226, 1], [280, 250, 2], [262, 295, 3],
  ] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);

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

// --- Heights --------------------------------------------------------------------------

const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
const mainHeight = heightsAlong(mainLine, HEIGHTS, 11);
/** The joker goes with the lap until the two roads are apart, and is up on the rim by the time it is 20 m out. */
const jokerHeight = smoothed(
  jokerLine.map((p, i) => {
    const near = nearest(mainLine, p);
    const apart = dist(mainLine[near], p);
    const climb = ease(Math.min(i, jokerLine.length - 1 - i) / 135);
    const own = mainHeight[near] + (RIM_HEIGHT - mainHeight[near]) * climb;
    return mainHeight[near] + (own - mainHeight[near]) * ease((apart - 7) / 11);
  }),
  7,
  false,
);
const startHeight = startLine.map(() => PLAIN);

const ground = new GroundFit(PLAIN);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap(([x, z], i) => (i % 3 ? [] : [{ x, z, h: heights[i], w: 2 }])));
  const nearestRoad = (x: number, z: number) =>
    routes.map(([line, heights]) => ({ i: nearest(line, [x, z]), line, heights })).map((n) => ({ d: dist(n.line[n.i], [x, z]), h: n.heights[n.i] })).reduce((a, b) => (b.d < a.d ? b : a));
  const [cx, cz] = at(...CRATER);
  /** The land away from the roads: the plain, the crater's outer slope, and its floor dropping to the hot lake. */
  const open = (x: number, z: number) => {
    const d = Math.hypot(x - cx, z - cz);
    // The south side has long since fallen in: that is where the road goes in and out.
    const round = 1 - ease((z - at(0, 95)[1]) / 45);
    if (d < BOWL) return z < at(0, 120)[1] ? -0.5 + 9.5 * ease((d - 44) / 34) : PLAIN;
    return PLAIN + (RIM_HEIGHT + 5 - PLAIN) * round * (1 - ease((d - RIM - 22) / 60));
  };
  const land: Sample[] = [];
  const [x0, z0] = at(-170, -170);
  const [x1, z1] = at(460, 420);
  for (let x = x0; x <= x1; x += 10)
    for (let z = z0; z <= z1; z += 10) {
      const n = nearestRoad(x, z);
      if (n.d < 13) continue;
      land.push({ x, z, h: n.h + (open(x, z) - n.h) * ease((n.d - 12) / 20), w: 1 });
    }
  ground.add([...land, ...road], 34, 40, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const jumpAt = mainPath.sample(sMain(20, 196));
const jump = { x: round(jumpAt.x), z: round(jumpAt.z), dirX: round(jumpAt.tx, 3), dirZ: round(jumpAt.tz, 3), h: 0.7, up: 10, down: 24, halfWidth: 9.5, edge: 5 };
const bank = { x: at(...CRATER)[0], z: at(...CRATER)[1], r: BOWL, slope: 0.24, halfWidth: 8, edge: 3.5, a0: -Math.PI, a1: 0, fade: 0.3 };
/** The joker's own bank, round the same middle, up on the rim. */
const rimBank = { ...bank, r: RIM, slope: 0.28, halfWidth: 6, edge: 3 };

// --- Surfaces -----------------------------------------------------------------------------
const gravelFrom = sMain(31, 285);
const gravelTo = sMain(255, 295);
const surfaces: SurfaceRun[] = [
  { from: 0, to: gravelFrom, type: 'asphalt' },
  { from: gravelFrom, to: gravelTo, type: 'dirt' },
  { from: gravelTo, to: round(mainPath.length), type: 'asphalt' },
];
/** The ice at the top of the rim, this many metres either side of its northernmost point. */
const ICE = 85;
/** Where the road is carved through the glacier, this far either side of the same point. */
const CUT = 68;
const top = sJoker(CRATER[0], CRATER[1] - RIM);
/** The spot on the lap beside this one on the joker. */
const nearMain = (s: number) => Math.round(mainPath.project(...jokerPath.pointAt(s, 0)).s);
const ford = sMain(112, 187);

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
/** Things standing at spots of their own; `length` is their size where they come in sizes. */
const landmark = (style: string, points: P[], length = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth: 1, points: spots(points) });
const vents = (list: [number, number, number][]) => list.map(([x, z, h]) => [...at(x, z), h]);

const T = { t1: sMain(31, 285), t2: sMain(110, -30), t3: sMain(192, 135), t4: sMain(120, 158), t5: sMain(120, 212), t6: sMain(285, 264) };
/** Blue, white and red, the colours of Iceland's flag. */
const ICELAND = { colours: ['#1c5fa8', '#f4f6f7', '#d3273e', '#f4f6f7'], block: 4 };
/** Ice blue and white, up on the rim. */
const FROST = { colours: ['#9fd0e4', '#f4f8fa'] };

/** Where the glacier has come over the rim: it ends at the edge of the lap, and the joker runs through it. */
const TONGUE = Array.from({ length: 9 }, (_, k): P => {
  const a = ((-90 + (k - 4) * 11) * Math.PI) / 180;
  return [CRATER[0] + 101 * Math.cos(a), CRATER[1] + 101 * Math.sin(a)];
});
/** The front of the glacier: down past the crater on both sides, and over its rim at the top. */
const EDGE: P[] = [[-420, 40], [-250, 62], [-150, 30], [-95, 36], [-58, 18], [-36, -14], [-16, -36], [12, -30], ...TONGUE, [208, -30], [234, -34], [254, -8], [272, 28], [292, 44], [312, 40], [345, 22], [400, 34], [470, 10], [560, 40], [700, 20]];

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'iceland', dust: '#6f6a64' },
  { type: 'clouds', count: 16 },
  // --- Ice and water
  { type: 'glacier', edge: spots(EDGE), foot: 9, height: 62, cut: { path: 'joker', from: top - CUT, to: top + CUT, outside: 'left', arches: [top - 46, top + 4, top + 50] } },
  { type: 'pool', x: at(110, 60)[0], z: at(110, 60)[1], rx: 42, rz: 27, level: 0.2, colour: '#7ccfcb', shore: '#d9c79a' },
  { type: 'pool', x: at(66, 187)[0], z: at(66, 187)[1], rx: 24, rz: 27, level: 0.1, colour: '#5f9fb8', shore: '#6b6f70', bergs: 7 },
  { type: 'river', points: spots([[302, 30], [298, 72], [288, 112], [262, 148], [228, 172], [190, 181], [150, 184], [112, 187], [78, 187]]), levels: [8.5, 4.6, 3.1, 1.9, 0.9, 0.45, 0.26, 0.24, 0.12], width: 11 },
  { type: 'steam', vents: vents([[92, 52, 18], [124, 70, 22], [112, 48, 16], [138, 54, 14], [82, 68, 14], [150, 108, 12], [214, 262, 10], [160, 262, 12], [170, 252, 10], [-30, 200, 16], [-44, 232, 14], [330, 150, 18], [352, 176, 14], [330, 215, 12]]), geysers: vents([[245, 265, 21]]) },
  // The crater's rock, rust-red all the way round and down its outside.
  { type: 'ground', points: Array.from({ length: 48 }, (_, k): P => at(CRATER[0] + Math.cos((k / 48) * Math.PI * 2) * (158 + 9 * Math.sin(k * 1.3)), Math.min(150 + 5 * Math.sin(k * 2), CRATER[1] + Math.sin((k / 48) * Math.PI * 2) * (158 + 9 * Math.sin(k * 1.3))))), colour: '#63392d' },
  landmark('geyser', [[245, 265]]),
  landmark('basalt-columns', [[60, 222], [48, 226], [150, 205], [160, 209], [240, 126], [250, 120], [262, 176]], 7),
  landmark('basalt-columns', [[-70, 150], [-84, 160], [-62, 164], [372, 110], [386, 104], [380, 122]], 15),
  // --- People and buildings
  { type: 'landmark', style: 'stand', ...front([62, 309], [182, 309]), tiers: 14, depth: 16 },
  { type: 'landmark', style: 'iceland-flags', ...front([70, 282], [130, 282]), depth: 1 },
  { type: 'landmark', style: 'iceland-flags', ...front([-14, 262], [-14, 214]), depth: 1 },
  { type: 'landmark', style: 'screen', ...front([172, 279], [150, 279]), depth: 3 },
  { type: 'landmark', style: 'turf-houses', ...front([-70, 268], [-70, 296]), depth: 9 },
  { type: 'landmark', style: 'turf-houses', ...front([356, 232], [342, 254]), depth: 9 },
  { type: 'landmark', style: 'black-church', ...front([-62, 232], [-48, 224]), depth: 7 },
  landmark('ponies', [[-40, 176], [-46, 181], [-37, 186], [-52, 172], [-58, 190], [336, 190], [343, 184], [349, 196], [360, 202], [330, 176]]),
  { type: 'paddock', x0: at(200, 0)[0], z0: at(0, 322)[1], x1: at(350, 0)[0], z1: at(0, 368)[1] },
  // --- Barriers: Iceland's colours round the bends, frost colours on the rim, none in the river
  ...both('main', 0, T.t1 - 30, 'concrete', { banners: true, fence: true }),
  ...both('main', gravelTo, L, 'concrete', { banners: true }),
  ...both('start', 0, Math.floor(startPath.length), 'concrete', { banners: true }),
  barrier('main', T.t1 - 30, T.t1 + 32, 'left', 'tyres', ICELAND),
  barrier('main', T.t3 - 22, T.t3 + 22, 'left', 'tyres', ICELAND),
  barrier('main', T.t4 - 22, ford - 12, 'right', 'tyres', ICELAND),
  barrier('main', ford + 12, T.t5 + 24, 'right', 'tyres', ICELAND),
  barrier('main', T.t6 - 42, T.t6 + 40, 'left', 'tyres', ICELAND),
  ...both('main', ford - 12, ford + 12, 'none'),
  ...both('joker', 62, top - CUT, 'blocks', FROST),
  ...both('joker', top - CUT, top + CUT, 'none'),
  ...both('joker', top + CUT, J - 62, 'blocks', FROST),
  // The ice ledge stands between the two roads there.
  barrier('main', nearMain(top - CUT), nearMain(top + CUT), 'left', 'none'),
  // --- Spectators
  crowd('main', T.t1 - 26, T.t1 + 34, 'left', 9),
  crowd('main', T.t1 + 62, T.t1 + 128, 'left', 8),
  crowd('main', T.t3 - 26, T.t3 + 30, 'left', 9),
  crowd('main', T.t5 + 22, T.t5 + 118, 'left', 7),
  crowd('main', T.t6 - 40, T.t6 + 20, 'left', 9),
  crowd('main', T.t6 - 110, T.t6 - 52, 'right', 6),
  crowd('joker', 66, top - ICE - 22, 'left', 7),
  crowd('joker', top + ICE + 22, J - 66, 'left', 7),
];

const track: TrackDef = {
  id: 'track-15',
  name: 'Iceland',
  notes: "A custom circuit in Iceland: Luke's mix of a volcano, a geyser and a glacier (tracks/source/track-15-layout.png). Built by scripts/make-track-15.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: {
    main: surfaces,
    joker: [
      { from: 0, to: top - ICE, type: 'dirt' },
      { from: top - ICE, to: top + ICE, type: 'ice' },
      { from: top + ICE, to: round(jokerPath.length), type: 'dirt' },
    ],
    start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }],
  },
  elevation: { plane: { h0: PLAIN, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: [jump], banks: [bank, rimBank] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 70, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [{ path: 'main', s: sMain(20, 196), note: 'Jump on the way up to the crater' }],
  fords: [{ path: 'main', from: ford - 7, to: ford + 7 }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((gravelTo - gravelFrom) / mainPath.length) * 100).toFixed(0)}% gravel, joker ${J} m with ${ICE * 2} m of ice, ${ground.bumps.length} bumps`);
console.log('turns', T, 'jump', sMain(20, 196), 'ford', ford);
