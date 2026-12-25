/**
 * npx tsx scripts/make-track-18.ts
 *
 * Builds tracks/track-18.json: Brazil, a custom night race. Luke mixed three
 * concepts into one lap: a carnival avenue with the shed its floats are built
 * in, a climb through a painted hill town with two jumps on the way back down,
 * and a bridge below a waterfall with the joker running behind the water. The
 * grid stands on its own road behind turn 11, and turns 9 and 10 fall away to
 * the outside. The drawing Luke approved is tracks/source/track-18-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash2 } from '../src/sim/rng';
import { bankHeight } from '../src/track/track';
import type { BankDef, SurfaceRun, SurfaceType, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { arcOf, control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-18.json');
const START_LINE: P = [165, 322];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 15;
const JOKER_WIDTH = 12;

// The lap, from the start line east along the avenue (anticlockwise).
const MAIN = corners([
  [165, 322, 0],
  // Turn 1, and turn 2 at the far end of the float workshop.
  [388, 309, 19], [390, 268, 19], [312, 252, 19],
  // Up through the town, over the top (turn 5) and straight down to turn 6.
  [316, 208, 20], [366, 186, 20], [380, 112, 38], [330, 60, 23], [165, 235, 15],
  // Down to the bridge and round behind it.
  [126, 131, 20], [4, 117, 24], [8, 180, 24],
  // Off camber: turn 9 (two arcs) and turn 10, then turn 11 back onto the avenue.
  [56, 194, 21], [54, 238, 21], [12, 252, 24], [24, 330, 24],
]);
const OFF_CAMBER = [[12, 13], [14]];
const CAMBER = 0.13;
/** Share of the usual grip left in the off-camber turns. */
const CAMBER_GRIP = 0.85;
// The joker swings out behind the falls.
/** Where it leaves and rejoins the lap, on the drawing. */
const JOKER_AT: P[] = [[110, 129], [14, 118]];
const [JOKER_OUT, JOKER_IN] = JOKER_AT.map((p) => at(...p));
const JOKER = corners([[92, 80, 26], [38, 74, 26]]);
// The avenue, extended behind turn 11: only the grid uses it. It ends 8 m before the line.
const START = [at(-48, 334.4), at(157, 322.5)];

/** Road heights (m) round the lap: 7 on the avenue, 29 at the top of the town, 0 on the bridge. */
const HEIGHTS = (
  [
    [165, 322, 7], [330, 312, 8], [390, 288, 8.5], [350, 260, 11], [319, 238, 15], [348, 199, 19], [380, 148, 24], [350, 80, 28.8], [312.9, 78.2, 29.2],
    [288.8, 103.7, 29], [280.6, 112.4, 28.8], [273.7, 119.7, 27.5], [249.7, 145.2, 22], [235.3, 160.5, 20], [223.7, 172.8, 19], [216.8, 180.1, 17.9], [192.8, 205.6, 12], [177.7, 221.6, 9.5],
    [146, 185, 6], [122, 140, 1], [90, 127, 0], [25, 120, 0], [6, 150, 1], [35, 187, 4], [55, 216, 6.5], [33, 244, 7.5], [18, 290, 7], [60, 328, 7],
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
const sStart = (x: number, z: number) => Math.round(startPath.project(...at(x, z)).s);
/** Distance from the nearest road's edge (m). */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));

// --- Heights --------------------------------------------------------------------------

const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
const mainHeight = heightsAlong(mainLine, HEIGHTS, 5);
/** A side road is level with the lap where they meet, and `own` high away from it. */
const beside = (line: P[], own: (i: number) => number, sigma: number) =>
  smoothed(
    line.map((p, i) => {
      const n = nearest(mainLine, p);
      const w = Math.max(0, Math.min(1, (dist(mainLine[n], p) - 9) / 14));
      return mainHeight[n] * (1 - w) + own(i) * w;
    }),
    sigma,
    false,
  );
const [jokerFrom, jokerTo] = [JOKER_OUT, JOKER_IN].map((p) => mainHeight[nearest(mainLine, p)]);
const jokerHeight = beside(jokerLine, (i) => jokerFrom + ((jokerTo - jokerFrom) * i) / jokerLine.length, 5);
const startHeight = beside(startLine, () => mainHeight[0], 4);

