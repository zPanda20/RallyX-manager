/**
 * npx tsx scripts/make-track-13.ts
 *
 * Builds tracks/track-13.json: Australia, a custom track in the red centre.
 * Luke mixed three concepts: "The Rock" as the base, the elbow, the hairpin and
 * the dry creek of "Boomerang", and the roadhouse joker of "Road Train". The
 * drawing he approved is tracks/source/track-13-layout.png; he then asked for
 * the creek to run further and for Aboriginal-themed grandstands. After racing
 * it he had the joker moved: it rejoined at 98 km/h among cars doing 147. The
 * new one, tracks/source/track-13-joker.png, skips the jump through the creek.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-13.json');
const START_LINE: P = [0, 340];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 20;
const JOKER_WIDTH = 13;

// The lap, from the start line along the highway (anticlockwise).
const MAIN = corners([[0, 340, 0], [303, 340, 45], [372, 398, 18], [404, 366, 18], [340, 296, 45], [318, 190, 170], [172, -78, 72], [15, 130, 260], [-80, 340, 17]]);
// The joker leaves on the outside after turn 3 and drops into the creek beside the jump. It
// comes back at the lap's own speed going into the elbow, where the racing line is on the inside.
const JOKER_OUT_S = 535;
const JOKER_IN_S = 870;
const JOKER = corners([[357, 165, 50], [354, 110, 22], [308, 94, 34], [284, 60, 30]]);
/** Road heights along the joker, by the share of it driven. Outside these it follows the lap beside it. */
const JOKER_HEIGHTS: [number, number][] = [[0.2, 5], [0.4, 3], [0.47, 0.7], [0.62, 0.7], [0.7, 2.9], [0.8, 3.6]];
// The grid straight. It ends 8 m before the line: a car has to be on the lap when it crosses it.
const START = [at(-150, 340), at(-8, 340)];

/** The plain, and road heights (m) round the lap. */
const PLAIN = 3;
const CREEK_BED = 0.6;
const HEIGHTS = (
  [
    [0, 340, 3], [285, 340, 3], [388, 382, 3], [345, 290, 4], [318, 215, 5.8], [290, 150, 4.7], [278, 115, 3.4], [268, 98, CREEK_BED], [260, 83, CREEK_BED], [240, 45, 3],
    [172, -16, 6.4], [90, 30, 5], [30, 118, 3.6], [-40, 262, 3], [-75, 330, 3],
  ] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);

/** The dry creek: out of a gully at the back of the rock, round its foot, under the lap and off across the desert. */
const CREEK: P[] = spots([
  [132, 34], [160, 24], [186, 30], [206, 52], [224, 80], [246, 92], [264, 90.5], [300, 97], [345, 110], [392, 130], [432, 160], [470, 190], [520, 204], [566, 196], [612, 210], [650, 250], [672, 300], [716, 336], [776, 346], [834, 376], [880, 430],
]);
const CREEK_WIDTH = 22;
const ROCK: P[] = spots([[168, 42], [200, 88], [238, 150], [268, 212], [284, 298], [268, 311], [190, 313], [60, 310], [36, 268], [58, 206], [84, 150], [92, 98], [130, 56]]);

// --- Plan ---------------------------------------------------------------------------

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerLine = (() => {
  // It leaves and comes back side by side with the lap, `lateral` m to the right of its middle.
  const beside = (s: number, lateral: number, r: number): Corner => [...mainPath.pointAt(s, lateral), r];
  const line: Corner[] = [beside(JOKER_OUT_S, 0, 0), beside(585, 17, 60), ...JOKER, beside(827, 16, 60), beside(JOKER_IN_S, 0, 0)];
  return eased(resampled(rounded(line, false), false), 2, false);
})();
const startLine = resampled(START, false);

const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
const sJoker = (x: number, z: number) => Math.round(jokerPath.project(...at(x, z)).s);
/** Metres to the nearest road's edge, for placing scenery (drawing coordinates). */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));

// --- Heights --------------------------------------------------------------------------

