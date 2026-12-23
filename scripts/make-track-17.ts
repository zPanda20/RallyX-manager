/**
 * npx tsx scripts/make-track-17.ts
 *
 * Builds tracks/track-17.json: the USA, a custom hillside track with two huge
 * jumps. Luke mixed two concepts: "The Canyon" (a leap over a red rock canyon
 * with the joker on its floor) and "The State Fair" (three jumps down a hill and
 * 14 school buses to clear), then moved the grid to a road of its own below
 * corner 1 and made corner 5 a raised bank like a dirt oval's. The drawing he
 * approved is tracks/source/track-17-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BankDef, SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { arcOf, control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-17.json');
const START_LINE: P = [168, 337.4];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;

// The lap, clockwise, from the finish line west to corner 1.
const MAIN = corners([
  // Corner 1, then the climb through 2, 3 and 4 to the top.
  [58, 345, 40], [50, 250, 60], [8, 182, 45], [45, 95, 42],
  // Over the canyon into the banked corner 5, and back to the banked corner 6.
  [300, 42.5, 26], [316, 98, 26], [135, 150, 27], [124, 206, 28],
  // Down the hill over three jumps, 7, and 8 onto the straight with the buses.
  [310, 257, 60], [366, 239, 33], [382, 324, 38],
]);
// The joker leaves before the canyon, loops down into it and comes back underneath the jump.
const JOKER_OUT = at(90, 86);
const JOKER_IN = at(180, 137);
const JOKER = corners([[128, 78, 24], [111, -14, 34], [190, -30, 34], [220, 126, 20]]);
// The grid's own road, straight up the hill below corner 1.
const START = [at(63.6, 412), at(54.3, 301)];

/** Road heights (m) round the lap, without the jumps. */
const HEIGHTS = (
  [
    [168, 337, 0], [90, 342, 1], [50, 270, 6], [22, 195, 13], [40, 110, 19], [100, 84, 22], [186, 66, 23], [262, 50.5, 22], [306, 70, 23.5], [250, 118, 18],
    [180, 137, 16], [122, 178, 15], [150, 213, 13.5], [300, 254, 3], [362, 250, 1.5], [376, 305, 0.5], [290, 329, 0],
  ] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);

/** Height added to the road, as [metres after the lip, m]. */
type Shape = [number, number][];
const kicker = (h: number): Shape => [[-12, 0], [0, h], [26, 0]];
const JUMPS: { at: P; shape: Shape; note: string }[] = [
  { at: at(186, 66), note: 'The canyon', shape: [[-26, 0], [-12, 1], [0, 3.7], [3, -2.5], [8, -8], [21, -8], [37, -0.2], [46, 0.4], [80, 0]] },
  { at: at(184, 222), note: 'Jump 1 of 3, down the hill', shape: kicker(1.6) },
  { at: at(226, 234), note: 'Jump 2 of 3, down the hill', shape: kicker(1.9) },
  { at: at(268, 245.5), note: 'Jump 3 of 3, down the hill', shape: kicker(1.4) },
  { at: at(277, 330), note: 'The 14 school buses', shape: [[-26, 0], [-12, 0.7], [0, 3.9], [36, 3.4], [72, 0]] },
];
/** Where the joker passes under the jump. */
const CROSSING = at(205, 61.9);
/** 14 buses, side by side. */
const BUSES = 36;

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
const S = Math.floor(startPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
/** Distance from the nearest road's edge (m). */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));

// --- Heights --------------------------------------------------------------------------

