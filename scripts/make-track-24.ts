/**
 * npx tsx scripts/make-track-24.ts
 *
 * Builds tracks/track-24.json: Colombia, on the real Autódromo de Tocancipá
 * near Bogotá. The asphalt was traced from satellite pictures (Copernicus
 * Sentinel-2); dirt is cut through the circuit's fields, and the joker takes
 * the circuit's own corners after the main straight. Luke picked it from three
 * concepts and asked for the coffee, wax palms and painted houses of the other
 * two, and the highway to Bogotá: tracks/source/track-24-layout.png.
 *
 * Positions below are metres on that drawing, x right (east) and z down
 * (south); `at` moves them so the start line is the origin.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash2 } from '../src/sim/rng';
import { TrackPath } from '../src/track/trackPath';
import type { SurfaceRun, SurfaceType, TrackDef } from '../src/track/trackTypes';
import { control, dist, eased, GroundFit, heightsAlong, nearest, resampled, round, smoothed, splined, unit, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-24.json');
const START_LINE: P = [262, 386];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));

const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

// The lap, anticlockwise from the start line down the real main straight.
const MAIN = spots([
  [262, 386], [320, 456], [372, 518], [404, 556],
  // Dirt: turns 1 and 2 through the south field, over the jump.
  [436, 594], [478, 617], [520, 608], [556, 588], [592, 603],
  // The real corners at the far end (turns 3 to 5).
  [625, 620], [657, 592], [679, 540], [690, 505], [664, 487], [615, 485], [588, 462], [578, 428],
  // Dirt again, winding back below the palms (turns 6 to 8).
  [566, 388], [532, 362], [492, 366], [462, 342], [448, 300], [414, 282], [374, 300],
  // The old circuit once more, through the town (turns 9 and 10).
  [336, 303], [302, 272], [266, 256], [232, 264], [209, 288], [214, 326],
]);
/** The joker is the circuit's own way from the straight to turn 3. */
const JOKER = spots([[392, 542], [416, 552], [444, 551], [472, 525], [500, 501], [532, 499], [560, 522], [570, 562], [588, 594]]);
// The main straight carries on behind turn 10: only the grid uses it.
const START = spots([[98, 189], [180, 287], [255, 377.5]]);

/** Road heights (m) round the lap. The plain of Bogotá is level; the dirt rolls a little. */
const HEIGHTS = (
  [[262, 386, 0], [404, 556, 0], [470, 616, 1.5], [540, 596, 0], [690, 505, 0], [578, 428, 0], [510, 364, 3], [455, 320, 2], [390, 290, 0], [209, 288, 0]] as [number, number, number][]
).map(([x, z, h]): [number, number, number] => [...at(x, z), h]);

// --- Plan ---------------------------------------------------------------------------

