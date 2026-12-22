/**
 * npx tsx scripts/make-track-14.ts
 *
 * Builds tracks/track-14.json: India, a custom track in the Rajasthan desert.
 * Luke mixed three concepts: "The Fort Gates" as the base, with its three gates
 * sunk into the pit of "The Stepwell" and the four jumps of "The Dunes" on the
 * way home. The drawing he approved is tracks/source/track-14-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-14.json');
const START_LINE: P = [80, 320];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;

// The lap, from the start line east along the straight (anticlockwise).
const MAIN = corners([
  [80, 320, 0],
  // Turn 1, then down into the stepwell, round the pool and up to the fort.
  [300, 320, 40], [300, 245, 26], [215, 245, 28], [215, 150, 28], [300, 150, 26],
  // Through the fort, out of its west gate and round to the dunes.
  [300, 55, 32], [93, 55, 26], [93, -29, 26], [8, -29, 36], [8, 320, 36],
]);
// The joker carries straight on into the courtyard and swings back to the lap before the west gate.
const JOKER_OUT = at(300, 118);
const JOKER_IN = at(165, 55);
const JOKER = corners([[300, 21, 30], [232, 21, 30], [205, 55, 34]]);
// The grid straight. It ends 8 m before the line: a car has to be on the lap when it crosses it.
const START = [at(-70, 320), at(72, 320)];

/** The desert floor, and the hill the fort stands on. */
const DESERT = 10;
const FORT = 26;
const FORT_HILL = { x0: 128, z0: -58, x1: 334, z1: 78 };
/** Road heights (m) round the lap. The bottom of the stepwell is at 0. */
const HEIGHTS = (
  [
    [80, 320, 10], [265, 320, 10], [300, 285, 8.5], [258, 245, 4], [215, 215, 0], [215, 180, 0], [258, 150, 6.5], [300, 115, 15.5], [290, 60, 24], [200, 55, 26], [110, 55, 25],
    [93, 10, 23], [50, -29, 21], [8, 20, 19.5], [8, 110, 16.5], [8, 180, 14], [8, 250, 11.2], [8, 282, 10], [40, 319, 10],
  ] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);