const ground = new GroundFit(6);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap((p, i) => (i % 5 ? [] : [{ x: p[0], z: p[1], h: heights[i], w: 2 }])));
  /** The land away from the roads: the hill goes on rising behind the town, and the gorge lies low. */
  const wild = (x: number, z: number) => 6 + 40 * Math.exp(-(((x - 470) / 110) ** 2) - ((z - 40) / 130) ** 2) - 6 * Math.exp(-(((x - 60) / 90) ** 2) - ((z - 120) / 60) ** 2);
  const land: Sample[] = [];
  for (let x = -170; x <= 580; x += 16)
    for (let z = -170; z <= 460; z += 16) {
      const p = at(x, z);
      const d = clear(x, z);
      if (d < 6) continue;
      // Between the roads: all of them, the nearest ones most.
      let [sum, weight] = [0, 0];
      for (const s of road) {
        const w = 1 / (dist([s.x, s.z], p) ** 3 + 1);
        sum += w * s.h;
        weight += w;
      }
      const out = ease((d - 18) / 55);
      land.push({ ...{ x: p[0], z: p[1] }, h: (sum / weight) * (1 - out) + wild(x, z) * out, w: 1 });
    }
  ground.add([...land, ...road], 42, 48, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };

// The road already drops away after each jump, so all they need is a small lip to throw the cars off it.
const jumps = ([[280.6, 112.4], [223.7, 172.8]] as P[]).map(([x, z]) => {
  const s = mainPath.project(...at(x, z)).s;
  const p = mainPath.sample(s);
  return { s: round(s), ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 4), dirZ: round(p.tz, 4), h: 0.6, up: 9, down: 16, halfWidth: 8.5, edge: 5 } };
});