const mainHeight = heightsAlong(mainLine, HEIGHTS, 7);
const jokerHeight = smoothed(
  jokerLine.map((p, i) => {
    const t = i / (jokerLine.length - 1);
    const k = JOKER_HEIGHTS.findIndex(([share]) => share >= t);
    if (k <= 0) return mainHeight[nearest(mainLine, p)];
    const [[t0, h0], [t1, h1]] = [JOKER_HEIGHTS[k - 1], JOKER_HEIGHTS[k]];
    return h0 + ((h1 - h0) * (t - t0)) / (t1 - t0);
  }),
  6,
  false,
);
const startHeight = startLine.map(() => PLAIN);
const ground = new GroundFit(PLAIN);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const land: Sample[] = [];
  const [x0, z0] = at(-240, -120);
  const [x1, z1] = at(500, 480);
  for (let x = x0; x <= x1; x += 12)
    for (let z = z0; z <= z1; z += 12) {
      const n = routes.map(([line, heights]) => ({ line, heights, i: nearest(line, [x, z]) })).map((r) => ({ d: dist(r.line[r.i], [x, z]), h: r.heights[r.i] })).reduce((a, b) => (b.d < a.d ? b : a));
      // The plain eases up to a road that runs higher, and stays level where the road dips into the creek.
      const t = Math.max(0, Math.min(1, (n.d - 12) / 55));
      land.push({ x, z, h: PLAIN + Math.max(0, n.h - PLAIN) * (1 - t * t * (3 - 2 * t)), w: 1 });
    }
  ground.add(land, 48, 58, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };
const jump = (() => {
  const s = sMain(280, 120);
  const p = mainPath.sample(s);
  return { s, ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.65, up: 10, down: 24, halfWidth: 11.5, edge: 5 } };
})();

// --- Surfaces -----------------------------------------------------------------------------
const dirtFrom = sMain(285, 338);
const dirtTo = sMain(-30, 340);
const surfaces: SurfaceRun[] = [
  { from: 0, to: dirtFrom, type: 'asphalt' },
  { from: dirtFrom, to: dirtTo, type: 'dirt' },
  { from: dirtTo, to: round(mainPath.length), type: 'asphalt' },
];

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
/** A landmark whose front runs from a to b; it faces left of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
const landmark = (style: string, points: P[], length = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth: 1, points: spots(points) });
/** A steady pseudo-random number, 0 to 1. */
const r = (i: number, k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;

/** A stand on the outside of a stretch of the lap, `gap` m back from the road's edge. */
const standBeside = (s0: number, s1: number, gap: number, tiers: number) => {
  // The outside is on the right here, and a landmark's depth goes to the right of its front.
  const [a, b] = [mainPath.pointAt(s0, MAIN_WIDTH / 2 + gap), mainPath.pointAt(s1, MAIN_WIDTH / 2 + gap)];
  return { type: 'landmark', style: 'painted-stand', x: round(a[0]), z: round(a[1]), dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)), depth: tiers + 3, tiers };
};
const T = { t1: sMain(303, 343), t2: sMain(388, 384), t3: sMain(346, 302), t4: sMain(172, -16), t5: sMain(-70, 332) };
/** Ochre, cream and dark red. */
const OCHRES = { colours: ['#d9882f', '#f3e4c6', '#8e2f1c'], block: 4 };

