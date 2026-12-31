/**
 * npx tsx scripts/make-track-27.ts
 *
 * Builds tracks/track-27.json: Pikes Peak, Colorado. A fantasy circuit on the
 * summit: up the hill climb's last switchback on tarmac to its finish line,
 * over the very top on gravel with a jump, and back down the far side beside
 * the cog railway. Luke asked for clear places to pass (three long straights
 * into slow corners) and a joker along the edge of the drop. The drawing he
 * picked is tracks/source/track-27-layout.png.
 *
 * Positions below are metres on that drawing, x right and z down; `at` moves
 * them so the start line is the origin. Heights are metres above the line.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Track } from '../src/track/track';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P, type Sample } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-27.json');

const START_LINE: P = [276, 520];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 16;
const JOKER_WIDTH = 12;
/** The land far below the summit, where the fitted ground ends. */
const FLOOR = -110;

// The lap, from the line: the start straight, two true switchbacks (each one sharp corner of the drawing, so the
// legs fold back on each other at about 17 and 48 degrees), the final ramp, the left at
// the hill climb's finish line, over the top, round the boulder field, and the long descent to the bottom hairpin.
const MAIN = corners([
  [...START_LINE, 0],
  [575, 520, 17], [262, 427, 17], [424, 330, 30], [428, 190, 45], [262, 112, 45], [67, 552, 22], [128, 556, 30], [185, 520, 50],
]);
// The joker leaves after the finish-line corner and runs round the top along the lip of the drop.
const JOKER_OUT: P = [426, 222];
const JOKER_IN: P = [244, 152];
const JOKER: Corner[] = corners([[466, 160, 32], [434, 90, 36], [300, 86, 40]]);
// The grid stands on its own spur out of the paddock, and joins the lap 10 m before the line.
const SPUR: Corner[] = corners([[74, 606, 0], [150, 606, 45], [225, 520, 45], [266, 520, 0]]);
/** The lip of the drop, north and east of the summit. */
const EDGE: P[] = [[150, -150], [185, -10], [236, 66], [380, 70], [454, 102], [484, 168], [494, 300], [546, 420], [575, 480], [640, 700]];
/** The top of the jump, on the straight over the summit. */
const CREST: P = [360, 158];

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
  const line: Corner[] = [[...mainLine[out], 0], [...mainLine[out + 10], 26], ...JOKER, [...mainLine[back - 12], 30], [...mainLine[back], 0]];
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
  switchIn: sMain(445, 520),
  switchOut: sMain(445, 481),
  rampFoot: sMain(290, 432),
  ramp: sMain(343, 378),
  rampTop: sMain(420, 262),
  finish: sMain(425, 222),
  crest: sMain(...CREST),
  boulders: sMain(300, 131),
  farSide: sMain(230, 184),
  railway: sMain(130, 410),
  hairpin: sMain(98, 554),
  hairIn: sMain(84, 514),
  hairOut: sMain(152, 541),
  back: sMain(215, 520),
};
const through = (pts: [number, number][], q: number) => {
  const k = pts.findIndex((p) => p[0] >= q);
  if (k <= 0) return pts[k < 0 ? pts.length - 1 : 0][1];
  const [a, b] = [pts[k - 1], pts[k]];
  return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]);
};
const CLIMB: [number, number][] = [
  [0, 0], [S.switchIn, 1.5], [S.switchOut, 6.5], [S.rampFoot - 30, 10.5], [S.rampFoot + 20, 13], [S.ramp, 14.5], [S.rampTop, 25.5], [S.finish, 29],
  [S.crest - 12, 31.6], [S.crest + 40, 31.2], [S.boulders + 40, 30], [S.farSide, 27], [S.railway, 8], [S.hairpin, 2], [S.back, 0.4], [L, 0],
];
const mainHeight = smoothed(mainLine.map((_, i) => through(CLIMB, i)), 9, true).map((h) => round(h, 3));
const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** The joker is level with the lap where they meet, and dips a little along the rim between. */
const jokerHeight = jokerLine.map((_, i) => {
  const t = i / (jokerLine.length - 1);
  const [a, b] = [mainHeight[nearest(mainLine, jokerLine[0])], mainHeight[nearest(mainLine, jokerLine[jokerLine.length - 1])]];
  return round(a + (b - a) * ease(t) - 2.2 * Math.sin(Math.PI * t) ** 2, 3);
});
const startHeight = startLine.map((_, i) => round(-1.6 * (1 - ease((i - (startLine.length - 110)) / 90)), 3));

