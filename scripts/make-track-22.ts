/**
 * npx tsx scripts/make-track-22.ts
 *
 * Builds tracks/track-22.json: Japan, on the west course of the real Ebisu
 * Circuit in the hills above Nihonmatsu, Fukushima, which held Japan's first
 * rallycross in 2017. The lap was traced from an aerial photo and the heights
 * come from the ground survey, both by the Geospatial Information Authority of
 * Japan. Luke picked Ebisu from three real circuits and asked for the jumps:
 * tracks/source/track-22-layout.png is the approved drawing.
 *
 * Positions below are metres round the middle of that photo, x east and z
 * south; `at` moves them so the start line is the origin.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash2 } from '../src/sim/rng';
import { catmullRom } from '../src/track/spline';
import { TrackPath } from '../src/track/trackPath';
import type { SurfaceRun, SurfaceType, TrackDef } from '../src/track/trackTypes';
import { control, dist, eased, GroundFit, nearest, resampled, round, smoothed, unit, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-22.json');
const START_LINE: P = [90, -27];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));

const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

// The lap, anticlockwise: out east along the pit straight, back west along the hillside.
const MAIN = spots([
  [90, -27], [150, -32], [185, -32], [215, -26], [240, -13], [257, 3], [266, 20], [276, 34], [292, 42], [312, 46], [332, 49], [348, 50], [357, 44], [355, 34], [342, 24], [325, 13],
  [300, -9], [275, -32], [255, -50], [240, -62], [220, -70], [190, -72], [160, -66], [130, -58], [100, -53], [50, -48], [0, -43], [-50, -42], [-75, -46], [-100, -55], [-130, -66],
  [-155, -72], [-178, -69], [-195, -55], [-208, -38], [-222, -24], [-240, -15], [-254, -6], [-261, 6], [-258, 19], [-246, 25], [-228, 20], [-200, 10], [-150, -11], [-100, -12], [-50, -14], [0, -19],
]);
/**
 * The joker leaves the straight at an easy angle and runs onto the skid pad,
 * so cars brake on its own road and not in the pack behind the start. Its slow
 * corners, a tight right and a tighter left, are well clear of the lap.
 */
const JOKER = spots([[135, -30.8], [160, -29], [184, -20], [205, -7], [214, 3], [209, 12], [200, 18], [203, 26], [216, 30], [234, 34], [252, 39], [275, 42], [300, 45]]);
const START = spots([[-90, -4], [84, -24.5]]);
/** Gravel from turn 2 all along the back straight. */
const DIRT: [P, P] = [[280, 37], [-85, -49]];
const JUMPS: P[] = [[110, -55], [-10, -43]];
/** The real circuit's banked turn 5. */
const BANK = { from: [-140, -68] as P, to: [-192, -58] as P, slope: 0.18, grip: 1.15 };

// --- Plan ---------------------------------------------------------------------------

const traced = (p: P[], closed: boolean, sigma: number) => eased(resampled(catmullRom(p, closed, 1), closed), sigma, closed);
const mainLine = (() => {
  const line = traced(MAIN, true, 3);
  const start = nearest(line, [0, 0]);
  return [...line.slice(start), ...line.slice(0, start)];
})();
const onLap = (p: P) => mainLine[nearest(mainLine, p)];
const jokerLine = traced([onLap(JOKER[0]), ...JOKER.slice(1, -1), onLap(JOKER[JOKER.length - 1])], false, 2);
const startLine = resampled(START, false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const S = Math.floor(startPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);

/** The rest of the real circuit: from turn 3 round its own hairpin back to the skid pad, and the long hairpin in the west. */
const EAST: P[] = [[367, 56], [384, 66], [401, 82], [406, 100], [396, 113], [376, 116], [352, 109], [309, 91], [266, 75], [232, 63], [200, 52], [172, 43], [152, 33], [143, 18], [147, 4], [157, -5], [172, -13]];
const WEST: P[] = [[-230, -20], [-262, -11], [-300, -2], [-326, 9], [-337, 25], [-330, 39], [-310, 43], [-278, 36], [-245, 27], [-222, 18]];
/** The access road up from the valley, round the north side. */
const ACCESS: P[] = [[-92, -76], [-86, -96], [-76, -130], [-52, -170], [-60, -215], [-110, -260]];
const decor = [EAST, WEST, ACCESS].map((points) => new TrackPath({ closed: false, width: 10, points: spots(points) }));
/** Distance from the nearest road's edge (m), on the photo. */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));
const clearAll = (x: number, z: number) => Math.min(clear(x, z), ...decor.map((p) => p.project(...at(x, z)).dist - 6));

