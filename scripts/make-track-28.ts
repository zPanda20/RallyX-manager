/**
 * npx tsx scripts/make-track-28.ts
 *
 * Builds tracks/track-28.json: Tail of the Dragon, at Deals Gap on the line
 * between Tennessee and North Carolina. Luke's pick, "Deals Gap Descent": the
 * lap starts at the bikers' resort on top of the pass, runs along US 129 over
 * the painted state line, drops off the gap through two switchbacks and one
 * long banked bend ("The Wall") to a creek, and climbs home on a dirt logging
 * trail. The joker goes round the far side of the big metal dragon. The drawing
 * he approved is tracks/source/track-28-layout.png.
 *
 * It must not feel like Switzerland (track 11): two switchbacks instead of
 * five, driven downhill, the dirt is the climb, and thick forest hides the next
 * corner.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Track } from '../src/track/track';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-28.json');

const START_LINE: P = [175, 88.3];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;
/** Road heights: the gap, and the creek at the bottom. */
const GAP = 34;
const CREEK = 3.2;

// The lap, clockwise on the drawing: east along US 129, off the edge of the gap, switchback right, switchback left,
// The Wall, the creek, and the logging trail back up.
const SWITCHBACK_1: P = [392, 168];
const SWITCHBACK_2: P = [215, 200];
const MAIN = corners([
  [...START_LINE, 0],
  [330, 80, 45], [...SWITCHBACK_1, 12], [...SWITCHBACK_2, 12],
  [352, 250, 40], [372, 335, 42], [290, 405, 40],
  [120, 400, 35], [52, 332, 30], [122, 262, 28], [50, 188, 30], [50, 95, 35],
]);
// The joker leaves US 129 before the drop, passes behind the dragon, makes its own wide hairpin outside the first
// switchback and joins the road again below it.
const JOKER_OUT: P = [296, 82];
const JOKER_IN: P = [318, 181.5];
const JOKER: Corner[] = corners([[389, 76, 26], [412, 187, 15]]);
const DRAGON: P = [382, 128];
// The grid stands on its own spur out of the paddock, and joins US 129 10 m before the line.
const SPUR: Corner[] = corners([[2, 38, 0], [118, 83.5, 70], [165, 88.8, 0]]);

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = (() => {
  const out = nearest(mainLine, at(...JOKER_OUT));
  const back = nearest(mainLine, at(...JOKER_IN));
  // It leaves and rejoins along the lap, so 8 m at each end lie on it.
  const line: Corner[] = [[...mainLine[out], 0], [...mainLine[out + 8], 40], ...JOKER, [...mainLine[back - 8], 40], [...mainLine[back], 0]];
  return eased(resampled(rounded(line, false), false), 2, false);
})();
const startLine = eased(resampled(rounded(SPUR, false), false), 2, false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);

// --- Heights --------------------------------------------------------------------------

/** Places round the lap, as distances along it. */
const S = {
  stateLine: sMain(238, 85),
  edge: sMain(330, 80),
  first: sMain(385, 166),
  second: sMain(224, 199),
  wallIn: sMain(335, 243),
  wallMid: sMain(366, 335),
  wallOut: sMain(300, 398),
  tarmacEnds: sMain(262, 404),
  ford: sMain(196, 402),
  foot: sMain(124, 398),
  ess1: sMain(60, 332),
  jump: sMain(92, 292),
  ess2: sMain(116, 262),
  shame: sMain(56, 190),
  tarmacAgain: sMain(50, 152),
  last: sMain(58, 104),
};
const through = (pts: [number, number][], q: number) => {
  const k = pts.findIndex((p) => p[0] >= q);
  if (k <= 0) return pts[k < 0 ? pts.length - 1 : 0][1];
  const [a, b] = [pts[k - 1], pts[k]];
  return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]);
};
const HEIGHTS: [number, number][] = [
  [0, GAP], [S.stateLine, GAP], [S.edge, GAP - 0.6], [S.first - 30, 30.5], [S.first, 27.5], [(S.first + S.second) / 2, 22.5], [S.second, 18.5],
  [S.wallIn, 12.5], [S.wallMid, 7.5], [S.wallOut, 4.6], [S.tarmacEnds, 3.9], [S.ford - 12, CREEK + 0.3], [S.ford, CREEK], [S.ford + 12, CREEK + 0.3], [S.foot, 4.2],
  [S.ess1, 10.5], [S.jump, 15.5], [S.ess2, 19], [S.shame, 29], [S.tarmacAgain, 32.6], [S.last, GAP - 0.2], [L, GAP],
];
const mainHeight = smoothed(mainLine.map((_, i) => through(HEIGHTS, i)), 9, true).map((h) => round(h, 3));
const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** The joker is level with the lap where they meet and falls evenly between, staying up on the gap as long as the dragon stands beside it. */
const jokerHeight = jokerLine.map((_, i) => {
  const t = i / (jokerLine.length - 1);
  const [a, b] = [mainHeight[nearest(mainLine, jokerLine[0])], mainHeight[nearest(mainLine, jokerLine[jokerLine.length - 1])]];
  return round(a + (b - a) * ease((t - 0.3) / 0.7), 3);
});
const startHeight = startLine.map(() => GAP);