const mainLine = (() => {
  const line = eased(resampled(splined(MAIN, true), true), 6, true);
  const start = nearest(line, [0, 0]);
  return [...line.slice(start), ...line.slice(0, start)];
})();
const onLap = (p: P) => mainLine[nearest(mainLine, p)];
const jokerLine = eased(resampled(splined([onLap(JOKER[0]), ...JOKER.slice(1, -1), onLap(JOKER[JOKER.length - 1])], false), false), 4, false);
const startLine = resampled(splined(START, false), false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const S = Math.floor(startPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
/** Distance from the nearest road's edge (m). */
const clear = (x: number, z: number) => Math.min(...[mainPath, jokerPath, startPath].map((p) => p.project(...at(x, z)).dist - p.width / 2));

// --- Scenery the ground has to fit ------------------------------------------------------

/** The parts of the real circuit the lap leaves out: its oval, and the straight back past the paddock. */
const OVAL: P[] = [[545, 425], [600, 380], [700, 303], [780, 243], [845, 212], [900, 222], [934, 262], [930, 320], [893, 377], [800, 440], [720, 487], [694, 496]];
const BACK: P[] = [[322, 292], [350, 320], [400, 372], [425, 412], [452, 438], [490, 440], [545, 425]];
/** The highway to Bogotá, two carriageways beside the main straight. Closer than the real one, so it shows on TV. */
const ALONG: P = unit([98, 189], [255, 377.5]);
const highway = (u: number, off: number): P => [START_LINE[0] + ALONG[0] * u - ALONG[1] * off, START_LINE[1] + ALONG[1] * u + ALONG[0] * off];
const HIGHWAY = 84;
const [H0, H1] = [-800, 1060];
const lane = (off: number, back = false): P[] => {
  const line: P[] = [];
  for (let u = H0; u <= H1; u += 20) line.push(highway(u, off + 10 * Math.sin((u + 60) / 260)));
  return back ? line.reverse() : line;
};
const decor = [OVAL, BACK, lane(HIGHWAY - 6.2), lane(HIGHWAY + 6.2)].map((points) => new TrackPath({ closed: false, width: 11, points: spots(points) }));
const clearAll = (x: number, z: number) => Math.min(clear(x, z), ...decor.map((p) => p.project(...at(x, z)).dist - 6));

// --- Heights --------------------------------------------------------------------------

const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
const mainHeight = heightsAlong(mainLine, HEIGHTS, 6);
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
const jokerHeight = beside(jokerLine, () => 0, 5);
const startHeight = beside(startLine, () => 0, 4);

/** The land away from the roads: a coffee hill to the south, the palm valley's slopes to the north-east, and the hill with the chapel. */
const hill = (x: number, z: number, cx: number, cz: number, rx: number, rz: number, h: number) => h * Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
const wild = (x: number, z: number) => hill(x, z, 560, 790, 190, 85, 30) + hill(x, z, 590, 215, 120, 75, 19) + hill(x, z, 400, 40, 95, 80, 46) + hill(x, z, 760, 120, 150, 70, 24);
const ground = new GroundFit(0);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap((p, i) => (i % 5 ? [] : [{ x: p[0], z: p[1], h: heights[i], w: 2 }])));
  const land: Sample[] = [];
  for (let x = -120; x <= 960; x += 18)
    for (let z = -60; z <= 860; z += 18) {
      const d = clearAll(x, z);
      if (d < 6) continue;
      const p = at(x, z);
      land.push({ x: p[0], z: p[1], h: wild(x, z) * ease((d - 8) / 45), w: 1 });
    }
  ground.add([...land, ...road], 44, 50, 0.3);
}
/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 4);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))]));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };

const jump = (() => {
  const s = mainPath.project(...at(500, 614)).s;
  const p = mainPath.sample(s);
  return { s: round(s), ridge: { x: round(p.x), z: round(p.z), dirX: round(p.tx, 4), dirZ: round(p.tz, 4), h: 0.9, up: 11, down: 22, halfWidth: 8, edge: 5 } };
})();

// --- Surfaces -----------------------------------------------------------------------------

const dirtRuns = ([[[415, 570], [600, 608]], [[574, 412], [346, 306]]] as [P, P][]).map(([a, b]) => [sMain(...a), sMain(...b)]);
const surfaces: SurfaceRun[] = [];
{
  let from = 0;
  for (const [a, b] of dirtRuns) {
    surfaces.push({ from, to: a, type: 'asphalt' }, { from: a, to: b, type: 'dirt' });
    from = b;
  }
  surfaces.push({ from, to: round(mainPath.length), type: 'asphalt' });
}
const typeAt = (s: number): SurfaceType => surfaces.find((r) => s >= r.from && s < r.to)!.type;
/** The joker is asphalt, apart from its end, which lies on the lap's dirt. */
const jokerSurfaces = ((): SurfaceRun[] => {
  let end = J;
  while (mainPath.project(...(jokerPath.pointAt(end) as P)).dist < (MAIN_WIDTH + JOKER_WIDTH) / 2) end--;
  return [{ from: 0, to: end, type: 'asphalt' }, { from: end, to: round(jokerPath.length), type: typeAt(mainPath.project(...JOKER[JOKER.length - 1]).s) }];
})();

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const both = (path: string, from: number, to: number, style: string, more: object = {}) => (['left', 'right'] as Side[]).map((side) => barrier(path, from, to, side, style, more));
/** A point on the drawing at distance s along a route, `lat` m to its right. */
const on = (path: TrackPath, s: number, lat = 0): P => {
  const [x, z] = path.pointAt(((s % path.length) + path.length) % path.length, lat);
  return [round(x + START_LINE[0]), round(z + START_LINE[1])];
};
/** Something that faces the road from its `side`, between s0 and s1, its front `off` m from the middle of the road. */
const facing = (path: TrackPath, s0: number, s1: number, side: Side, off: number) => (side === 'right' ? front(on(path, s0, off), on(path, s1, off)) : front(on(path, s1, -off), on(path, s0, -off)));
const thing = (style: string, where: object, more: object = {}) => ({ type: 'landmark', style, ...where, ...more });

