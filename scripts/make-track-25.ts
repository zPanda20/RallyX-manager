/**
 * npx tsx scripts/make-track-25.ts
 *
 * Builds tracks/track-25.json: Skeleton Coast, Namibia. Luke's idea: a flat
 * beach with dunes and a shallow braided river mouth, and a huge beached cargo
 * ship. The lap goes through a hole in the ship's side, round through the
 * dunes, up the dune that buried the stern, along the whole deck and off the
 * bow. The drawing he approved is tracks/source/track-25-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin. The ship lies along U with its bow out
 * to sea; the hull road crosses it along N.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Track } from '../src/track/track';
import type { BridgeDef, SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-25.json');

/** The middle of the ship, where the hull road passes under the deck. */
const C: P = [300, 250];
const U: P = [0.5, -0.866025];
const N: P = [0.866025, 0.5];
/** A place in the ship's own terms: `along` metres towards the bow, `across` metres towards the river mouth. */
const ship = (along: number, across = 0): P => [C[0] + U[0] * along + N[0] * across, C[1] + U[1] * along + N[1] * across];
const START_LINE = ship(0, 128);
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;
/** Stern to bow is 200 m; the deck is this high above the beach. */
const HALF_SHIP = 100;
const DECK = 8;
const KICKER = 1;
const SEA_LEVEL = -1.2;

// The lap, from the line: along the waterline and through the hull, left into the dunes, between two of them,
// the banked bend along a dune, up the stern, the deck, off the bow onto the sandbar and back across the river.
const MAIN = corners([
  [...START_LINE, 0],
  [...ship(0, -150), 44], [118, 395, 60], [...ship(-250), 40],
  [...ship(250), 45], [540, 150, 50], [...ship(0, 215), 30],
]);
// The joker goes round the outside of the dune that the banked bend runs along.
const JOKER_OUT: P = [131, 340];
const JOKER_IN = ship(-172);
const JOKER: Corner[] = corners([[84, 372, 28], [86, 478, 30], [166, 496, 26]]);
// The grid stands on its own spur out of the paddock, and joins the lap 10 m before the line.
const SPUR_END = ship(0, 138);
const SPUR_BACK: P = [N[0] * 0.978 - U[0] * 0.208, N[1] * 0.978 - U[1] * 0.208];
const SPUR: Corner[] = corners([[SPUR_END[0] + SPUR_BACK[0] * 150, SPUR_END[1] + SPUR_BACK[1] * 150, 0], [...ship(0, 150), 80], [...SPUR_END, 0]]);