// --- Heights --------------------------------------------------------------------------

interface Grid { x: number; z: number; step: number; rows: number[][] }
const survey = JSON.parse(readFileSync(resolve(import.meta.dirname, '../tracks/source/track-22-ground.json'), 'utf8')) as { near: Grid; far: Grid };
/** The survey's height at a place on the photo. */
const surveyed = (g: Grid, x: number, z: number) => {
  const u = Math.max(0, Math.min(g.rows[0].length - 1.001, (x - g.x) / g.step));
  const v = Math.max(0, Math.min(g.rows.length - 1.001, (z - g.z) / g.step));
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const along = (row: number[]) => row[i] * (1 - (u - i)) + row[i + 1] * (u - i);
  return along(g.rows[j]) * (1 - (v - j)) + along(g.rows[j + 1]) * (v - j);
};
const near = ([x, z]: P) => surveyed(survey.near, x + START_LINE[0], z + START_LINE[1]);
const ABOVE_SEA = Math.min(...mainLine.map(near));
const heights = (line: P[], sigma: number, closed: boolean) => smoothed(line.map((p) => near(p) - ABOVE_SEA), sigma, closed);
const mainHeight = heights(mainLine, 14, true);
/** A side road is level with the lap where they meet. */
const beside = (line: P[], sigma: number, ease: number) => {
  const own = heights(line, sigma, false);
  return smoothed(
    line.map((p, i) => {
      const n = nearest(mainLine, p);
      const w = Math.max(0, Math.min(1, (dist(mainLine[n], p) - 9) / 14));
      return mainHeight[n] * (1 - w) + own[i] * w;
    }),
    ease,
    false,
  );
};
const jokerHeight = beside(jokerLine, 12, 5);
const startHeight = beside(startLine, 10, 4);
/** Road heights every 4 m or so. */
const profile = (h: number[], closed: boolean) => {
  const n = Math.round(h.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(h[Math.min(h.length - 1, Math.round((i * (closed ? h.length : h.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };

/** The ground beside the roads, fitted to the survey. Further off the `relief` tag has the survey itself. */
const ground = new GroundFit(8);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const samples: Sample[] = routes.flatMap(([line, h]) => line.flatMap((p, i) => (i % 6 ? [] : [{ x: p[0], z: p[1], h: h[i], w: 1.5 }])));
  for (let x = -440; x <= 480; x += 15) for (let z = -160; z <= 160; z += 15) if (clear(x, z) > 6) samples.push({ x: at(x, z)[0], z: at(x, z)[1], h: surveyed(survey.near, x, z) - ABOVE_SEA, w: 1 });
  ground.add(samples, 42, 46, 0.3);
}

const jumps = JUMPS.map((j) => {
  const s = mainPath.project(...at(...j)).s;
  const p = mainPath.sample(s);
  return { s: round(s), ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 4), dirZ: round(p.tz, 4), h: 0.8, up: 10, down: 26, halfWidth: MAIN_WIDTH / 2 + 1, edge: 5 } };
});

/** Turn 5: banked about the centre of the circle through its beginning, middle and end. */
const bank = (() => {
  const [from, to] = [mainPath.project(...at(...BANK.from)).s, mainPath.project(...at(...BANK.to)).s];
  const [a, b, c] = [from, (from + to) / 2, to].map((s) => mainPath.pointAt(s));
  const q = (p: [number, number]) => p[0] * p[0] + p[1] * p[1];
  const D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const x = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / D;
  const z = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / D;
  const angle = (p: [number, number]) => Math.atan2(p[1] - z, p[0] - x);
  const turn = (v: number) => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // The lap runs round it from the larger angle to the smaller one (a left-hander).
  const a0 = angle(c);
  return {
    range: [round(from), round(to)] as [number, number],
    tag: { x: round(x), z: round(z), r: round(Math.hypot(a[0] - x, a[1] - z)), slope: BANK.slope, halfWidth: MAIN_WIDTH / 2 + 3, edge: 7, a0: round(a0, 4), a1: round(a0 + turn(angle(a) - a0), 4), fade: 0.25 },
  };
})();

// --- Surfaces -----------------------------------------------------------------------------

const [G0, G1] = DIRT.map((p) => round(mainPath.project(...at(...p)).s));
const surfaces: SurfaceRun[] = [{ from: 0, to: G0, type: 'asphalt' }, { from: G0, to: G1, type: 'dirt' }, { from: G1, to: round(mainPath.length), type: 'asphalt' }];
const typeAt = (s: number): SurfaceType => surfaces.find((r) => s >= r.from && s < r.to)!.type;
/** The joker is asphalt, apart from its end, which lies on the lap's gravel. */
const jokerSurfaces = ((): SurfaceRun[] => {
  let end = Math.floor(jokerPath.length);
  while (mainPath.project(...(jokerPath.pointAt(end) as P)).dist < (MAIN_WIDTH + JOKER_WIDTH) / 2) end--;
  return [{ from: 0, to: end, type: 'asphalt' }, { from: end, to: round(jokerPath.length), type: typeAt(mainPath.project(...JOKER[JOKER.length - 1]).s) }];
})();

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const thing = (style: string, where: object, more: object = {}) => ({ type: 'landmark', style, ...where, ...more });
/** Things that stand at points of their own. */
const planted = (style: string, points: P[], length: number, more: object = {}) => thing(style, { x: 0, z: 0, dirX: 1, dirZ: 0, length, depth: 1 }, { points: spots(points), ...more });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
/** A point on the photo at distance s along a route, `lat` m to its right. */
const on = (path: TrackPath, s: number, lat = 0): P => {
  const [x, z] = path.pointAt(((s % path.length) + path.length) % path.length, lat);
  return [round(x + START_LINE[0]), round(z + START_LINE[1])];
};
/** Something that faces the road from its right, between s0 and s1, its front `off` m from the middle of the road. */
const facing = (path: TrackPath, s0: number, s1: number, off: number) => front(on(path, s0, off), on(path, s1, off));
/** Tall banners along the right of a route, one every 4.5 m. */
const banners = (path: TrackPath, s0: number, s1: number, off: number) => {
  const points: P[] = [];
  for (let s = s0; s <= s1; s += 4.5) points.push(on(path, s, off));
  const way = unit(points[0], points[points.length - 1]);
  return thing('nobori', { x: 0, z: 0, dirX: round(way[0], 4), dirZ: round(way[1], 4), length: 5.2, depth: 1 }, { points: spots(points) });
};
/** A row along a route, a tree every `step` m or so. */
const row = (path: TrackPath, s0: number, s1: number, step: number, lat: number): P[] => {
  const out: P[] = [];
  for (let s = s0, k = 0; s <= s1; s += step, k++) out.push(on(path, s + (hash2(k, 31) - 0.5) * step * 0.4, lat + (hash2(k, 37) - 0.5) * 3));
  return out;
};
/** Points on a jittered lattice inside a zone, clear of every road. */
const scatter = (seed: number, [x0, z0, x1, z1]: [number, number, number, number], step: number, share: number, off = 9): P[] => {
  const out: P[] = [];
  for (let x = x0, i = 0; x <= x1; x += step, i++)
    for (let z = z0, j = 0; z <= z1; z += step, j++) {
      const p: P = [round(x + (hash2(i + seed, j) - 0.5) * step * 0.9, 1), round(z + (hash2(i, j + seed) - 0.5) * step * 0.9, 1)];
      if (hash2(i + seed, j + 90) < share && clearAll(...p) > off) out.push(p);
    }
  return out;
};

const T = { t1: sMain(248, -5), t2: sMain(276, 34), t3: sMain(357, 44), t4: sMain(228, -68), t5: sMain(-178, -69), t6: sMain(-215, -30), t7: sMain(-261, 6) };

// Where the bigger things stand, so the trees can keep off them.
const CASTLE: P = [-282, -92];
const PAGODA: P = [-30, -86];
const POND: P = [222, -43];
const FESTIVAL: P = [-140, 58];
const TORII_PATH: P[] = [[-128, -92], [-146, -100], [-166, -102], [-184, -108], [-200, -120], [-214, -134]];
const things: [P, number][] = [[CASTLE, 30], [PAGODA, 14], [POND, 21], [FESTIVAL, 34], ...TORII_PATH.map((p): [P, number] => [p, 7]), [[-226, -146], 13], [[-243, 5], 13]];
const free = (list: P[], off = 6): P[] => list.filter(([x, z]) => clearAll(x, z) > off && things.every(([c, r]) => dist(c, [x, z]) > r));

const cherries = free([
  ...row(startPath, 6, S - 6, 13, 38),
  ...row(mainPath, T.t1 - 60, T.t2 - 6, 11, -16),
  ...row(mainPath, T.t4 + 10, T.t5 - 80, 15, 18),
  ...row(mainPath, T.t7 + 20, T.t7 + 100, 11, 17),
  ...scatter(11, [-188, -50, -86, -18], 12, 0.6, 6.5),
  ...scatter(13, [190, -58, 262, -26], 9, 0.55, 5.5),
  ...scatter(17, [-330, -130, -235, -40], 16, 0.5),
  ...scatter(19, [-70, -110, 20, -66], 14, 0.55),
  ...scatter(23, [-190, 28, -95, 92], 15, 0.5),
  ...scatter(29, [30, 52, 170, 130], 20, 0.45),
  ...scatter(31, [230, -10, 262, 30], 10, 0.2),
]);
const maples = free([
  ...row(mainPath, T.t4 + 4, T.t5 - 84, 15, 26),
  ...scatter(43, [120, -120, 330, -80], 17, 0.5),
  ...scatter(47, [280, -60, 400, 40], 18, 0.45, 12),
  ...scatter(53, [-260, -150, -100, -84], 15, 0.5),
  ...scatter(59, [180, 34, 300, 60], 14, 0.35, 7),
  ...scatter(61, [-330, 50, -200, 100], 18, 0.35),
]);
const bamboo = free([...scatter(71, [40, -100, 110, -72], 5, 0.85, 12), ...scatter(73, [-92, 26, -40, 62], 6, 0.75, 14)]);

const RED_WHITE = { colours: ['#c8102e', '#f4f1ea'], block: 3 };
/** The viaduct of the Tohoku Shinkansen. The real line passes 8 km away; it comes out of the hill in the west and leaves over the valley. */
const RAILWAY: P[] = [];
for (let x = -640; x <= 1500; x += 20) RAILWAY.push([x, 178 + 26 * Math.sin((x + 200) / 420)]);

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'japan', dust: '#c3a98a' },
  { type: 'clouds', count: 13 },
  { type: 'relief', x: at(survey.far.x, 0)[0], z: at(0, survey.far.z)[1], step: survey.far.step, rows: survey.far.rows.map((r) => r.map((h) => round(h - ABOVE_SEA, 0))) },
  // Mount Fuji, straight ahead down the start straight.
  thing('fuji', { x: 0, z: 0, dirX: 0.9945, dirZ: -0.1045, length: 1, depth: 1 }),
  // --- The rest of the real circuit
  { type: 'circuit', id: 'east', points: spots(EAST), width: 11, runoff: 1, kerbs: true },
  { type: 'circuit', id: 'west', points: spots(WEST), width: 11, runoff: 1, kerbs: true },
  { type: 'circuit', id: 'access', points: spots(ACCESS), width: 6, runoff: 0.6 },
  // --- Beside the start: the stand, the old shopping street with the pits behind it, the festival
  { type: 'grandstand', path: 'main', from: 4, to: 44, side: 'right', tiers: 8, seats: ['#c8102e', '#c8102e', '#f4f1ea'] },
  thing('machiya', facing(startPath, 56, 160, 15), { depth: 9 }),
  { type: 'ground', points: spots([on(startPath, 0, 9), on(startPath, S - 2, 9), on(startPath, S - 2, 42), on(startPath, 0, 42)]), colour: '#8d8b87' },
  thing('trucks', facing(startPath, 62, 158, 27), { depth: 13 }),
  banners(startPath, 4, 52, 12.5),
  thing('yatai', facing(startPath, 6, 48, 17), { depth: 4 }),
  thing('festival', front([FESTIVAL[0] - 22, FESTIVAL[1] - 18], [FESTIVAL[0] + 22, FESTIVAL[1] - 18]), { depth: 36 }),
  { type: 'ground', points: spots([[-176, 36], [-110, 34], [-100, 60], [-112, 84], [-160, 88], [-180, 66]]), colour: '#a39b8d' },
  // Carp streamers in the west infield, between the two straights.
  thing('koinobori', front([-172, -33], [-97, -32]), { depth: 1 }),
  // --- The garden inside turn 1: a gate standing in a pond, a red bridge and a tea house
  { type: 'pool', x: at(...POND)[0], z: at(...POND)[1], rx: 17, rz: 6.5, level: 0, colour: '#4f8f93', shore: '#8f8a78', bank: 3 },
  thing('water-torii', front([POND[0] - 7, POND[1] - 3.5], [POND[0] - 7, POND[1] + 3.5]), { depth: 1 }),
  thing('red-bridge', front([POND[0] + 6, POND[1] - 9], [POND[0] + 6, POND[1] + 9]), { depth: 2.6 }),
  thing('tea-house', front([238, -36], [247, -31]), { depth: 6 }),
  planted('stone-lanterns', free([[203, -52], [203, -38], [214, -53], [240, -50], [236, -31], [214, -34]], 3), 2.4),
  // --- The big gate over the back straight, between the jumps
  thing('great-torii', front(on(mainPath, sMain(52, -48), -12.4), on(mainPath, sMain(52, -48), 12.4)), { depth: 3 }),
  // --- On the hill above turn 5: the path of gates to the shrine, the castle, the pagoda
  planted('torii-path', TORII_PATH, 3.6),
  thing('shrine', front([-219, -137], [-228, -146]), { depth: 9 }),
  thing('castle', front([CASTLE[0] + 11, CASTLE[1] + 16], [CASTLE[0] - 17, CASTLE[1] + 4]), { depth: 24 }),
  planted('clearing', [[-262, -68], [-240, -56], [-248, -84]], 17),
  thing('pagoda', front([PAGODA[0] - 5, PAGODA[1] + 5], [PAGODA[0] + 5, PAGODA[1] + 5]), { depth: 10 }),
  // Fukushima's own mascot, the nodding red cow, in the last hairpin.
  thing('akabeko', front([-246, 7], [-233, 2]), { depth: 7 }),
  // --- Village, rice terraces and the bullet train
  ...([[[72, 74], [87, 78]], [[100, 82], [115, 86]], [[58, 100], [73, 104]], [[90, 108], [105, 112]], [[126, 104], [140, 110]]] as [P, P][]).map(([a, b]) => thing('minka', front(b, a), { depth: 9 })),
  thing('rice-terraces', front([176, 84], [330, 122]), { depth: 46 }),
  planted('shinkansen', RAILWAY, 17),
  // --- Trees
  planted('sakura', cherries, 7),
  planted('momiji', maples, 7.5),
  planted('bamboo', bamboo, 12),
  // --- Flags and people round the lap
  banners(mainPath, sMain(150, -64), sMain(80, -51), 12),
  banners(mainPath, sMain(30, -46), sMain(-55, -42), 12),
  banners(mainPath, T.t3 - 46, T.t3 + 30, 12.5),
  banners(mainPath, T.t7 + 24, T.t7 + 90, 12),
  { type: 'crowd', path: 'main', from: sMain(145, -63), to: sMain(76, -51), side: 'right', depth: 7 },
  { type: 'crowd', path: 'main', from: sMain(26, -46), to: sMain(-50, -42), side: 'right', depth: 7 },
  { type: 'crowd', path: 'main', from: T.t3 - 40, to: T.t3 - 4, side: 'right', depth: 6 },
  { type: 'crowd', path: 'main', from: T.t7 + 22, to: T.t7 + 76, side: 'right', depth: 7 },
  // --- Kerbs and barriers
  ...([[T.t1 - 40, T.t1 + 22, 'right'], [T.t3 - 12, T.t3 + 14, 'left'], [T.t5 - 26, T.t5 + 26, 'left'], [T.t7 - 22, T.t7 + 22, 'left']] as [number, number, Side][]).map(([from, to, side]) => ({ type: 'kerb', path: 'main', from, to, side, width: 1.3, colours: ['#c8102e', '#f4f1ea'] })),
  barrier('main', 0, 40, 'right', 'concrete', { banners: true, fence: true }),
  barrier('main', 0, T.t1 - 72, 'left', 'concrete', { banners: true }),
  barrier('start', 0, S, 'right', 'concrete', { banners: true, fence: true }),
  barrier('main', T.t1 - 40, T.t1 + 34, 'left', 'tyres', RED_WHITE),
  barrier('main', T.t3 - 26, T.t3 + 34, 'right', 'tyres', RED_WHITE),
  barrier('main', T.t4 - 50, T.t4 + 40, 'right', 'tyres', RED_WHITE),
  barrier('main', T.t5 - 50, T.t5 + 40, 'right', 'tyres', RED_WHITE),
  barrier('main', T.t7 - 30, T.t7 + 30, 'right', 'tyres', RED_WHITE),
];

const track: TrackDef = {
  id: 'track-22',
  name: 'Japan',
  notes: 'The west course of Ebisu Circuit, Fukushima (tracks/source/track-22-layout.png). Traced from the aerial photo and elevation survey of the Geospatial Information Authority of Japan. Built by scripts/make-track-22.ts.',
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: jokerSurfaces, start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: ground.level, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: jumps.map((j) => j.ridge), banks: [bank.tag] },
  tiltGrip: [{ path: 'main', from: bank.range[0], to: bank.range[1], grip: BANK.grip }],
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 40, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: jumps.map((j, i) => ({ path: 'main', s: j.s, note: i ? 'Past the great gate, along the hillside' : 'Coming down onto the back straight' })),
  cameras: [],
  scenery,
};
// The pond lies just below the lowest ground round it.
{
  const pool = scenery.find((t) => t.type === 'pool') as { level: number } | undefined;
  const rim = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ground.at(...at(POND[0] + Math.cos((k * Math.PI) / 4) * 18, POND[1] + Math.sin((k * Math.PI) / 4) * 8)));
  if (pool) pool.level = round(Math.min(...rim) - 0.35);
}
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

console.log(`main ${L} m, ${(((G1 - G0) / mainPath.length) * 100).toFixed(0)}% gravel, joker ${jokerPath.length.toFixed(0)} m, base ${ABOVE_SEA} m, ${ground.bumps.length} bumps, ${cherries.length} cherries, ${maples.length} maples, ${bamboo.length} bamboo`);
console.log('turns', T, 'jumps', jumps.map((j) => j.s), 'bank', bank.range, bank.tag.r);
for (const l of scenery as { style?: string; type: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark' || ['fuji', 'shinkansen', 'great-torii'].includes(l.style!)) continue;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * l.depth * v, l.z + l.dirZ * l.length * u + l.dirX * l.depth * v]));
  const gap = Math.min(...pts.map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1])));
  if (gap < 5) console.log(`  ${l.style} at ${round(l.x + START_LINE[0], 0)},${round(l.z + START_LINE[1], 0)}: ${gap.toFixed(1)} m from the road`);
}