const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** Straight lines through the points; 0 outside them unless `hold`. */
const through = (pts: [number, number][], q: number, hold = false) => {
  const k = pts.findIndex((p) => p[0] >= q);
  if (k <= 0) return hold ? pts[k < 0 ? pts.length - 1 : 0][1] : 0;
  const [a, b] = [pts[k - 1], pts[k]];
  return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]);
};
const M = mainLine.length;
const hillHeight = heightsAlong(mainLine, HEIGHTS, 9);
const lips = JUMPS.map((j) => nearest(mainLine, j.at));
const mainHeight = smoothed(
  hillHeight.map((h, i) => h + JUMPS.reduce((sum, j, k) => sum + through(j.shape, ((i - lips[k] + M * 1.5) % M) - M / 2), 0)),
  0.7,
  true,
);
const jokerHeight = (() => {
  const n = jokerLine.length;
  const cross = nearest(jokerLine, CROSSING);
  const floor = mainHeight[nearest(mainLine, CROSSING)];
  const keys: [number, number][] = [];
  // Level with the lap where the two overlap.
  for (let i = 0; i < n; i += 2) {
    const m = nearest(mainLine, jokerLine[i]);
    if ((i < 45 || i > n - 45) && dist(mainLine[m], jokerLine[i]) < 17) keys.push([i, mainHeight[m]]);
  }
  for (const d of [-13, 0, 13]) keys.push([cross + d, floor]);
  for (const [x, z, h] of [[118, 20, 21.5], [113, 0, 20.3], [150, -22, 17.5], [198, 5, 15.3]]) keys.push([nearest(jokerLine, at(x, z)), h]);
  keys.sort((a, b) => a[0] - b[0]);
  return smoothed(jokerLine.map((_, i) => through(keys, i, true)), 4, false);
})();
const startHeight = smoothed(startLine.map((p) => { const m = nearest(mainLine, p); return dist(mainLine[m], p) < 14 ? mainHeight[m] : 1.4; }), 6, false);

/** The land away from the roads: a plateau at the top, the fairground at the bottom. */
const plateau = (z: number) => 1 + 22.5 * (1 - ease((z - at(0, 60)[1]) / 210));
const ground = new GroundFit(8);
{
  const samples: Sample[] = [];
  mainLine.forEach((p, i) => i % 3 === 0 && samples.push({ x: p[0], z: p[1], h: hillHeight[i], w: 2 }));
  startLine.forEach((p, i) => i % 3 === 0 && samples.push({ x: p[0], z: p[1], h: startHeight[i], w: 2 }));
  const [x0, z0] = at(-130, -170);
  const [x1, z1] = at(500, 520);
  for (let x = x0; x <= x1; x += 13)
    for (let z = z0; z <= z1; z += 13) {
      const m = nearest(mainLine, [x, z]);
      const d = dist(mainLine[m], [x, z]);
      const k = ease((d - 14) / 55);
      if (d > 13) samples.push({ x, z, h: hillHeight[m] * (1 - k) + plateau(z) * k, w: 1 });
    }
  ground.add(samples, 36, 43, 0.3);
}
/** Road heights every metre, so the lips of the jumps stay sharp. */
const heights = (line: number[]) => line.map((h) => round(h));
const profiles = { main: heights(mainHeight), joker: heights(jokerHeight), start: heights(startHeight) };
/** Banked corners: two corners of the list that make one hairpin. */
const bank = (i: number, slope: number): BankDef => {
  const [a, b] = [i, i + 1].map((k) => arcOf(MAIN[k - 1], MAIN[k], MAIN[k + 1]));
  const TAU = Math.PI * 2;
  const [first, last] = (((b.apex - a.apex) % TAU) + TAU) % TAU < Math.PI ? [a, b] : [b, a];
  return { x: round((a.centre[0] + b.centre[0]) / 2), z: round((a.centre[1] + b.centre[1]) / 2), r: (MAIN[i][2] + MAIN[i + 1][2]) / 2, slope, halfWidth: 9, edge: 6, a0: round(first.apex - first.span, 3), a1: round(last.apex + last.span, 3), fade: 0.3 };
};
/** Corner 5: 24 degrees, like a dirt oval. */
const banks = [bank(4, 0.45), bank(6, 0.18)];