// Only the span over the hole is a bridge. The rest of the deck is ground at deck height (road heights), so that it can end in a kicker.
const BRIDGE: BridgeDef = { x: at(...C)[0], z: at(...C)[1], dirX: U[0], dirZ: U[1], up: 8, flat: 44, down: 8, base: DECK, top: DECK, plain: true };

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = (() => {
  const out = nearest(mainLine, at(...JOKER_OUT));
  const back = nearest(mainLine, at(...JOKER_IN));
  // It leaves along the lap, so its first metres lie on it.
  const line: Corner[] = [[...mainLine[out], 0], [...mainLine[out + 10], 26], ...JOKER, [...mainLine[back], 0]];
  return eased(resampled(rounded(line, false), false), 2, false);
})();
const startLine = eased(resampled(rounded(SPUR, false), false), 2, false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
const sJoker = (x: number, z: number) => Math.round(jokerPath.project(...at(x, z)).s);
/** Where a point is in the ship's terms: [along, across]. */
const onShip = ([x, z]: P): P => {
  const [dx, dz] = [x + START_LINE[0] - C[0], z + START_LINE[1] - C[1]];
  return [dx * U[0] + dz * U[1], dx * N[0] + dz * N[1]];
};

// --- Heights --------------------------------------------------------------------------

/** Road heights (m above the beach) at places round the lap, as distances along it. */
const S = {
  hull: sMain(...ship(0, 0)),
  dunesIn: sMain(...ship(0, -150)),
  saddle: sMain(140, 300),
  bend: sMain(118, 395),
  bowl: sMain(...ship(-250)),
  rampFoot: sMain(...ship(-170)),
  stern: sMain(...ship(-HALF_SHIP - 4)),
  bow: sMain(...ship(HALF_SHIP)),
  bar: sMain(...ship(250)),
  riverIn: sMain(528, 195),
  riverOut: sMain(503, 290),
  last: sMain(...ship(0, 215)),
};
const through = (pts: [number, number][], q: number) => {
  const k = pts.findIndex((p) => p[0] >= q);
  if (k <= 0) return pts[k < 0 ? pts.length - 1 : 0][1];
  const [a, b] = [pts[k - 1], pts[k]];
  return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]);
};
/** The beach and the dunes, by distance along the lap; soft. */
const LAND: [number, number][] = [
  [0, 0.3], [S.hull, 0.15], [S.hull + 60, 0.4], [S.dunesIn - 20, 1.2], [S.dunesIn + 30, 3], [S.saddle, 5.6], [S.saddle + 45, 4.4], [S.bend, 3.2], [S.bowl - 10, 2.2], [S.rampFoot, 2.2],
  [S.bow + 100, 1], [S.bar, 1], [S.riverIn - 34, 0.9], [S.riverIn - 12, 0.3], [S.riverOut + 12, 0.3], [S.riverOut + 34, 0.6], [S.last, 0.5], [L, 0.3],
];
/** The stern ramp, the deck, the kicker and the landing, by distance from the bow; crisp. */
const SHIP: [number, number][] = [
  [S.rampFoot - S.bow, 2.2], [S.rampFoot - S.bow + 8, 2.5], [S.stern - S.bow - 8, DECK - 0.5], [S.stern - S.bow, DECK],
  [-26, DECK], [-12, DECK + KICKER * 0.25], [0, DECK + KICKER], [3, 2.4], [10, 1.4], [18, 1.9], [36, 3], [96, 1], [100, 1],
];
const soft = smoothed(mainLine.map((_, i) => through(LAND, i)), 9, true);
const mainHeight = smoothed(mainLine.map((_, i) => (i >= S.rampFoot && i <= S.bow + 100 ? through(SHIP, i - S.bow) : soft[i])), 0.7, true).map((h) => round(h, 3));
const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** The joker is level with the lap where they meet, and climbs over the dune's shoulder between. */
const jokerHeight = jokerLine.map((_, i) => {
  const t = i / (jokerLine.length - 1);
  const [a, b] = [mainHeight[nearest(mainLine, jokerLine[0])], mainHeight[nearest(mainLine, jokerLine[jokerLine.length - 1])]];
  return round(a + (b - a) * ease(t) + 1.6 * Math.sin(Math.PI * t) ** 2, 3);
});
const startHeight = startLine.map((_, i) => round(1.2 + (0.3 - 1.2) * ease((i - (startLine.length - 90)) / 80), 3));

/** How far the banked bend leans (m per m; below 0 the right side is higher, for a left-hander). */
const BANK = -0.2;
const mainTilt = smoothed(mainLine.map((_, i) => (i > S.bend - 26 && i < S.bowl + 34 ? BANK : 0)), 10, true).map((t) => round(Math.abs(t) < 0.004 ? 0 : t, 3));

/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 2);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))], 3));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const tilts = { main: profile(mainTilt, true) };

// The land away from the roads: sand that rises gently inland, and the dunes.
const ground = new GroundFit(0.3);
/** A dune: a row of round bumps from a to b, `h` high and `r` wide. */
const dune = (a: P, b: P, r: number, h: number) => {
  const n = Math.max(1, Math.round(dist(a, b) / (r * 0.8)));
  for (let i = 0; i <= n; i++) {
    const [x, z] = at(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n);
    ground.bumps.push({ x, z, r, h: round(h * (0.8 + 0.2 * Math.sin((i / n) * Math.PI)), 2) });
  }
};
// Either side of the run between the dunes.
dune([92, 212], [70, 318], 34, 13);
dune([196, 232], [186, 306], 27, 11);
// The dune the banked bend runs along, between the lap and the joker.
dune([96, 408], [124, 462], 20, 9);
// The one that buried the stern.
dune(ship(-178, -44), ship(-108, -46), 30, 9);
dune(ship(-170, 46), ship(-104, 50), 28, 8);
// Behind the joker and the paddock, and along the back of the beach.
dune([14, 420], [40, 540], 38, 15);
dune([120, 560], [250, 590], 40, 13);
dune([300, 470], [380, 520], 34, 10);
dune([20, 150], [-40, 250], 36, 12);