const T = {
  t1: sMain(478, 617), t2: sMain(556, 588), t3: sMain(625, 620), t4: sMain(690, 505), t5: sMain(588, 462),
  t6: sMain(548, 370), t7: sMain(462, 342), t8: sMain(414, 282), t9: sMain(336, 303), t10: sMain(215, 278),
};

// The town: a house every 13 m on both sides of the road, from turn 9 round to turn 10.
const town: ReturnType<typeof thing>[] = [];
{
  const taken: P[] = [];
  for (const side of ['right', 'left'] as Side[]) {
    const [from, to] = side === 'right' ? [T.t9 - 30, T.t10 + 8] : [T.t9 + 2, T.t10 - 30];
    for (let s = from; s < to; ) {
      const [near, far] = [on(mainPath, s, side === 'right' ? 13.5 : -13.5), on(mainPath, s + 10, side === 'right' ? 13.5 : -13.5)];
      // Houses on the outside of a bend stand further apart than the road under them is long.
      const step = (10 * 11.5) / Math.max(4, dist(near, far));
      const house = facing(mainPath, s, s + step, side, 13.5);
      const depth = side === 'right' ? 9 : 7.5;
      const mid = (v: number): P => [house.x + START_LINE[0] + (house.dirX * house.length) / 2 - house.dirZ * v, house.z + START_LINE[1] + (house.dirZ * house.length) / 2 + house.dirX * v];
      const corners = [0, 1].flatMap((u) => [0, depth].map((v): P => [house.x + START_LINE[0] + house.dirX * house.length * u - house.dirZ * v, house.z + START_LINE[1] + house.dirZ * house.length * u + house.dirX * v]));
      if (corners.every((p) => clear(...p) > 5) && taken.every((p) => dist(p, mid(depth / 2)) > 10)) {
        town.push(thing('street-house', { ...house, length: round(house.length - 0.7) }, { depth }));
        taken.push(mid(depth / 2));
      }
      s += step;
    }
  }
  // A second row behind, looking over the first, with the church on its square between them.
  for (const [a, b] of [[[343, 247], [330, 238]], [[359, 260], [347, 250]], [[195, 222], [186, 232]], [[208, 211], [198, 219]], [[224, 202], [213, 207]]] as [P, P][]) town.push(thing('street-house', front(a, b), { depth: 9 }));
}
const churchAt = front([272, 222], [254, 222]);

/** Points on a jittered lattice inside a zone, clear of every road and of `keep`. */
const scatter = (seed: number, [x0, z0, x1, z1]: [number, number, number, number], step: number, share: number, keep: (x: number, z: number) => boolean): P[] => {
  const out: P[] = [];
  for (let x = x0, i = 0; x <= x1; x += step, i++)
    for (let z = z0, j = 0; z <= z1; z += step, j++) {
      const p: P = [round(x + (hash2(i + seed, j) - 0.5) * step * 0.9, 1), round(z + (hash2(i, j + seed) - 0.5) * step * 0.9, 1)];
      if (hash2(i + seed, j + 90) < share && clearAll(...p) > 9 && keep(...p)) out.push(p);
    }
  return out;
};
const inTown = (x: number, z: number) => x < 372 && z < 330;
const palms: P[] = [
  ...scatter(11, [430, 130, 720, 400], 17, 0.55, (x, z) => !inTown(x, z) && z < 640 - x * 0.45),
  ...scatter(23, [455, 385, 560, 480], 16, 0.42, () => true),
  ...scatter(37, [610, 330, 900, 470], 24, 0.34, () => true),
  ...scatter(51, [705, 480, 790, 640], 19, 0.4, () => true),
  ...scatter(67, [330, 60, 440, 190], 24, 0.3, (x, z) => Math.hypot(x - 400, z - 40) > 34),
  ...scatter(79, [610, 650, 720, 700], 20, 0.3, (x) => x > 690),
];