// --- Surfaces, jumps and grip ------------------------------------------------------------
const dirtFrom = sMain(30, 218);
const dirtTo = sMain(238, 332.4);
const surfaces: SurfaceRun[] = [
  { from: 0, to: dirtFrom, type: 'asphalt' },
  { from: dirtFrom, to: dirtTo, type: 'dirt' },
  { from: dirtTo, to: round(mainPath.length), type: 'asphalt' },
];
const lipS = JUMPS.map((j) => Math.round(mainPath.project(...j.at).s));
const gap = { main: [lipS[0], lipS[0] + 38] as [number, number], joker: [-24, 24].map((d) => Math.round(jokerPath.project(...CROSSING).s + d)) as [number, number] };
const five = [sMain(286, 46), sMain(303, 101)];

// --- Scenery ---------------------------------------------------------------------------------
type Frame = { x: number; z: number; dirX: number; dirZ: number; length: number };
/** A landmark whose front runs from one point to another; its depth goes to the right of that. */
const front = (from: P, to: P): Frame => {
  const [a, b] = [at(...from), at(...to)];
  const [dx, dz] = unit(a, b);
  return { x: a[0], z: a[1], dirX: round(dx, 4), dirZ: round(dz, 4), length: round(dist(a, b), 1) };
};
const landmark = (style: string, points: P[], length: number) => ({ type: 'landmark', style, x: 0, z: 0, dirX: 1, dirZ: 0, length, points: points.map((p) => at(...p)) });
const barrier = (path: string, from: number, to: number, side: 'left' | 'right', style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as const).map((side) => barrier(path, from, to, side, style, more));
const crowd = (path: string, from: number, to: number, side: 'left' | 'right', depth: number) => ({ type: 'crowd', path, from, to, side, depth });
const TYRES = { colours: ['#c62f34', '#f7f1e3', '#24407a'], block: 4 };
const BUS_LIP = lipS[4];
const deckTop = [0, BUSES].map((d) => round(mainHeight[(lips[4] + d) % M] - 0.1)) as P;
/** Buttes on the horizon. */
const horizon = [[-0.9, 900], [-0.6, 1150], [-0.35, 820], [-0.1, 1250], [0.2, 950], [0.45, 1200], [0.75, 880], [1.1, 1300], [1.7, 1000], [2.6, 1200], [3.6, 1100], [4.6, 950]].map(([a, d]): P => [190 + Math.sin(a) * d, 200 - Math.cos(a) * d]);

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'usa', dust: '#bd8359' },
  { type: 'clouds', count: 6 },
  // --- The canyon, and the drop beside the buses
  { type: 'shelf', path: 'joker', from: 34, to: J - 30, level: 28, foot: 2.5, wall: 6, reach: 34, fade: 60 },
  { type: 'shelf', path: 'main', from: BUS_LIP + 1, to: BUS_LIP + BUSES + 1, level: 0, foot: 0, wall: 1, reach: 11, fade: 8, under: true },
  // --- Rock
  landmark('buttes', [[40, -70], [262, -72], [372, 20], [-62, 60], [130, -120]], 40),
  landmark('buttes', horizon, 190),
  // --- 14 school buses under the deck
  { type: 'landmark', style: 'school-buses', ...busFrame(), depth: MAIN_WIDTH, points: [deckTop] },
  // --- The state fair, inside the lap
  { type: 'landmark', style: 'ferris-wheel', ...front([92, 262], [92, 306]), depth: 14 },
  { type: 'landmark', style: 'circus-tent', ...front([182, 304], [138, 304]), depth: 30 },
  { type: 'landmark', style: 'coaster', ...front([330, 294], [214, 294]), depth: 14 },
  { type: 'landmark', style: 'carousel', ...front([114, 262], [126, 262]), length: 12, depth: 12 },
  { type: 'landmark', style: 'fair-stalls', ...front([128, 306], [106, 306]), depth: 4 },
  { type: 'landmark', style: 'fair-stalls', ...front([210, 306], [188, 306]), depth: 4 },
  // --- Stands
  { type: 'landmark', style: 'stand', ...front([184, 354], [268, 354]), tiers: 16, roof: true },
  { type: 'landmark', style: 'bleachers', ...front([276, 354], [356, 354]), tiers: 13 },
  { type: 'landmark', style: 'bleachers', ...front([82, 416], [82, 362]), tiers: 14 },
  { type: 'landmark', style: 'stand', ...front([346, 112], [346, 46]), tiers: 13 },
  landmark('usa-flags', [[176, 356], [272, 372], [362, 350], [110, 372]], 17),
  landmark('usa-flags', [[196, 290]], 36),
  { type: 'paddock', x0: at(186, 0)[0], z0: at(0, 392)[1], x1: at(350, 0)[0], z1: at(0, 432)[1] },
  // --- Barriers
  ...both('main', lipS[0] - 14, lipS[0] + 50, 'none'),
  ...both('main', BUS_LIP - 1, BUS_LIP + BUSES + 2, 'none'),
  ...both('main', BUS_LIP + BUSES + 2, L, 'concrete', { banners: true, fence: true }),
  ...both('main', 0, sMain(100, 341), 'concrete', { banners: true, fence: true }),
  barrier('main', five[0] - 12, five[1] + 12, 'left', 'concrete', { banners: true, fence: true }),
  barrier('main', sMain(66, 240), sMain(28, 205), 'left', 'tyres', TYRES),
  barrier('main', sMain(140, 146), sMain(130, 205), 'left', 'tyres', TYRES),
  ...both('joker', 40, J - 40, 'none'),
  // --- Spectators at the fences
  crowd('main', lipS[1] - 10, lipS[3] + 30, 'right', 7),
  crowd('main', five[0] - 10, five[1] + 10, 'left', 9),
  crowd('main', sMain(66, 300), sMain(66, 300) + 40, 'left', 5),
];
/** The buses' frame: their row runs along the lap from the lip, noses to the left of it (the stands). */
function busFrame(): Frame {
  const [a, b] = [BUS_LIP + 0.6, BUS_LIP + BUSES + 0.4].map((s) => mainPath.pointAt(s, -MAIN_WIDTH / 2) as P);
  const [dx, dz] = unit(a, b);
  return { x: round(a[0]), z: round(a[1]), dirX: round(dx, 4), dirZ: round(dz, 4), length: round(dist(a, b), 1) };
}