// --- Surfaces -----------------------------------------------------------------------------
const deckFrom = S.stern;
const surfaces: SurfaceRun[] = [
  { from: 0, to: deckFrom, type: 'dirt' },
  { from: deckFrom, to: S.bow, type: 'asphalt' },
  { from: S.bow, to: round(mainPath.length), type: 'dirt' },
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

/** The shore, west to east with the land on its right: the open beach, the lagoon behind the sandbar, the bar's tip under the bow, and its seaward side. */
const SHORE: P[] = [
  ...[-2600, -900, -500, -300, -200, -120, -60, 0, 60, 120, 170].map((t) => ship(14, t)),
  [468, 300], [488, 232], [506, 172], [470, 112], [440, 100], [418, 100], [402, 124], [384, 150],
  [372, 161], [358, 162], [344, 150], [338, 134], ship(160, -26), ship(215, -30),
  [400, 20], [428, 6], [458, 20], [500, 70], [540, 110], [568, 138], [640, 190], [800, 290], [1500, 700], [3200, 1700],
];
/** The same line `d` metres inland. */
const inland = (line: P[], d: number): P[] =>
  line.map((p, i) => {
    const [tx, tz] = unit(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]);
    return [p[0] - tz * d, p[1] + tx * d];
  });
/** Pale beach sand: from the shore back to the foot of the dunes, with the sandbar, the river flats and the paddock. */
const BEACH: P[] = [...SHORE, [3200, 2300], [1500, 1000], [700, 640], [520, 540], [430, 470], ship(-112, 150), ship(-70, 70), ship(-56, 0), ship(-60, -90), ship(-74, -160), ship(-80, -300), ship(-90, -500), ship(-100, -900), ship(-100, -2600)];
const WET: P[] = [...inland(SHORE, -14), ...inland(SHORE, 11).reverse()];
/** The river: one stream from inland that splits into braids across the sandbar's root and runs out into the lagoon. */
const RIVER: [number, P[]][] = [
  [12, [[820, 760], [770, 590], [722, 440], [682, 332], [622, 270]]],
  [10, [[622, 270], [572, 250], [522, 243], [474, 236]]],
  [8, [[622, 270], [586, 216], [536, 196], [492, 186]]],
  [9, [[682, 332], [602, 318], [546, 297], [502, 287], [472, 264]]],
  [5, [[572, 250], [546, 297]]],
  [5, [[586, 216], [572, 250]]],
];
const spurAt = (back: number): P => [SPUR_END[0] + SPUR_BACK[0] * back, SPUR_END[1] + SPUR_BACK[1] * back];
const spurSide = (back: number, right: number): P => [spurAt(back)[0] - SPUR_BACK[1] * -right, spurAt(back)[1] + SPUR_BACK[0] * -right];
const PADDOCK = { x0: at(540, 0)[0], z0: at(0, 396)[1], x1: at(664, 0)[0], z1: at(0, 470)[1] };

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'namib', loose: 'sand' },
  { type: 'clouds', count: 5 },
  { type: 'coast', shore: spots(SHORE), seaward: U, level: SEA_LEVEL, colour: '#3b8091', shallows: '#93d2cc', shelf: 0.3, surf: spots([-500, -400, -300, -200, -120, -40].map((t) => ship(14, t))) },
  { type: 'ground', points: spots(WET), colour: '#b3a17c' },
  { type: 'ground', points: spots(BEACH), colour: '#e6d6ac' },
  // --- The ship, and the yacht with the VIP lounge out in deep water
  { type: 'landmark', style: 'shipwreck', ...front(ship(-HALF_SHIP, -18), ship(HALF_SHIP, -18)), depth: 36, points: [[DECK, KICKER]] },
  { type: 'landmark', style: 'mega-yacht', ...front([200, 112], [268, 77]), depth: 13, points: [[SEA_LEVEL, 0]] },
  ...RIVER.map(([width, course]) => landmark('river-channel', course, width)),
  // --- The paddock: a big car park behind the start, with the park's gate over the way out to the grid
  { type: 'paddock', ...PADDOCK },
  { type: 'landmark', style: 'car-park', ...front([546, 424], [660, 424]), depth: 44 },
  { type: 'landmark', style: 'skeleton-gate', ...front(spurSide(128, -10), spurSide(128, 10)), depth: 2 },
  { type: 'landmark', style: 'namibia-flags', ...front(spurSide(112, -14), spurSide(40, -14)), depth: 1 },
  { type: 'landmark', style: 'namibia-flags', ...front(ship(150, 15), ship(190, 15)), depth: 1 },
  // --- Fans: the main stand on the beach, both dune crests, the hill beside the stern, and the beach where the cars come out of the hull
  { type: 'landmark', style: 'bleachers', ...front(ship(-17, 34), ship(-17, 112)), depth: 12, tiers: 10 },
  landmark('dune-fans', [[112, 268], [100, 300]], 34),
  landmark('dune-fans', [[190, 262], [188, 292]], 26),
  landmark('dune-fans', [ship(-146, 44), ship(-124, 50)], 26),
  landmark('dune-fans', [ship(-26, -44)], 22),
  landmark('safari-trucks', [[82, 250], [70, 286], [204, 250], ship(-160, 62), ship(-136, 70), ship(-40, -30), [300, 330], [322, 344]]),
  crowd('main', S.bar - 36, S.bar + 30, 'left', 6),
  // --- What lives and lies on that coast
  landmark('seals', [ship(7, -205), ship(5, -250), [430, 17], [552, 132]], 22),
  landmark('flamingos', [[462, 226], [458, 262], [482, 182]], 9, SEA_LEVEL),
  landmark('oryx', [[20, 430], [34, 468], [150, 574], [214, 586], [-22, 204], [334, 492], [316, 506]]),
  landmark('quiver-trees', [[252, 470], [276, 444], [-10, 332], [362, 560], [612, 522], [590, 560], [682, 500], [40, 580]], 5.5),
  landmark('welwitschias', [[232, 318], [262, 354], [330, 402], [362, 432], [300, 372], [424, 502], [456, 522], [22, 352], [560, 500], [600, 480]]),
  { type: 'landmark', style: 'whale-bones', ...front(ship(-8, -236), ship(-3, -220)), depth: 6 },
  { type: 'landmark', style: 'whale-bones', ...front([498, 420], [512, 428]), depth: 6 },
  { type: 'landmark', style: 'old-wreck', ...front(ship(-34, -350), ship(-20, -318)), depth: 9 },
  // --- Barriers: none on the deck, where the ship's own containers line the road, or in the air off the bow
  ...both('main', S.stern - 2, S.bow + 16, 'none'),
];

