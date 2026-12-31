/**
 * npx tsx scripts/make-track-26.ts
 *
 * Builds tracks/track-26.json: Mont Saint-Michel, France. A fantasy circuit:
 * off the causeway through the King's Gate, up a cobbled road round the mount
 * to a terrace below the abbey, down the steep west ramp, off a kicker onto
 * the wet sand of the bay at low tide, and back through the river Couesnon.
 * Luke picked this layout ("The Pilgrim's Climb", tracks/source/track-26-layout.png)
 * and asked for strong passing places, so the lap has three long straights that
 * each end in a slow, wide corner.
 *
 * Positions below are metres on a plan with x east and z south; `at` moves them
 * so the start line is the origin. The mount is bigger than the real one, so
 * that a road fits on it.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Track } from '../src/track/track';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { control, dist, eased, GroundFit, nearest, resampled, round, rounded, smoothed, unit, type Corner, type P } from './lib/trackDesign';

const OUT = resolve(import.meta.dirname, '../tracks/track-26.json');

/** The middle of the mount, under the abbey's spire. */
const MOUNT: P = [300, 235];
/** The causeway runs north along this x to the gate. */
const CAUSEWAY_X = 300;
const START_LINE: P = [CAUSEWAY_X, 490];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);

const MAIN_WIDTH = 18;
const JOKER_WIDTH = 12;
/** Heights above the sand (m). */
const SAND = 0.4;
const CAUSEWAY = 4;
const GATE = 6;
const TERRACE = 26;
const KICKER = 1;
const SEA_LEVEL = -1.2;

// The places the lap is built from.
const GATE_TURN: P = [300, 340];
const TOP: P = [210, 128];
const RAMP_BEND: P = [188, 262];
const KICK: P = [140, 322.6];
const HAIRPIN: P = [30, 461];
const LAST: P = [CAUSEWAY_X, 540];

// The lap, from the line: up the causeway, through the gate, round the east and north of the mount,
// the terrace, the west ramp, the jump, the sand hairpin in the river, and the long sand straight back.
const MAIN = corners([
  [...START_LINE, 0],
  [...GATE_TURN, 24], [372, 318, 34], [420, 250, 40], [395, 172, 40], [335, 128, 36],
  [...TOP, 10], [...RAMP_BEND, 70], [...HAIRPIN, 14], [...LAST, 12],
]);
// The joker swings wide of the hairpin, out across the river.
const JOKER_OUT: P = [100, 373];
const JOKER_IN: P = [215, 515];
const JOKER: Corner[] = corners([[0, 482, 26], [48, 572, 30]]);
// The grid stands on the causeway and joins the lap 10 m before the line.
const SPUR_END: P = [CAUSEWAY_X, 500];
const SPUR: Corner[] = corners([[CAUSEWAY_X, 650, 0], [...SPUR_END, 0]]);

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
  const line: Corner[] = [[...mainLine[out], 0], [...mainLine[out + 10], 40], ...JOKER, [...mainLine[back], 0]];
  return eased(resampled(rounded(line, false), false), 2, false);
})();
const startLine = resampled(rounded(SPUR, false), false);

const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: control(jokerLine, false) });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: control(startLine, false) });
const L = Math.floor(mainPath.length);
const J = Math.floor(jokerPath.length);
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
const sJoker = (x: number, z: number) => Math.round(jokerPath.project(...at(x, z)).s);

// --- Heights --------------------------------------------------------------------------