/** The four dune jumps, down the west side. */
const DUNES = [42, 110, 179, 247];

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = (() => {
  const out = nearest(mainLine, JOKER_OUT);
  const back = nearest(mainLine, JOKER_IN);
  const line: Corner[] = [[...mainLine[out], 0], ...JOKER, [...mainLine[back], 0]];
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
/** The joker climbs with the lap to the courtyard, then is level with it. */
const jokerHeight = jokerLine.map((p, i) => {
  const near = nearest(mainLine, p);
  const own = mainHeight[nearest(mainLine, jokerLine[0])] + (FORT - mainHeight[nearest(mainLine, jokerLine[0])]) * ease(i / 75);
  const w = Math.max(0, Math.min(1, (dist(mainLine[near], p) - 9) / 12));
  return mainHeight[near] * (1 - w) + own * w;
});
const startHeight = startLine.map(() => DESERT);

const ground = new GroundFit(DESERT);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  // The land passes close to the roads; the road profiles below do the rest.
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap(([x, z], i) => (i % 3 ? [] : [{ x, z, h: heights[i], w: 2 }])));
  const nearestRoad = (x: number, z: number) =>
    routes.map(([line, heights]) => ({ i: nearest(line, [x, z]), line, heights })).map((n) => ({ d: dist(n.line[n.i], [x, z]), h: n.heights[n.i] })).reduce((a, b) => (b.d < a.d ? b : a));
  const [hx0, hz0] = at(FORT_HILL.x0, FORT_HILL.z0);
  const [hx1, hz1] = at(FORT_HILL.x1, FORT_HILL.z1);
  /** The land away from the roads: a level desert, and the steep hill under the fort. */
  const open = (x: number, z: number) => {
    const d = Math.hypot(Math.max(hx0 - x, 0, x - hx1), Math.max(hz0 - z, 0, z - hz1));
    return DESERT + (FORT - DESERT) * (1 - ease((d - 4) / 38));
  };
  const land: Sample[] = [];
  const [x0, z0] = at(-120, -170);
  const [x1, z1] = at(450, 430);
  for (let x = x0; x <= x1; x += 10)
    for (let z = z0; z <= z1; z += 10) {
      const n = nearestRoad(x, z);
      if (n.d < 13) continue;
      land.push({ x, z, h: n.h + (open(x, z) - n.h) * ease((n.d - 14) / 24), w: 1 });
    }
  ground.add([...land, ...road], 34, 40, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const jumps = DUNES.map((z) => {
  const s = sMain(8, z);
  const p = mainPath.sample(s);
  return { s, ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.65, up: 12, down: 26, halfWidth: 9.5, edge: 5 } };
});

// --- Surfaces -----------------------------------------------------------------------------
const dirtFrom = sMain(215, 55);
const dirtTo = sMain(40, 320);
const surfaces: SurfaceRun[] = [
  { from: 0, to: dirtFrom, type: 'asphalt' },
  { from: dirtFrom, to: dirtTo, type: 'dirt' },
  { from: dirtTo, to: round(mainPath.length), type: 'asphalt' },
];
/** Where the joker comes back onto the lap it is dirt, like the lap there. */
const jokerDirt = (() => {
  let s = J;
  while (mainPath.project(...jokerPath.pointAt(s)).dist < (MAIN_WIDTH + JOKER_WIDTH) / 2) s--;
  return s;
})();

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
/** A gate across the road at (x, z), which runs along `along` there. */
const gate = (x: number, z: number, along: 'x' | 'z') => ({ type: 'landmark', style: 'fort-gate', ...(along === 'x' ? front([x, z - 13], [x, z + 13]) : front([x + 13, z], [x - 13, z])), depth: 5 });

const T = { t1: sMain(288, 308), t2: sMain(292, 253), t3: sMain(223, 237), t4: sMain(223, 158), t5: sMain(292, 142), t6: sMain(291, 64), t7: sMain(101, 47), t8: sMain(85, -21), t9: sMain(19, -18), t10: sMain(19, 309) };
/** Saffron, white and green, the colours of India's flag. */
const INDIA = { colours: ['#f08a24', '#f6f1e4', '#2c8a4b'], block: 4 };
/** Festival colours. */
const FESTIVAL = { colours: ['#d8327a', '#f6f1e4', '#f2b41f', '#f6f1e4', '#1f9aa8', '#f6f1e4'] };

/** The pit of the stepwell, on whole 5 m so the terrain can step down exactly at its edge. */
const PIT = { x0: 150, z0: -155, x1: 255, z1: -90 };

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'rajasthan', dust: '#dcc08f' },
  { type: 'clouds', count: 6 },
  // --- The start straight
  { type: 'landmark', style: 'stand', ...front([112, 334], [272, 334]), tiers: 14, depth: 16 },
  { type: 'landmark', style: 'festival-flags', ...front([90, 304], [250, 304]), depth: 1 },
  { type: 'landmark', style: 'screen', ...front([196, 292], [176, 292]), depth: 3 },
  { type: 'paddock', x0: at(-70, 0)[0], z0: at(0, 346)[1], x1: at(90, 0)[0], z1: at(0, 392)[1] },
  landmark('elephants', [[60, 303], [70, 303]]),
  // --- The stepwell: the pool and its steps inside the bend, seats cut into the walls round the outside, a gate at each stage
  { type: 'pit', ...PIT, level: -9 },
  { type: 'ground', points: spots([[196, 126], [348, 126], [348, 268], [196, 268]]), colour: '#d8ab84' },
  { type: 'landmark', style: 'stepwell', x: PIT.x0, z: PIT.z0, dirX: 1, dirZ: 0, length: PIT.x1 - PIT.x0, depth: PIT.z1 - PIT.z0 },
  { type: 'landmark', style: 'step-seats', ...front([201, 166], [201, 230]), tiers: 7, depth: 14 },
  { type: 'landmark', style: 'step-seats', ...front([212, 259], [260, 259]), tiers: 5, depth: 10 },
  { type: 'landmark', style: 'step-seats', ...front([260, 136], [212, 136]), tiers: 6, depth: 12 },
  gate(258, 245, 'x'), gate(215, 198, 'z'), gate(258, 150, 'x'),
  // --- The fort: walls round the courtyard, a gate where the road goes in and out, the palace along the back
  { type: 'landmark', style: 'fort-palace', ...front([326, -12], [130, -12]), depth: 40 },
  landmark('fort-wall', [[314, 83], [336, 82], [334, 30], [328, -20]], 7),
  landmark('fort-wall', [[286, 84], [262, 86], [190, 85], [122, 81], [122, 69]], 7),
  landmark('fort-wall', [[122, 41], [122, 8], [128, -20]], 7),
  gate(300, 83, 'z'), gate(122, 55, 'x'),
  landmark('elephants', [[280, 38], [280, 32]]),
  { type: 'landmark', style: 'festival-flags', ...front([145, 38], [195, 34]), depth: 1 },
  // --- The dunes
  landmark('dunes', [[-42, 20], [-48, 118], [-40, 205], [62, 78], [96, 150], [58, 232], [140, 128], [140, 215]], 44),
  landmark('dunes', [[-110, 60], [-120, 170], [-105, 280], [-70, -70], [40, -100], [430, 60], [420, 200], [400, 330], [330, 420], [180, 440]], 74),
  landmark('dunes', [[-210, 10], [-230, 210], [-190, 380], [-120, -170], [100, -210], [300, -200], [520, -40], [540, 180], [500, 400], [260, 540], [20, 530]], 120),
  landmark('camels', [[52, 122], [57, 128], [61, 136], [66, 143], [-66, 88], [-70, 95], [-62, 160], [-64, 168], [118, 262], [126, 268], [360, 290], [368, 296], [374, 304]]),
  { type: 'landmark', style: 'shamianas', ...front([-18, 206], [-18, 90]), depth: 8 },
  { type: 'landmark', style: 'shamianas', ...front([40, 160], [40, 220]), depth: 8 },
  { type: 'landmark', style: 'shamianas', ...front([330, 284], [330, 326]), depth: 8 },
  { type: 'landmark', style: 'festival-flags', ...front([27, 60], [27, 270]), depth: 1 },
  { type: 'palms', points: spots([[352, 150], [358, 162], [350, 180], [362, 196], [352, 214], [360, 232], [344, 246], [180, 180], [176, 200], [182, 222], [178, 240], [100, 285], [108, 292]]) },
  // --- Barriers: India's colours round the bends, festival colours down the dunes
  ...both('main', 0, T.t1 - 30, 'concrete', { banners: true, fence: true }),
  ...both('main', dirtTo, L, 'concrete', { banners: true }),
  ...both('start', 0, Math.floor(startPath.length), 'concrete', { banners: true }),
  barrier('main', T.t1 - 30, T.t1 + 36, 'right', 'tyres', INDIA),
  barrier('main', T.t3 - 24, T.t3 + 24, 'left', 'tyres', INDIA),
  barrier('main', T.t5 - 22, T.t5 + 22, 'right', 'tyres', INDIA),
  barrier('main', T.t7 - 22, T.t7 + 22, 'left', 'tyres', INDIA),
  barrier('main', T.t8 - 22, T.t8 + 22, 'right', 'tyres', INDIA),
  barrier('main', T.t9 - 32, T.t9 + 32, 'right', 'tyres', INDIA),
  ...both('main', T.t9 + 32, T.t10 - 34, 'blocks', FESTIVAL),
  barrier('main', T.t10 - 34, dirtTo, 'right', 'tyres', INDIA),
  barrier('joker', sJoker(291, 30) - 26, sJoker(241, 30) + 22, 'right', 'tyres', INDIA),
  // --- Spectators
  crowd('main', T.t1 - 28, T.t1 + 34, 'right', 10),
  crowd('main', T.t7 + 24, T.t8 + 26, 'right', 8),
  crowd('main', T.t9 - 30, T.t9 + 34, 'right', 10),
  crowd('main', jumps[0].s - 22, jumps[3].s + 34, 'right', 7),
  crowd('main', jumps[1].s - 10, jumps[2].s + 40, 'left', 7),
  crowd('main', T.t10 - 30, T.t10 + 6, 'right', 8),
  crowd('joker', sJoker(291, 30) - 10, sJoker(241, 30) + 14, 'right', 8),
  crowd('main', sMain(250, 55), sMain(140, 55), 'left', 8),
];

const track: TrackDef = {
  id: 'track-14',
  name: 'India',
  notes: "A custom desert circuit in Rajasthan: Luke's mix of three concepts drawn for it (tracks/source/track-14-layout.png). Built by scripts/make-track-14.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: {
    main: surfaces,
    joker: [{ from: 0, to: jokerDirt, type: 'asphalt' }, { from: jokerDirt, to: round(jokerPath.length), type: 'dirt' }],
    start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }],
  },
  elevation: { plane: { h0: DESERT, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: jumps.map((j) => j.ridge), banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 70, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: jumps.map((j, i) => ({ path: 'main', s: j.s, note: `Dune jump ${i + 1} of 4` })),
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((dirtTo - dirtFrom) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m (dirt from ${jokerDirt}), ${ground.bumps.length} bumps`);
console.log('turns', T, 'jumps', jumps.map((j) => j.s));