const TRICOLOUR = ['#fcd116', '#fcd116', '#1b479c', '#ce1126'];
const WALL = { colours: TRICOLOUR };
const TYRES = { colours: TRICOLOUR, block: 3 };
const infield = (u: number, off: number): P => highway(u, -off); // off the inside of the main straight
const along = (u0: number, u1: number, off: number) => front(highway(u0, off), highway(u1, off));
const inside = (u0: number, u1: number, off: number) => front(infield(u1, off), infield(u0, off));

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'colombia', dust: '#b57a50' },
  { type: 'clouds', count: 16 },
  // --- The rest of the real circuit, and the highway to Bogotá
  { type: 'circuit', id: 'oval', points: spots(OVAL), width: 12, runoff: 0.6, kerbs: true },
  { type: 'circuit', id: 'back', points: spots(BACK), width: 11, runoff: 0.6 },
  { type: 'circuit', id: 'south', points: spots(lane(HIGHWAY + 6.2)), width: 8, runoff: 1.4, dashes: true },
  { type: 'circuit', id: 'north', points: spots(lane(HIGHWAY - 6.2, true)), width: 8, runoff: 1.4, dashes: true },
  thing('traffic', { x: 0, z: 0, dirX: 1, dirZ: 0, length: 1 }, { depth: 1, roads: ['south', 'north'] }),
  // Southbound (away from the start line's side) is the way to Bogotá.
  thing('road-sign', front(highway(150, HIGHWAY - 13), highway(150, HIGHWAY + 13)), { label: 'BOGOTÁ|ZIPAQUIRÁ', depth: 1 }),
  thing('road-sign', front(highway(-150, HIGHWAY - 13), highway(-150, HIGHWAY + 13)), { label: 'AUTÓDROMO|TOCANCIPÁ', depth: 1 }),
  // --- The main straight: stands towards the highway, the paddock and race control on the inside
  { type: 'grandstand', path: 'main', from: 6, to: 74, side: 'right', tiers: 9, seats: TRICOLOUR },
  { type: 'grandstand', path: 'main', from: 82, to: 150, side: 'right', tiers: 9, seats: TRICOLOUR },
  thing('colombia-flags', along(160, 226, 13.5), { depth: 1 }),
  thing('sombrero', inside(26, 52, 14), { depth: 26 }),
  thing('trucks', inside(-34, 20, 18), { depth: 14 }),
  { type: 'ground', points: spots([infield(-44, 12), infield(60, 12), infield(60, 44), infield(-44, 44)]), colour: '#918f8a' },
  thing('colombia-flags', inside(62, 84, 13), { depth: 1 }),
  // --- The town
  ...town,
  thing('white-church', churchAt, { depth: 17 }),
  { type: 'ground', points: spots([[242, 200], [286, 200], [298, 226], [280, 244], [240, 246], [228, 226]]), colour: '#b9a68a' },
  thing('jeeps', front([240, 240], [250, 240]), { points: spots([[240, 232], [247, 230], [286, 230]]), depth: 1 }),
  // The chapel on the hill, like Monserrate over Bogotá.
  thing('white-church', front([407, 52], [389, 52]), { depth: 17 }),
  // --- Coffee inside the lap and on the hill behind the jump, with the farm between
  thing('coffee', front([350, 424], [424, 498]), { depth: 48 }),
  thing('coffee', front([425, 578], [765, 578]), { depth: 125, points: spots([[644, 662]]) }),
  thing('finca', front([633, 656], [655, 656]), { depth: 11 }),
  thing('silletas', facing(jokerPath, 92, 134, 'left', 15), { depth: 1 }),
  thing('wax-palms', { x: 0, z: 0, dirX: 1, dirZ: 0 }, { length: 27, depth: 1, points: spots(palms) }),
  thing('greenhouses', front([800, 560], [900, 480]), { depth: 70 }),
  thing('greenhouses', front([-40, 470], [70, 600]), { depth: 60 }),
  // --- Painted kerbs in the flag's colours
  ...([[T.t3 - 24, T.t3 + 26, 'left'], [T.t4 - 16, T.t4 + 24, 'left'], [T.t5 - 18, T.t5 + 22, 'right'], [T.t10 - 44, T.t10 + 34, 'left']] as [number, number, Side][]).map(([from, to, side]) => ({ type: 'kerb', path: 'main', from, to, side, width: 1.3, colours: ['#fcd116', '#1b479c', '#ce1126'] })),
  // --- Barriers
  ...both('main', 0, sMain(372, 518), 'concrete', { banners: true, fence: true }),
  ...both('start', 0, S - 58, 'concrete', { banners: true, fence: true }),
  barrier('main', T.t1 - 66, T.t1 + 14, 'right', 'tyres', TYRES),
  barrier('main', T.t3 - 34, T.t3 + 40, 'right', 'tyres', TYRES),
  barrier('main', T.t4 - 30, T.t4 + 30, 'right', 'tyres', TYRES),
  barrier('main', T.t6 - 34, T.t6 + 26, 'right', 'tyres', TYRES),
  barrier('main', T.t7 - 26, T.t7 + 26, 'left', 'tyres', TYRES),
  barrier('main', T.t8 - 30, T.t8 + 26, 'right', 'tyres', TYRES),
  barrier('main', T.t9 - 24, T.t10 + 28, 'right', 'blocks', WALL),
  barrier('main', T.t9 + 6, T.t10 - 4, 'left', 'blocks', WALL),
  // --- Spectators standing at the fences
  { type: 'crowd', path: 'main', from: jump.s - 34, to: jump.s + 26, side: 'right', depth: 9 },
  { type: 'crowd', path: 'main', from: T.t3 - 6, to: T.t3 + 70, side: 'right', depth: 6 },
  { type: 'crowd', path: 'main', from: T.t6 - 30, to: T.t6 + 40, side: 'right', depth: 7 },
  { type: 'crowd', path: 'main', from: T.t8 - 30, to: T.t8 + 24, side: 'right', depth: 7 },
];
const track: TrackDef = {
  id: 'track-24',
  name: 'Colombia',
  notes: 'The Autódromo de Tocancipá near Bogotá, traced from satellite pictures, with dirt sections of our own (tracks/source/track-24-layout.png). Built by scripts/make-track-24.ts.',
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: jokerSurfaces, start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: ground.level, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: [jump.ridge] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 60, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: jump.s, note: 'In the south field, below the coffee hill' }],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const dirt = dirtRuns.reduce((v, [a, b]) => v + b - a, 0) / mainPath.length;
console.log(`main ${L} m, ${(dirt * 100).toFixed(0)}% dirt, joker ${J} m, ${ground.bumps.length} bumps, ${town.length} houses, ${palms.length} wax palms`);
console.log('turns', T, 'jump', jump.s);
for (const l of scenery as { style?: string; type: string; x: number; z: number; dirX: number; dirZ: number; length: number; depth: number; points?: P[] }[]) {
  if (l.type !== 'landmark' || ['traffic', 'coffee'].includes(l.style!)) continue;
  const pts: P[] = l.points ?? [0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 1].map((v): P => [l.x + l.dirX * l.length * u - l.dirZ * l.depth * v, l.z + l.dirZ * l.length * u + l.dirX * l.depth * v]));
  const near = Math.min(...pts.map(([x, z]) => clear(x + START_LINE[0], z + START_LINE[1])));
  if (near < 5) console.log(`  ${l.style} at ${round(l.x + START_LINE[0], 0)},${round(l.z + START_LINE[1], 0)}: ${near.toFixed(1)} m from the road`);
}