const track: TrackDef = {
  id: 'track-17',
  name: 'USA',
  notes: "A custom hillside circuit with a canyon and 14 school buses to jump: Luke's mix of concepts drawn for it (tracks/source/track-17-layout.png). Built by scripts/make-track-17.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: ground.level, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, banks },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 62, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: JUMPS.map((j, i) => ({ path: 'main', s: lipS[i], note: j.note })),
  gap,
  tiltGrip: [{ path: 'main', from: five[0], to: five[1], grip: 1.4 }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]').replace(/\[\s+((?:-?[\d.]+,\s+){20,}-?[\d.]+)\s+\]/g, (_, list: string) => `[${list.replace(/\s+/g, ' ')}]`) + '\n');
console.log(`main ${L} m, ${(((dirtTo - dirtFrom) / mainPath.length) * 100).toFixed(0)}% dirt, joker ${J} m, start road ${S} m, ${ground.bumps.length} bumps, ${round(Math.max(...mainHeight) - Math.min(...mainHeight), 1)} m of height`);
console.log('jumps', lipS, 'gap', gap, 'corner 5', five, 'banks', banks);
for (const l of scenery as unknown as (Frame & { style?: string; type: string; depth?: number; tiers?: number; points?: P[] })[]) {
  if (l.type !== 'landmark' || l.style === 'school-buses') continue;
  const depth = l.depth ?? (l.tiers ?? 5);
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * depth * v, l.z + l.dirZ * l.length * u + l.dirX * depth * v]));
  const near = Math.min(...pts.map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1])));
  if (near < (l.style === 'buttes' ? 45 : 5)) console.log(`  ${l.style} at ${round(l.x + START_LINE[0], 0)},${round(l.z + START_LINE[1], 0)}: ${near.toFixed(1)} m from the road`);
}