/** Places round the lap, as distances along it. */
const S = {
  gate: sMain(CAUSEWAY_X, 374),
  gateTurn: sMain(318, 334),
  ramparts: sMain(420, 250),
  north: sMain(395, 172),
  terrace: sMain(335, 128),
  top: sMain(...TOP),
  rampBend: sMain(...RAMP_BEND),
  kick: sMain(...KICK),
  hairpin: sMain(...HAIRPIN),
  ford: sMain(140, 494),
  slipway: sMain(262, 529),
  last: sMain(...LAST),
};
const through = (pts: [number, number][], q: number) => {
  const k = pts.findIndex((p) => p[0] >= q);
  if (k <= 0) return pts[k < 0 ? pts.length - 1 : 0][1];
  const [a, b] = [pts[k - 1], pts[k]];
  return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]);
};
/** The causeway, the climb and the sand, by distance along the lap; soft. */
const LAND: [number, number][] = [
  [0, CAUSEWAY], [S.gate - 40, CAUSEWAY + 0.4], [S.gate, GATE], [S.gateTurn, GATE + 1], [S.ramparts, 13], [S.north, 18.5], [S.terrace, 23], [S.terrace + 40, TERRACE - 0.6], [S.top - 12, TERRACE], [S.top + 12, TERRACE],
  [S.rampBend, 12], [S.kick - 34, 4.2],
  [S.kick + 60, SAND + 0.2], [S.hairpin - 30, SAND], [S.hairpin, 0.25], [S.ford, 0.25], [S.slipway - 14, SAND + 0.1], [S.last - 6, CAUSEWAY - 0.6], [S.last + 16, CAUSEWAY], [L, CAUSEWAY],
];
/** The foot of the ramp, the kicker and the landing, by distance from the kicker's lip; crisp. */
const JUMP: [number, number][] = [[-34, 4.2], [-24, 3.5], [-12, 3.5 + KICKER * 0.25], [0, 3.5 + KICKER], [3, 1.9], [10, 1.2], [24, 0.9], [60, SAND + 0.2]];
const soft = smoothed(mainLine.map((_, i) => through(LAND, i)), 8, true);
const mainHeight = smoothed(mainLine.map((_, i) => (i >= S.kick - 34 && i <= S.kick + 60 ? through(JUMP, i - S.kick) : soft[i])), 0.7, true).map((h) => round(h, 3));
const ease = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
/** The joker is level with the lap where they meet and dips into the river between. */
const jokerHeight = jokerLine.map((_, i) => {
  const t = i / (jokerLine.length - 1);
  const [a, b] = [mainHeight[nearest(mainLine, jokerLine[0])], mainHeight[nearest(mainLine, jokerLine[jokerLine.length - 1])]];
  return round(a + (b - a) * ease(t * 3) - 0.15 * Math.sin(Math.PI * t) ** 2, 3);
});
const startHeight = startLine.map(() => CAUSEWAY);

/** Road heights every 4 m or so, for roads that are flat from side to side. */
const profile = (heights: number[], closed: boolean) => {
  const n = Math.round(heights.length / 2);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => round(heights[Math.min(heights.length - 1, Math.round((i * (closed ? heights.length : heights.length - 1)) / n))], 3));
};
const profiles = { main: profile(mainHeight, true), joker: profile(jokerHeight, false), start: profile(startHeight, false) };

// The land away from the roads: flat sand, and the rock of the mount inside the ring of road.
const ground = new GroundFit(SAND);
const rock = (x: number, z: number, r: number, h: number) => ground.bumps.push({ x: at(x, z)[0], z: at(x, z)[1], r, h });
rock(296, 228, 62, 34);
rock(298, 230, 40, 24);
rock(300, 236, 96, 12);
rock(262, 218, 44, 8);
rock(336, 262, 46, 6);
// The little rock the chapel stands on, north-west of the mount.
rock(150, 96, 12, 5);