/** One tilted bend for each group of corners, centred on the road that runs round them. */
const banks: BankDef[] = OFF_CAMBER.map((group) => {
  const arcs = group.map((i) => arcOf(MAIN[i - 1], MAIN[i], MAIN[i + 1]));
  const x = arcs.reduce((v, a) => v + a.centre[0], 0) / arcs.length;
  const z = arcs.reduce((v, a) => v + a.centre[1], 0) / arcs.length;
  const ends = arcs.flatMap((a) => [a.apex - a.span * 1.05, a.apex + a.span * 1.05]);
  const [a0, a1] = [Math.min(...ends), Math.max(...ends)];
  const on = mainLine.filter((p) => {
    const u = (((Math.atan2(p[1] - z, p[0] - x) - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return u < a1 - a0 && dist(p, [x, z]) < 45;
  });
  return { x: round(x), z: round(z), r: round(on.reduce((v, p) => v + dist(p, [x, z]), 0) / on.length), slope: -CAMBER, halfWidth: 10.5, edge: 6, a0: round(a0, 3), a1: round(a1, 3), fade: 0.3 };
});
/** Where each of them tilts the road by more than half its slope. */
const tiltGrip = banks.map((b) => {
  const on = Array.from({ length: L }, (_, s) => s).filter((s) => {
    const [l, r] = [-5, 5].map((o) => bankHeight(b, ...(mainPath.pointAt(s, o) as P)));
    return Math.abs(r - l) / 10 > CAMBER / 2;
  });
  return { path: 'main' as const, from: on[0], to: on[on.length - 1], grip: CAMBER_GRIP };
});

// --- Surfaces -----------------------------------------------------------------------------

const dirtRuns = ([[[335, 257], [345, 75]], [[152, 200], [17, 285]]] as [P, P][]).map(([a, b]) => [sMain(...a), sMain(...b)]);
const surfaces: SurfaceRun[] = [];
{
  let from = 0;
  for (const [a, b] of dirtRuns) {
    surfaces.push({ from, to: a, type: 'asphalt' }, { from: a, to: b, type: 'dirt' });
    from = b;
  }
  surfaces.push({ from, to: round(mainPath.length), type: 'asphalt' });
}

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
const landmark = (style: string, points: P[], length = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth: 1, points: spots(points) });
/** A point on the drawing at distance s along a route, `lat` m to its right. */
const on = (path: TrackPath, s: number, lat = 0): P => {
  const [x, z] = path.pointAt(((s % path.length) + path.length) % path.length, lat);
  return [round(x + START_LINE[0]), round(z + START_LINE[1])];
};
/** The avenue as a straight line, for things that stand along it: x on the drawing, `off` m to its south. */
const avenue = (x: number, off: number): P => [x, 322 - (x - 165) * 0.0583 + off];
/** A landmark across the lap at s, `width` m from side to side. */
const across = (s: number, width: number) => front(on(mainPath, s, -width / 2), on(mainPath, s, width / 2));

const STAND_GAP = 15.5; // from the middle of the avenue to the front of a stand
const stand = (x0: number, x1: number, side: 'south' | 'north', tiers: number) => {
  const run = side === 'south' ? front(avenue(x0, STAND_GAP), avenue(x1, STAND_GAP)) : front(avenue(x1, -STAND_GAP), avenue(x0, -STAND_GAP));
  return { type: 'landmark', style: 'samba-stand', ...run, depth: round(2.6 + tiers * 0.9 + 2), tiers };
};

const shed = { from: sMain(371, 263.5), to: sMain(330, 255) };
const SHED_DEPTH = 40;
const workshop = { type: 'landmark', style: 'float-workshop', ...front(on(mainPath, shed.from, -SHED_DEPTH / 2), on(mainPath, shed.from + 1, -SHED_DEPTH / 2)), length: shed.to - shed.from, depth: SHED_DEPTH };
{
  // The lap bends a little inside it, so the shed stands along the chord.
  const [a, b] = [on(mainPath, shed.from), on(mainPath, shed.to)];
  const [ux, uz] = unit(a, b);
  const c: P = [a[0] + (uz * SHED_DEPTH) / 2, a[1] - (ux * SHED_DEPTH) / 2];
  Object.assign(workshop, front(c, [c[0] + b[0] - a[0], c[1] + b[1] - a[1]]));
}

const archS = sMain(374, 152);
const FALLS = { lip: { x0: 47, x1: 83, z: 86.6, under: 11.5 }, top: 20.5, pool: -1.3 };
const jump1 = jumps[0].s;
const T = { t1: sMain(388, 300), t2: sMain(315, 245), t3: sMain(320, 208), t4: sMain(376, 118), t5: sMain(330, 72), t6: sMain(170, 224), t7: sMain(126, 137), t8: sMain(12, 122), t9: sMain(54, 214), t10: sMain(20, 256), t11: sMain(30, 325) };
/** The painted steps run down beside the descent, on the side away from the town. */
const steps = [jump1 - 26, jump1 + 20, jump1 + 66].map((s) => on(mainPath, s, 17));

// Houses: a jittered lattice over the hill, kept clear of the roads and of everything else that stands there.
const houses: P[] = [];
{
  const taken: { p: P; r: number }[] = [
    ...steps.map((p) => ({ p, r: 9 })),
    ...[-22, -14, 14, 22].map((o) => ({ p: on(mainPath, archS, o), r: 8 })),
    ...[0, 0.5, 1].flatMap((f) => [-14, 14].map((o) => ({ p: on(mainPath, shed.from + (shed.to - shed.from) * f, o), r: 15 }))),
  ];
  const zones: [number, number, number, number, number][] = [
    [386, 20, 476, 246, 0.86], // up behind the climb
    [262, 112, 366, 240, 0.9], // between the climb and the descent
    [282, -44, 460, 52, 0.8], // over the top
    [204, 44, 262, 120, 0.4], // a few across the descent
    [196, 214, 258, 250, 0.75], // the foot of the hill
  ];
  for (const [n, [x0, z0, x1, z1, share]] of zones.entries())
    for (let x = x0, i = 0; x <= x1; x += 10.6, i++)
      for (let z = z0, j = 0; z <= z1; z += 10.6, j++) {
        const p: P = [round(x + (hash2(i + n * 40, j) - 0.5) * 3.4 + (j % 2) * 3, 1), round(z + (hash2(i, j + n * 40 + 7) - 0.5) * 3.4, 1)];
        const d = clear(...p);
        if (d < 11.5 || d > 78 || hash2(i + n * 40, j + 90) > share) continue;
        if (taken.some((t) => dist(t.p, p) < t.r) || houses.some((h) => dist(h, p) < 9.6)) continue;
        houses.push(p);
      }
}

// Jungle: round the falls and the bends beyond them, inside the lap, and on both sides of the grid.
const jungle: P[] = [];
{
  const zones: [number, number, number, number, number][] = [
    [-46, 62, 0, 322, 0.62],
    [16, 150, 128, 200, 0.6],
    [70, 180, 150, 300, 0.42],
    [112, 60, 250, 176, 0.5],
    [-20, 200, 46, 236, 0.6],
    [396, 250, 470, 350, 0.45],
    [-60, 350, 60, 400, 0.4],
  ];
  const water = (x: number, z: number) => Math.min(Math.hypot((x - 65) / 36, (z - 105) / 24), Math.hypot((x - 69) / 39, (z - 142) / 26)) < 1;
  for (const [n, [x0, z0, x1, z1, share]] of zones.entries())
    for (let x = x0, i = 0; x <= x1; x += 8.5, i++)
      for (let z = z0, j = 0; z <= z1; z += 8.5, j++) {
        const p: P = [round(x + (hash2(i + n * 50, j + 500) - 0.5) * 6, 1), round(z + (hash2(i + n * 50, j + 600) - 0.5) * 6, 1)];
        if (hash2(i + n * 50, j + 700) > share || clear(...p) < 15 || water(...p)) continue;
        if ([...houses, ...jungle, ...steps].some((h) => dist(h, p) < 7) || dist(p, [215, 105]) < 12) continue;
        // Keep out of the stands and the yard.
        if (p[1] > 240 && p[0] > 62 && (p[1] > 278 || p[0] > 172) && p[0] < 360) continue;
        jungle.push(p);
      }
}

const every = (path: TrackPath, from: number, to: number, step: number, lats: number[]): P[] => {
  const out: P[] = [];
  for (let s = from, k = 0; s <= to; s += step, k++) out.push(on(path, s, lats[k % lats.length]));
  return out;
};
/** The colours of the flag, and carnival colours for the tyres. */
const FLAG = { colours: ['#129a4a', '#f3f0e8', '#f9cf1d', '#f3f0e8', '#1c55b8', '#f3f0e8'] };
const TYRES = { colours: ['#129a4a', '#f9cf1d', '#1c55b8'], block: 4 };
const bridge = { from: sMain(91, 127.5), to: sMain(27, 120) };
const masts: P[] = [
  ...every(mainPath, 20, 200, 60, [31, -31]).map(([x, z]): P => [x, z]),
  on(mainPath, T.t1 + 4, 26), on(mainPath, T.t3 - 4, 24), on(mainPath, T.t4 - 40, 24), on(mainPath, T.t4 + 22, 24), on(mainPath, T.t5 + 4, 24),
  on(mainPath, jump1 + 32, -22), on(mainPath, jump1 + 100, 22), on(mainPath, T.t6 - 6, -26), on(mainPath, T.t6 + 50, 22),
  on(mainPath, T.t7 + 4, 24), on(mainPath, T.t8 + 14, -24), on(mainPath, T.t8 + 60, -22), on(mainPath, T.t9, -24), on(mainPath, T.t10 + 4, 24), on(mainPath, T.t10 + 44, 24),
  on(jokerPath, 24, 20), on(jokerPath, J - 24, 20),
  on(startPath, 14, 22), on(startPath, 66, 22),
];

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'brazil', dust: '#b9764a' },
  // --- The falls, the pool under the bridge, and the river that feeds them
  { type: 'falls', edge: spots([[-190, 20], [-60, 44], [-6, 60], [24, 63], [60, 64], [96, 64], [112, 60], [150, 44], [240, 4], [330, -60]]), top: FALLS.top, lip: { ...FALLS.lip, x0: at(FALLS.lip.x0, 0)[0], x1: at(FALLS.lip.x1, 0)[0], z: at(0, FALLS.lip.z)[1] }, pool: FALLS.pool },
  { type: 'river', points: spots([[40, -150], [58, -90], [52, -40], [64, 10], [65, 56]]), levels: [21.6, 21.1, 20.7, 20.3, 20.05], width: 34 },
  { type: 'pool', x: at(65, 0)[0], z: at(0, 105)[1], rx: 30, rz: 18.5, level: FALLS.pool, colour: '#2b7f86', shore: '#5b4c40', bank: 2.5 },
  { type: 'pool', x: at(69, 0)[0], z: at(0, 142)[1], rx: 33, rz: 20, level: FALLS.pool, colour: '#2b7f86', shore: '#5b4c40', bank: 2.5 },
  { type: 'steam', vents: [50, 60, 70, 80].map((x) => [...at(x, 90.5), 7]) },
  { type: 'landmark', style: 'stone-bridge', ...front(on(mainPath, bridge.from), on(mainPath, bridge.to)), length: MAIN_WIDTH + 5.4, depth: 1, points: spots(every(mainPath, bridge.from, bridge.to, 4, [0])) },
  // --- The avenue
  stand(66, 161, 'south', 17), stand(167, 263, 'south', 17), stand(269, 345, 'south', 17),
  stand(172, 256, 'north', 14), stand(262, 330, 'north', 9),
  { type: 'landmark', style: 'avenue-arch', ...front(avenue(357, -17), avenue(357, 17)), depth: 1 },
  { type: 'landmark', style: 'brazil-flags', ...front(avenue(6, 14), avenue(54, 14)), depth: 1 },
  ...[86, 126, 206, 246, 286, 322].map((x) => ({ type: 'landmark', style: 'light-string', ...front(avenue(x, -13.2), avenue(x, 13.2)), depth: 1 })),
  workshop,
  { ...landmark('carnival-floats', [[196, 262], [217, 252], [240, 263], [262, 252], [284, 262]]), ...front([196, 262], [197, 261.9]) },
  // --- The town
  landmark('painted-houses', houses),
  landmark('painted-steps', steps, 5),
  { type: 'landmark', style: 'white-arches', ...across(archS, 48), depth: 3.2 },
  ...[T.t3 + 34, T.t4 - 10, T.t5 + 22, jump1 + 44].map((s) => ({ type: 'landmark', style: 'light-string', ...across(s, 23), depth: 1 })),
  { type: 'landmark', style: 'brazil-flags', ...front(on(mainPath, jump1 - 30, -13), on(mainPath, jump1 + 6, -13)), depth: 1 },
  landmark('jungle', jungle, 11),
  // --- Ground, palms and mountains on the horizon
  { type: 'ground', points: spots([[182, 246], [304, 240], [306, 276], [182, 276]]), colour: '#8f8a84' },
  { type: 'palms', points: spots([...[4, 20, 36, 52].map((x) => avenue(x, 24)), ...[96, 112, 128, 144, 160].map((x) => avenue(x, -15)), [104, 172], [112, 178], [30, 142], [40, 152], [100, 148], [108, 156], [122, 88], [130, 100], [10, 78], [2, 92], [186, 244], [300, 244], [180, 280], [404, 304], [408, 288], [400, 322], [352, 226], [300, 232]] as P[]) },
  ...([[-1500, -900, 210, 250], [-1240, -1150, 150, 170], [900, -1700, 230, 210]] as [number, number, number, number][]).map(([x, z, r, height]) => ({
    type: 'monolith', height, far: true, colour: '#1b1a24',
    outline: Array.from({ length: 12 }, (_, k): P => [round(x + Math.cos((k / 12) * Math.PI * 2) * r * (0.9 + hash2(k, height) * 0.2)), round(z + Math.sin((k / 12) * Math.PI * 2) * r * 0.8)]),
  })),
  // --- Lights
  { type: 'floodlights', height: 25, masts: spots(masts) },
  { type: 'lamps', height: 7, points: spots([...every(mainPath, T.t3 + 6, T.t4 + 30, 26, [-12.5, 12.5]), ...every(mainPath, T.t5 + 10, T.t6 - 20, 30, [-12.5]), [206, 240], [250, 240], [292, 240], ...every(startPath, 6, 92, 28, [-12.5])]) },
  // --- Barriers. The bridge has walls of its own.
  ...both('main', 0, T.t1 - 26, 'concrete', { banners: true, fence: true }),
  ...both('main', T.t11 + 24, L, 'concrete', { banners: true, fence: true }),
  ...both('start', 0, sStart(24, 330) - 20, 'concrete', { banners: true, fence: true }),
  // From here to the line the spur shares the lap's own walls, which start where its last default step ends.
  ...both('start', 102.01, 206, 'none'),
  barrier('main', T.t1 - 26, T.t1 + 34, 'right', 'tyres', TYRES),
  ...both('main', shed.from - 4, shed.to + 6, 'blocks', FLAG),
  barrier('main', T.t2 - 10, T.t2 + 18, 'right', 'tyres', TYRES),
  ...both('main', T.t3 + 26, T.t4 - 30, 'blocks', FLAG),
  barrier('main', T.t4 - 30, T.t5 + 26, 'right', 'tyres', TYRES),
  ...both('main', T.t5 + 26, T.t6 - 40, 'blocks', FLAG),
  barrier('main', T.t6 - 40, T.t6 + 26, 'left', 'tyres', TYRES),
  ...both('main', bridge.from, bridge.to, 'none'),
  barrier('main', T.t8 - 4, T.t8 + 64, 'right', 'tyres', TYRES),
  barrier('main', T.t9 - 34, T.t9 + 22, 'left', 'tyres', TYRES),
  barrier('main', T.t10 - 16, T.t10 + 24, 'right', 'tyres', TYRES),
  // --- Spectators standing at the fences
  { type: 'crowd', path: 'main', from: T.t10 + 34, to: T.t11 - 24, side: 'left', depth: 6 },
  { type: 'crowd', path: 'main', from: T.t7 - 62, to: T.t7 - 22, side: 'left', depth: 7 },
  { type: 'crowd', path: 'main', from: jump1 - 20, to: jump1 + 30, side: 'left', depth: 4 },
];