/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 2);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))], 3));
};
/**
 * The bottom hairpin leans into the bend (m per m; below 0 the right, outside edge is higher). It follows the road and
 * builds up and fades out over about 40 m, so there is no step on the way in or out.
 */
const BANK = -0.2;
const mainTilt = smoothed(mainLine.map((_, i) => (i > S.hairIn - 6 && i < S.hairOut + 6 ? BANK : 0)), 13, true).map((t) => round(Math.abs(t) < 0.004 ? 0 : t, 3));
const tilts = { main: profile(mainTilt, true) };
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };

// The mountain away from the roads: level with the roads inside the lap, falling away outside it, and a wall of rock beyond the lip.
const inside = (poly: P[], x: number, z: number) =>
  poly.reduce((odd, [xi, zi], i) => {
    const [xj, zj] = poly[(i + poly.length - 1) % poly.length];
    return zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi ? !odd : odd;
  }, false);
const edgeLine = resampled(EDGE.map(([x, z]) => at(x, z)), false, 4);
const SKY: P[] = [...EDGE.map(([x, z]) => at(x, z)), at(900, 700), at(900, -150)];
/** How far past the lip a spot is (m); 0 on the mountain. */
const overEdge = (x: number, z: number) => (inside(SKY, x, z) ? dist(edgeLine[nearest(edgeLine, [x, z])], [x, z]) : 0);
const ground = new GroundFit(FLOOR);
{
  const routes: [P[], number[]][] = [[mainLine, mainHeight], [jokerLine, jokerHeight], [startLine, startHeight]];
  const road: Sample[] = routes.flatMap(([line, heights]) => line.flatMap(([x, z], i) => (i % 3 ? [] : [{ x, z, h: heights[i], w: 2 }])));
  const thin = road.filter((_, i) => i % 3 === 0);
  const lapPoly = mainLine.filter((_, i) => i % 8 === 0);
  const land: Sample[] = [];
  const [x0, z0] = at(-90, -90);
  const [x1, z1] = at(680, 720);
  for (let x = x0; x <= x1; x += 10)
    for (let z = z0; z <= z1; z += 10) {
      let [sum, weight, near] = [0, 0, Infinity];
      for (const r of thin) {
        const d2 = (r.x - x) ** 2 + (r.z - z) ** 2;
        near = Math.min(near, d2);
        const w = 1 / (d2 * d2 + 1);
        sum += w * r.h;
        weight += w;
      }
      const d = Math.sqrt(near);
      if (d < 13) continue;
      const over = overEdge(x, z);
      // Inside the lap the ground stays with the roads; outside it the mountain falls away, and past the lip it drops.
      const fall = inside(lapPoly, x, z) ? 0 : 0.32 * Math.max(0, d - 22);
      land.push({ x, z, h: Math.max(FLOOR, sum / weight - fall - Math.min(80, over * 2.6)), w: 1 });
    }
  ground.add([...land, ...road], 40, 48, 0.3);
  // Fine bumps only where the lip is steep.
  ground.add([...land, ...road], 14, 16, 0.06, (x, z) => x > x0 && x < x1 && z > z0 && z < z1 && dist(edgeLine[nearest(edgeLine, [x, z])], [x, z]) < 28);
}

// --- Surfaces -----------------------------------------------------------------------------
const surfaces: SurfaceRun[] = [
  { from: 0, to: S.finish, type: 'asphalt' },
  { from: S.finish, to: S.back, type: 'dirt' },
  { from: S.back, to: round(mainPath.length), type: 'asphalt' },
];

// --- Scenery ------------------------------------------------------------------------------
type Side = 'left' | 'right';
const spots = (list: P[]): P[] => list.map(([x, z]) => at(x, z));
/** A landmark whose front runs from a to b; its depth goes to the right of that direction. */
const front = (a: P, b: P) => ({ x: at(...a)[0], z: at(...a)[1], dirX: round(unit(a, b)[0], 4), dirZ: round(unit(a, b)[1], 4), length: round(dist(a, b)) });
const landmark = (style: string, points: P[], length = 1, depth = 1) => ({ type: 'landmark', style, x: at(...points[0])[0], z: at(...points[0])[1], dirX: 1, dirZ: 0, length, depth, points: spots(points) });
const barrier = (path: string, from: number, to: number, side: Side, style: string, more: object = {}) => ({ type: 'barrier', path, from, to, side, style, gap: 3, ...more });
const crowd = (path: string, from: number, to: number, side: Side, depth: number) => ({ type: 'crowd', path, from, to, side, depth });
const PADDOCK = { x0: at(-36, 0)[0], z0: at(0, 572)[1], x1: at(70, 0)[0], z1: at(0, 630)[1] };