// --- Surfaces -----------------------------------------------------------------------------
// Cobbles and the causeway count as asphalt; the wet sand as dirt.
const surfaces: SurfaceRun[] = [
  { from: 0, to: S.kick + 4, type: 'asphalt' },
  { from: S.kick + 4, to: S.last - 8, type: 'dirt' },
  { from: S.last - 8, to: round(mainPath.length), type: 'asphalt' },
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
/** A place on the mount: `r` metres from its middle on the bearing `deg` (0 east, 90 south). */
const polar = (deg: number, r: number): P => [MOUNT[0] + Math.cos((deg * Math.PI) / 180) * r, MOUNT[1] + Math.sin((deg * Math.PI) / 180) * r];
const ring = (r: number, from: number, to: number, step = 6): P[] => {
  const n = Math.max(1, Math.round(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => polar(from + ((to - from) * i) / n, r));
};

/** The low-tide line far out in the bay, west to east with the land on its right. */
const SHORE: P[] = [[-2600, -260], [-900, -210], [-300, -150], [-60, -110], [120, -124], [300, -96], [470, -128], [640, -104], [900, -170], [1600, -240], [3200, -300]];
/** The Couesnon and the tide channels: [width, course], each running downstream. */
const RIVER: [number, P[]][] = [
  [15, [[176, 900], [182, 740], [172, 640], [160, 560], [140, 500], [100, 474], [44, 458], [8, 410], [2, 310], [24, 210], [24, 120], [50, 20], [40, -110]]],
  [7, [[-200, 470], [-110, 440], [-40, 426], [8, 410]]],
  [8, [[620, 620], [560, 470], [528, 330], [540, 200], [520, 60], [530, -100]]],
  [5, [[700, 300], [610, 250], [540, 200]]],
];
/** Damp sand round the mount, darker than the dry flats. */
const WET: P[] = [...ring(215, 0, 354, 12), polar(0, 215)];
/** The salt meadows south of the bay, either side of the causeway. */
const MEADOW_WEST: P[] = [[-2600, 640], [-600, 600], [-200, 612], [60, 596], [130, 640], [140, 760], [120, 1400], [-2600, 1600]];
const MEADOW_EAST: P[] = [[3200, 600], [900, 560], [640, 588], [470, 566], [430, 610], [420, 760], [440, 1400], [3200, 1600]];
const PADDOCK = { x0: at(326, 0)[0], z0: at(0, 556)[1], x1: at(446, 0)[0], z1: at(0, 640)[1] };

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'normandy', loose: 'sand' },
  { type: 'clouds', count: 9 },
  { type: 'coast', shore: spots(SHORE), seaward: [0, -1], level: SEA_LEVEL, colour: '#6f9aa6', shallows: '#b9d3cf', shelf: 0.05, surf: spots(SHORE.slice(2, 9)) },
  { type: 'ground', points: spots(ring(62, 0, 354, 15)), colour: '#8c8679' },
  { type: 'ground', points: spots(ring(146, 0, 354, 12)), colour: '#8f9c68' },
  { type: 'ground', points: spots(WET), colour: '#b9ad94' },
  { type: 'ground', points: spots(MEADOW_WEST), colour: '#9aa86a' },
  { type: 'ground', points: spots(MEADOW_EAST), colour: '#9aa86a' },
  ...RIVER.map(([width, course]) => landmark('river-channel', course, width)),
  // --- The mount: the abbey on its rock, the village under it, the ramparts round the south and east, and the gate
  { type: 'landmark', style: 'mont-abbey', ...front([338, 262], [258, 262]), depth: 66 },
  // Along the lap from the gate round to the top of the west ramp (`length` m out from its middle, a bastion every `depth` m), and west of the gate
  { type: 'landmark', style: 'mont-ramparts', x: at(...GATE_TURN)[0], z: at(...GATE_TURN)[1], dirX: 1, dirZ: 0, length: 17, depth: 62, points: [[round(S.gate + 16), round(S.rampBend - 10)]] },
  landmark('mont-ramparts', ring(141, 97, 150), 1, 58),
  landmark('mont-village', [...ring(126, 100, 150, 5), ...ring(100, -50, 165, 5), ...ring(84, -40, 170, 6.5), ...ring(68, -30, 175, 8), ...ring(52, 10, 170, 11)], 1),
  landmark('mont-woods', [...ring(84, 190, 320, 9), ...ring(66, 180, 330, 12), ...ring(132, 200, 300, 6), ...ring(145, 160, 290, 7)], 7),
  { type: 'landmark', style: 'kings-gate', ...front([CAUSEWAY_X - 11, 374], [CAUSEWAY_X + 11, 374]), depth: 7 },
  { type: 'landmark', style: 'mont-chapel', ...front([146, 99], [154, 93]), depth: 5 },
  // --- The causeway, the paddock in the old car park beside it, and the way out to the grid
  { type: 'paddock', ...PADDOCK },
  { type: 'landmark', style: 'car-park', ...front([332, 652], [444, 652]), depth: 40 },
  { type: 'landmark', style: 'france-flags', ...front([CAUSEWAY_X + 13, 470], [CAUSEWAY_X + 13, 400]), depth: 1 },
  { type: 'landmark', style: 'france-flags', ...front([CAUSEWAY_X - 13, 400], [CAUSEWAY_X - 13, 470]), depth: 1 },
  // --- Fans: stands on the forecourt and by the last corner, the ramparts, the terrace, and the sand by the jump
  { type: 'landmark', style: 'bleachers', ...front([CAUSEWAY_X + 16, 470], [CAUSEWAY_X + 16, 400]), depth: 12, tiers: 8 },
  { type: 'landmark', style: 'bleachers', ...front([200, 528], [270, 549]), depth: 12, tiers: 8 },
  { type: 'landmark', style: 'bleachers', ...front([104, 428], [146, 450]), depth: 11, tiers: 7 },
  crowd('main', S.ramparts - 60, S.ramparts + 50, 'left', 5),
  crowd('main', S.terrace, S.top - 14, 'left', 6),
  crowd('main', S.kick + 14, S.kick + 80, 'left', 7),
  crowd('main', S.hairpin + 40, S.ford + 40, 'left', 6),
  // --- What lives on the salt meadows
  landmark('salt-sheep', [[60, 660], [-40, 640], [20, 720], [500, 640], [560, 610], [620, 680], [480, 720]], 9),
  // --- Barriers: the ramparts and house fronts are the walls on the mount; nothing in the air off the kicker
  ...both('main', S.kick - 6, S.kick + 40, 'none'),
];