/** Ghost gums along both banks of the creek. */
const gums: P[] = CREEK.slice(1).flatMap(([x1, z1], i) => {
  const [x0, z0] = CREEK[i];
  const [ux, uz] = unit([x0, z0], [x1, z1]);
  const n = Math.max(1, Math.round(dist([x0, z0], [x1, z1]) / 24));
  return Array.from({ length: n }, (_, k) => [-1, 1].map((side): P => {
    const t = (k + r(i * 9 + k, side + 2)) / n;
    const out = side * (CREEK_WIDTH / 2 + 4 + r(i * 9 + k, side + 5) * 9);
    return [x0 + (x1 - x0) * t - uz * out + START_LINE[0], z0 + (z1 - z0) * t + ux * out + START_LINE[1]];
  })).flat();
}).filter(([x, z]) => clear(x, z) > 9 && !insideRock(x, z)).map(([x, z]) => [round(x, 1), round(z, 1)]);
function insideRock(x: number, z: number) {
  const [px, pz] = at(x, z);
  return ROCK.reduce((odd, [xi, zi], i) => {
    const [xj, zj] = ROCK[(i + ROCK.length - 1) % ROCK.length];
    return zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi ? !odd : odd;
  }, false);
}
/** Rounded domes on the horizon. */
const dome = (bearing: number, distance: number, size: number, height: number) => {
  const [cx, cz] = [Math.sin(bearing) * distance + 150, -Math.cos(bearing) * distance - 150];
  return { type: 'monolith', far: true, colour: '#b4614a', height, outline: Array.from({ length: 9 }, (_, k): P => [round(cx + Math.cos((k / 9) * 6.283) * size * (0.8 + r(k, distance) * 0.35), 0), round(cz + Math.sin((k / 9) * 6.283) * size * (0.7 + r(k, distance + 3) * 0.3), 0)]) };
};

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'outback', dust: '#c9764a' },
  { type: 'clouds', count: 7 },
  { type: 'monolith', outline: ROCK, height: 38 },
  ...([[-0.62, 1750, 210, 190], [-0.45, 1900, 170, 240], [-0.3, 1780, 150, 150], [-0.18, 1950, 130, 120], [1.2, 2100, 330, 130]] as [number, number, number, number][]).map((d) => dome(...d)),
  { type: 'creek', points: CREEK, width: CREEK_WIDTH, level: CREEK_BED },
  // The highway carries on across the desert at both ends of the start straight.
  { type: 'circuit', id: 'highway-west', points: [at(-152, 340), at(-300, 340), at(-460, 332), at(-640, 312)], width: 11, runoff: 0 },
  { type: 'circuit', id: 'highway-east', points: [at(425, 330), at(520, 322), at(640, 318), at(800, 326)], width: 11, runoff: 0 },
  // --- The highway: painted stands on the outside, with the rock behind the cars
  standBeside(26, 98, 8, 13),
  standBeside(112, 184, 8, 13),
  { type: 'landmark', style: 'australia-flags', ...front([30, 324.5], [260, 324.5]), depth: 1 },
  { type: 'landmark', style: 'screen', ...front([232, 361], [252, 361]), depth: 3 },
  // --- The hairpin and the elbow have one each
  { type: 'landmark', style: 'painted-stand', ...front([400, 417], [424, 378]), depth: 13, tiers: 10 },
  standBeside(T.t4 - 28, T.t4 + 28, 14, 11),
  { type: 'paddock', x0: at(-150, 0)[0], z0: at(0, 366)[1], x1: at(-30, 0)[0], z1: at(0, 412)[1] },
  { type: 'landmark', style: 'road-train', ...front([-250, 351], [-200, 351]), depth: 3 },
  // --- The roadhouse, between the jump and the joker
  { type: 'landmark', style: 'roadhouse', ...front([327.2, 159.9], [316.3, 138.5]), depth: 11 },
  { type: 'landmark', style: 'roadhouse-sign', ...front([333, 198], [339, 199.2]), depth: 1 },
  { type: 'landmark', style: 'windmill', x: at(388, 170)[0], z: at(388, 170)[1], dirX: 0.6, dirZ: -0.8, length: 14, depth: 3 },
  landmark('ghost-gums', gums, 13),
  landmark('ghost-gums', [[-62, 176], [-38, 150], [-70, 96], [-48, 70], [-20, 112], [20, 40], [368, 250], [380, 205], [300, 20], [430, 330], [-110, 300], [-120, 250]], 14),
  landmark('kangaroos', [[-104, 206], [-109, 214], [-98, 217], [-114, 203], [440, 250], [447, 258], [452, 246], [330, 40], [337, 34], [60, -58], [68, -64], [55, -68]]),
  // --- Barriers
  ...both('main', 0, dirtFrom, 'concrete', { banners: true, fence: true }),
  ...both('main', dirtTo, L, 'concrete', { banners: true }),
  ...both('start', 0, Math.floor(startPath.length), 'concrete', { banners: true }),
  barrier('main', T.t2 - 46, T.t2 + 48, 'right', 'tyres', OCHRES),
  barrier('main', JOKER_IN_S + 2, T.t4 + 95, 'right', 'tyres', OCHRES),
  barrier('main', T.t5 - 40, dirtTo, 'right', 'tyres', OCHRES),
  barrier('joker', sJoker(356, 150), sJoker(310, 94), 'right', 'tyres', OCHRES),
  barrier('joker', sJoker(290, 70) - 12, sJoker(290, 70) + 16, 'left', 'tyres', OCHRES),
  // --- Spectators on the banks
  crowd('main', T.t1 - 10, T.t1 + 38, 'right', 9),
  crowd('main', T.t2 + 52, T.t2 + 96, 'right', 9),
  crowd('main', T.t5 - 80, T.t5 - 22, 'right', 9),
  crowd('joker', sJoker(357, 165) - 30, sJoker(355, 135), 'right', 9),
  crowd('joker', sJoker(308, 94) + 8, sJoker(284, 60), 'right', 9),
];

const track: TrackDef = {
  id: 'track-13',
  name: 'Australia',
  notes: "A custom outback circuit: Luke's mix of three concepts drawn for it (tracks/source/track-13-layout.png), with the joker moved to the creek (track-13-joker.png). Built by scripts/make-track-13.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: PLAIN, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: [jump.ridge], banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 70, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: jump.s, note: 'The jump into the dry creek' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((dirtTo - dirtFrom) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m, ${ground.bumps.length} bumps`);
console.log('turns', T, 'jump', jump.s, 'gums', gums.length);
console.log('rock to road (m):', Math.min(...resampled(ROCK, true, 3).map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1]))).toFixed(1));
for (const l of scenery as { style?: string; type: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark') continue;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * l.depth * v, l.z + l.dirZ * l.length * u + l.dirX * l.depth * v]));
  console.log(`  ${l.style}: ${Math.min(...pts.map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1]))).toFixed(1)} m from the road`);
}