const track: TrackDef = {
  id: 'track-25',
  name: 'Skeleton Coast',
  notes: "Namibia: Luke's beached cargo ship. The lap goes through a hole in its side, round through the dunes, up the stern, along the deck and off the bow (tracks/source/track-25-layout.png). Built by scripts/make-track-25.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'dirt' }] },
  elevation: { plane: { h0: 0.3, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, tilts, ridges: [], banks: [], bridge: BRIDGE },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 30, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: S.bow, note: 'Off the bow of the ship, onto the sandbar' }],
  fords: [
    // No ford in the hull: spray goes by place, not by level, so cars on the deck above would throw it too.
    { path: 'main', from: S.riverIn - 8, to: S.riverOut + 8 },
  ],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const built = new Track(track);
const crossing = built.crossing!;
console.log(`main ${L} m, ${(((S.bow - deckFrom) / mainPath.length) * 100).toFixed(0)}% steel deck, joker ${J} m (replaces ${built.jokerBypassedLength.toFixed(0)} m), spur ${startPath.length.toFixed(0)} m, ${ground.bumps.length} bumps`);
console.log(`deck over the hole: s ${crossing.over.map(Math.round)}, hull road under it: s ${crossing.under.map(Math.round)}`);
console.log('places', S, 'joker corners', JOKER.map(([x, z]) => sJoker(x + START_LINE[0], z + START_LINE[1])));
void onShip;