const track: TrackDef = {
  id: 'track-26',
  name: 'Mont Saint-Michel',
  notes: "France: a fantasy lap of Mont Saint-Michel. Off the causeway through the King's Gate, up the cobbles round the mount to the terrace below the abbey, down the west ramp, a jump onto the sand of the bay and back through the Couesnon (tracks/source/track-26-layout.png). Built by scripts/make-track-26.ts.",
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: control(mainLine, true) },
    joker: { closed: false, width: JOKER_WIDTH, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: surfaces, joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: round(startPath.length), type: 'asphalt' }] },
  elevation: { plane: { h0: SAND, dhdx: 0, dhdz: 0 }, bumps: ground.bumps, profiles, ridges: [], banks: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 30, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [{ path: 'main', s: S.kick, note: 'Off the foot of the west ramp, onto the sand' }],
  fords: [
    { path: 'main', from: S.hairpin - 16, to: S.hairpin + 22 },
    { path: 'main', from: S.ford - 12, to: S.ford + 12 },
    { path: 'joker', from: sJoker(22, 440) - 14, to: sJoker(22, 440) + 14 },
    { path: 'joker', from: sJoker(158, 535) - 12, to: sJoker(158, 535) + 12 },
  ],
  cameras: [],
  scenery,
};
writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');

const built = new Track(track);
const hard = (S.kick + 4 + mainPath.length - (S.last - 8)) / mainPath.length;
console.log(`main ${L} m, ${(hard * 100).toFixed(0)}% cobbles and causeway, joker ${J} m (replaces ${built.jokerBypassedLength.toFixed(0)} m), spur ${startPath.length.toFixed(0)} m`);
const grades = mainHeight.map((h, i) => (mainHeight[(i + 5) % mainHeight.length] - h) / 5);
console.log(`heights ${Math.min(...mainHeight)} to ${Math.max(...mainHeight)} m, steepest climb ${(Math.max(...grades) * 100).toFixed(1)}%, steepest fall ${(Math.min(...grades) * 100).toFixed(1)}%`);
console.log('places', S);