/** The Wall leans 16% (9 degrees) into the hill; above 0 the left side is higher, for a right-hander. */
const BANK = 0.16;
const mainTilt = smoothed(mainLine.map((_, i) => (i > S.wallIn + 8 && i < S.wallOut - 6 ? BANK : 0)), 10, true).map((t) => round(Math.abs(t) < 0.004 ? 0 : t, 3));

const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 3);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))], 3));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const tilts = { main: profile(mainTilt, true) };

// The land away from the roads: the gap is a saddle on a ridge that runs west to east, with the Smokies rising behind
// it; the ground falls south to the creek and climbs again beyond.
const ground = new GroundFit(0);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap(([x, z], i) => (i % 3 ? [] : [{ x, z, h: heights[i], w: 2 }])));
  const nearestRoad = (x: number, z: number) =>
    routes.map(([line, heights]) => ({ i: nearest(line, [x, z]), line, heights })).map((n) => ({ d: dist(n.line[n.i], [x, z]), h: n.heights[n.i] })).reduce((a, b) => (b.d < a.d ? b : a));
  /** The hillside in the drawing's own metres. */
  const open = (mx: number, mz: number) => {
    const fall = ease((mz - 90) / 320);
    let h = GAP - (GAP - CREEK + 0.6) * fall;
    // The east side, under the switchbacks, is the steeper one.
    h -= 6 * ease((mx - 230) / 120) * Math.sin(Math.PI * Math.max(0, Math.min(1, (mz - 110) / 290)));
    if (mz < 60) h += (60 - mz) * 0.16;
    if (mz > 432) h += (mz - 432) * 0.22;
    if (mx < 10) h += (10 - mx) * 0.14;
    if (mx > 440) h += (mx - 440) * 0.1;
    return h;
  };
  const land: Sample[] = [];
  for (let mx = -200; mx <= 640; mx += 24)
    for (let mz = -160; mz <= 640; mz += 24) {
      const [x, z] = at(mx, mz);
      const n = nearestRoad(x, z);
      if (n.d < 13) continue;
      land.push({ x, z, h: n.h + (open(mx, mz) - n.h) * ease((n.d - 12) / 26), w: 1 });
    }
  ground.add([...land, ...road], 30, 36, 0.3);
}

// The crest jump on the climb: a ridge across the logging trail.
const jump = (() => {
  const p = mainPath.sample(S.jump);
  return { x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.9, up: 9, down: 20, halfWidth: 8.5, edge: 6 };
})();

// --- Surfaces -----------------------------------------------------------------------------
const surfaces: SurfaceRun[] = [
  { from: 0, to: S.tarmacEnds, type: 'asphalt' },
  { from: S.tarmacEnds, to: S.tarmacAgain, type: 'dirt' },
  { from: S.tarmacAgain, to: round(mainPath.length), type: 'asphalt' },
];

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const landmark = (style: string, points: P[], length = 1, depth = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth, points: spots(points) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });

/** The creek along the foot of the hill, west to east, with the level of its water at each point. */
const CREEK_COURSE: P[] = [[-120, 452], [-30, 440], [60, 418], [130, 404], [196, 402], [240, 424], [320, 434], [420, 412], [520, 430], [640, 420]];
const creekLevels = CREEK_COURSE.map((_, i) => round(CREEK + 0.05 + (4 - i) * 0.07, 2));