/** The two ends of the joker lie on the lap, and have its surface: dirt, like all of the joker. */
const all = (path: TrackPath, type: SurfaceType): SurfaceRun[] => [{ from: 0, to: round(path.length), type }];
const track: TrackDef = {
  id: 'track-18',
  name: 'Brazil',
  notes: "A custom night circuit, Luke's mix of three concepts drawn for it (tracks/source/track-18-layout.png). Built by scripts/make-track-18.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: all(jokerPath, 'dirt'), start: all(startPath, 'asphalt') },
  elevation: { plane: { h0: ground.level, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: jumps.map((j) => j.ridge), banks },
  tiltGrip,
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 152, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: jumps.map((j, i) => ({ path: 'main', s: j.s, note: `Jump ${i + 1} of 2, down the hill from the town` })),
  // At the joker: across the pool towards the water, behind the water, and the two places where the roads part and meet.
  cameras: [
    { kind: 'joker', path: 'joker', s: 78, lateral: -26, height: 7, aim: 60 },
    { kind: 'joker', path: 'joker', s: 112, lateral: 8.5, height: 2.4, aim: 70 },
    { kind: 'joker', path: 'main', s: sMain(...JOKER_AT[0]) - 14, lateral: -12.5, height: 3.4, aim: sMain(...JOKER_AT[0]) + 12 },
    { kind: 'joker', path: 'main', s: sMain(...JOKER_AT[1]) + 25, lateral: 13, height: 3.4, aim: sMain(...JOKER_AT[1]) },
  ],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const dirt = dirtRuns.reduce((v, [a, b]) => v + b - a, 0) / mainPath.length;
console.log(`main ${L} m, ${(dirt * 100).toFixed(0)}% dirt, joker ${J} m, ${ground.bumps.length} bumps, ${houses.length} houses, ${jungle.length} jungle trees`);
console.log('turns', T, 'jumps', jumps.map((j) => j.s), 'off camber', tiltGrip.map((t) => `${t.from}-${t.to}`), 'shed', shed, 'arches', archS, 'bridge', bridge);
for (const l of scenery as { style?: string; type: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark' || ['light-string', 'stone-bridge', 'float-workshop', 'avenue-arch', 'white-arches'].includes(l.style!)) continue;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * l.depth * v, l.z + l.dirZ * l.length * u + l.dirX * l.depth * v]));
  const near = Math.min(...pts.map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1])));
  if (near < 7) console.log(`  ${l.style} at ${round(l.x + START_LINE[0], 0)},${round(l.z + START_LINE[1], 0)}: ${near.toFixed(1)} m from the road`);
}
for (const m of masts) if (clear(...m) < 4) console.log(`  mast at ${m}: ${clear(...m).toFixed(1)} m from the road`);