const scenery = [
  { type: 'theme', name: 'pikes', loose: 'gravel' },
  { type: 'clouds', count: 4 },
  landmark('cloud-sea', [[300, 250]], 2600, -70),
  // --- What stands on the summit
  { type: 'landmark', style: 'summit-house', ...front([266, 205], [340, 205]), depth: 38 },
  landmark('cog-railway', [[-200, 1100], [-80, 612], [10, 440], [98, 236]], 1),
  { type: 'landmark', style: 'summit-sign', ...front([330, 176], [344, 182]), depth: 2 },
  { type: 'landmark', style: 'finish-arch', ...front([414, 238], [438, 240]), depth: 2 },
  landmark('boulders', [[210, 100], [190, 120], [250, 96], [120, 170], [110, 240], [200, 300], [215, 330], [330, 380], [360, 395], [300, 470], [345, 470], [500, 360], [505, 470], [130, 560], [395, 150], [330, 110], [470, 250], [215, 250], [385, 255], [520, 560], [330, 590], [420, 580]], 3.2),
  landmark('boulders', [[224, 96], [180, 135], [118, 200], [205, 318], [348, 388], [322, 472], [512, 380], [84, 400], [380, 140], [475, 235], [230, 262], [300, 560], [470, 570]], 1.6),
  landmark('marmots', [[205, 108], [336, 384], [116, 186], [392, 146]]),
  landmark('bighorns', [[40, 300], [34, 316], [520, 410], [28, 322]]),
  // --- The paddock: a car park at the foot of the last climb
  { type: 'paddock', ...PADDOCK },
  { type: 'landmark', style: 'car-park', ...front([-32, 578], [66, 578]), depth: 46 },
  landmark('usa-flags', [[136, 620], [168, 620], [208, 572], [228, 546]], 11),
  // --- Fans: stands at the three places to pass, and on the rocks round the top
  { type: 'landmark', style: 'bleachers', ...front([430, 538], [300, 538]), depth: 12, tiers: 8 },
  { type: 'landmark', style: 'bleachers', ...front([330, 410], [400, 368]), depth: 11, tiers: 7 },
  { type: 'landmark', style: 'bleachers', ...front([197, 300], [136, 438]), depth: 11, tiers: 8 },
  { type: 'landmark', style: 'bleachers', ...front([275, 170], [315, 186]), depth: 9, tiers: 5 },
  crowd('main', S.switchIn - 20, S.switchOut + 20, 'left', 7),
  crowd('main', S.crest - 10, S.crest + 60, 'left', 6),
  crowd('main', S.hairpin - 30, S.back, 'right', 6),
  // --- Steel rails wherever there is a drop beside the road
  barrier('joker', 30, J - 30, 'right', 'armco'),
  barrier('main', S.rampTop - 40, S.finish + 10, 'right', 'armco'),
  barrier('main', S.switchIn - 30, S.switchOut + 30, 'left', 'armco'),
  barrier('main', S.farSide - 40, S.hairpin + 40, 'right', 'armco'),
];

const ux = unit(at(428, 190), at(300, 130));
const track: TrackDef = {
  id: 'track-27',
  name: 'Pikes Peak',
  notes: "Colorado: a fantasy circuit on the summit of Pikes Peak. Up the hill climb's last switchback to its finish line, over the top with a jump, and down the far side beside the cog railway; the joker runs along the lip of the drop (tracks/source/track-27-layout.png). Built by scripts/make-track-27.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: {
    plane: { h0: FLOOR, dhdx: 0, dhdz: 0 },
    bumps: ground.bumps,
    profiles,
    tilts,
    ridges: [{ x: at(...CREST)[0], z: at(...CREST)[1], dirX: round(ux[0], 4), dirZ: round(ux[1], 4), h: 1.1, up: 10, down: 30, halfWidth: 9.5, edge: 5 }],
    banks: [],
  },
  tiltGrip: [{ path: 'main', from: S.hairIn, to: S.hairOut, grip: 1.2 }],
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 75, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: S.crest, note: 'Over the very top of the mountain, in front of the Summit House' }],
  cameras: [],
  scenery: scenery as TrackDef['scenery'],
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const built = new Track(track);
const asphalt = S.finish + (mainPath.length - S.back);
console.log(`main ${L} m, ${((asphalt / mainPath.length) * 100).toFixed(0)}% asphalt, joker ${J} m (replaces ${built.jokerBypassedLength.toFixed(0)} m), spur ${startPath.length.toFixed(0)} m, ${ground.bumps.length} bumps`);
console.log('places', S);