/** US 129 is a public road: its yellow centre line, from the gap down to where the tarmac ends and again from the Tree of Shame. */
const centreLine = (from: number, to: number) => ({ type: 'landmark', style: 'road-lines', x: mainLine[from][0], z: mainLine[from][1], dirX: 1, dirZ: 0, length: 1, depth: 1, points: mainLine.slice(from, to).filter((_, i) => i % 3 === 0) });

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'smoky' },
  { type: 'clouds', count: 8 },
  { type: 'river', points: spots(CREEK_COURSE), levels: creekLevels, width: 9 },
  // --- The gap: the paddock car park behind the grid, the resort inside the first corner, the state line
  { type: 'paddock', x0: at(8, 0)[0], z0: at(0, -34)[1], x1: at(132, 0)[0], z1: at(0, 26)[1] },
  { type: 'landmark', style: 'car-park', ...front([14, -30], [126, -30]), depth: 30 },
  { type: 'ground', points: spots([[103, 119], [199, 113], [202, 160], [106, 166]]), colour: '#9a9488' },
  { type: 'landmark', style: 'biker-resort', ...front([106, 122], [196, 116]), depth: 62 },
  { type: 'landmark', style: 'state-line', ...front([238, 74], [238.6, 97]), depth: 2 },
  { type: 'landmark', style: 'metal-dragon', ...front([DRAGON[0] - 9, DRAGON[1] + 6], [DRAGON[0] + 9, DRAGON[1] - 6]), depth: 14 },
  { type: 'landmark', style: 'tree-of-shame', ...front([24, 196], [30, 196]), depth: 6 },
  { ...landmark('usa-flags', [[150, 72], [176, 71], [202, 70], [228, 69]], 9) },
  { type: 'landmark', style: 'dragon-arch', ...front([38, 40], [32, 57]), depth: 1 },
  landmark('motorbikes', [[112, 112], [124, 111], [136, 110], [148, 109], [160, 109], [172, 108], [184, 107], [356, 118], [362, 126], [36, 214], [40, 222]]),
  centreLine(4, S.tarmacEnds - 4),
  centreLine(S.tarmacAgain + 4, mainLine.length - 30),
  // --- Fans
  { type: 'landmark', style: 'bleachers', ...front([262, 102], [204, 105]), depth: 12, tiers: 10 },
  { type: 'landmark', style: 'bleachers', ...front([330, 214], [272, 222]), depth: 9, tiers: 7 },
  { type: 'landmark', style: 'bleachers', ...front([402, 302], [398, 356]), depth: 10, tiers: 8 },
  crowd('main', S.first - 34, S.first + 30, 'left', 8),
  crowd('main', S.second - 30, S.second + 30, 'right', 8),
  crowd('main', S.ford - 30, S.ford + 26, 'right', 7),
  crowd('main', S.jump - 16, S.jump + 44, 'left', 7),
  crowd('main', S.shame - 20, S.shame + 30, 'left', 6),
  crowd('joker', 60, J - 70, 'left', 7),
  // --- Barriers: steel rails on the public road, tyres round the outside of the switchbacks, logs' worth of concrete on the trail
  ...both('main', 0, S.first - 26, 'armco'),
  ...both('start', 0, Math.floor(startPath.length), 'concrete', { banners: true }),
  barrier('main', S.first - 26, S.first + 26, 'left', 'tyres', { colours: ['red', 'white'], block: 4 }),
  barrier('main', S.first - 26, S.first + 26, 'right', 'armco'),
  ...both('main', S.first + 26, S.second - 26, 'armco'),
  barrier('main', S.second - 26, S.second + 26, 'right', 'tyres', { colours: ['#f3bd12', '#25272b'], block: 4 }),
  barrier('main', S.second - 26, S.second + 26, 'left', 'armco'),
  ...both('main', S.second + 26, S.tarmacEnds, 'armco'),
  ...both('main', S.tarmacAgain, L, 'armco'),
  ...both('joker', 0, J, 'armco'),
];

const track: TrackDef = {
  id: 'track-28',
  name: 'Tail of the Dragon',
  notes: "Deals Gap, on the line between Tennessee and North Carolina: US 129 over the gap, two switchbacks and a banked bend down to the creek, and a dirt logging trail back up; the joker goes round the big metal dragon (tracks/source/track-28-layout.png). Built by scripts/make-track-28.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'asphalt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: 0, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, tilts, ridges: [jump], banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 30, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: S.jump, note: 'The crest on the logging trail' }],
  fords: [{ path: 'main', from: S.ford - 9, to: S.ford + 9 }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const built = new Track(track);
console.log(`main ${L} m, ${(((S.tarmacAgain - S.tarmacEnds) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m (replaces ${built.jokerBypassedLength.toFixed(0)} m), spur ${startPath.length.toFixed(0)} m, ${ground.bumps.length} bumps`);
console.log('places', S);
