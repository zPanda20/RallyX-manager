/**
 * Scenery tags for track 9 (Hong Kong): the event ground on the Central
 * Harbourfront, Victoria Harbour, the wheel and the skyline. Called by
 * scripts/trace-track-09.ts with positions in map px (`at` turns them into metres).
 */
import { createRng } from '../../src/sim/rng';
import type { HarbourTag, Tower } from '../../src/track/scenery';
import type { TrackDef } from '../../src/track/trackTypes';

type P = [number, number];
type Side = 'left' | 'right';

export interface Layout {
  at(x: number, y: number): P;
  /** Stations along the lap (m). */
  S: Record<'t1' | 't2' | 't3' | 'hairpin' | 'hairpinEnd' | 't5' | 't6' | 'split' | 't7' | 'merge', number>;
  /** Lengths of the lap, joker and start spur (m). */
  L: number;
  J: number;
  startLength: number;
  sMain(x: number, y: number): number;
  sStart(x: number, y: number): number;
  /** Half the room between the two sides of the shared wall (m). */
  sharedGap: number;
}

const DIRT = '#a08361';
const PAVING = '#8b8a86';
const GRASS = '#6f9350';

export function hongKongScenery({ at, S, L, J, startLength, sMain, sStart, sharedGap }: Layout): TrackDef['scenery'] {
  const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
  /** A landmark whose front runs from a to b (px); it faces left of that direction. */
  const front = (a: P, b: P) => {
    const [ax, az] = at(...a);
    const [bx, bz] = at(...b);
    const l = Math.hypot(bx - ax, bz - az);
    return { x: ax, z: az, dirX: round((bx - ax) / l, 4), dirZ: round((bz - az) / l, 4), length: round(l) };
  };
  const ground = (points: P[], colour: string, planted = false) => ({ type: 'ground', points: points.map((p) => at(...p)), colour, ...(planted ? { planted } : {}) });
  const wall = (from: number, to: number, side: Side, more: object = {}, path = 'main') => ({ type: 'barrier', path, from, to, side, style: 'concrete', gap: 2.2, banners: true, ...more });
  const tyres = (from: number, to: number, side: Side, gap = 2) => ({ type: 'barrier', path: 'main', from, to, side, style: 'tyres', gap, colours: ['red', 'white'], block: 5 });
  const kerb = (from: number, to: number, side: Side) => ({ type: 'kerb', path: 'main', from, to, side, width: 1.3, colours: ['red', 'white'], stripe: 2 });
  const fence = { fence: true };

  /** Where the shared wall starts on the way out, and where it ends on the way back. */
  const wallFrom = sMain(388, 472.5);
  const wallTo = sMain(388, 502.6);
  /** The end of the lap, where the joker and the grid straight run alongside. */
  const besideJoker = sMain(320, 304.8);
  const stub = sMain(534, 340);

  return [
    { type: 'theme', name: 'harbourfront' },
    { type: 'clouds', count: 16 },
    harbour(at),
    { type: 'skyline', towers: towers(round) },
    // --- The wheel, up by the piers, facing the event ground
    { type: 'landmark', style: 'ferris-wheel', ...front([146.5, 100.6], [227.5, 29.4]), depth: 20 },
    // --- Lung Wo Road carries on beyond both ends of the lap
    { type: 'circuit', id: 'road-east', points: ([[792, 455], [860, 440], [960, 416], [1060, 392], [1160, 368], [1240, 350]] as P[]).map((p) => at(...p)), width: 14, runoff: 0 },
    { type: 'circuit', id: 'road-west', points: ([[182, 492], [130, 484], [60, 474], [-20, 462], [-90, 452]] as P[]).map((p) => at(...p)), width: 13, runoff: 0 },
    // --- Ground: brown sand spread over the event ground, artificial turf for the crowd, parks with trees
    ground([[308, 243], [345, 255], [438, 271], [440, 281], [428, 296], [410, 296], [350, 276]], PAVING),
    ground([[292, 318], [325, 318], [325, 392], [305, 390], [284, 372], [281, 345]], PAVING),
    ground([[330, 324], [424, 360], [398, 447], [372, 447], [366, 425], [352, 404], [330, 392]], '#6d9148'),
    ground([[246, 205], [300, 217], [480, 248], [522, 260], [552, 288], [558, 325], [548, 350], [536, 372], [490, 378], [400, 349], [326, 322], [326, 393], [352, 404], [368, 440], [344, 442], [322, 420], [290, 417], [256, 388], [250, 345], [262, 300], [292, 286], [318, 278], [288, 250], [258, 230]], DIRT),
    ground([[352, 96], [400, 156], [470, 170], [800, 190], [800, 214], [610, 212], [470, 196], [380, 176], [336, 116]], GRASS, true),
    ground([[232, 526], [592, 522], [592, 598], [232, 604]], GRASS, true),
    ground([[790, 262], [872, 262], [960, 252], [1080, 210], [1172, 206], [1176, 330], [1080, 356], [1070, 388], [1002, 392], [990, 358], [798, 398]], GRASS, true),
    // --- The start: rallycross gantry over the grid, bleachers along the straight behind the fence
    { type: 'landmark', style: 'rx-gantry', label: 'Hong Kong', ...front([553.6, 367], [542.4, 399]), depth: 1.6 },
    { type: 'landmark', style: 'bleachers', ...front([410, 363], [536, 407]), tiers: 11, depth: 11 },
    { type: 'crowd', path: 'start', from: sStart(404, 334), to: startLength, side: 'left', depth: 14 },
    // --- Round the event ground: the covered stand outside turn 7, the screen inside turn 1, and tents by the service park (the promenade side stays open, so the harbour shows)
    { type: 'landmark', style: 'stand', ...front([570, 344], [567, 258]), depth: 13, tiers: 10 },
    { type: 'landmark', style: 'tents', ...front([760, 240], [604, 240]), depth: 7 },
    { type: 'crowd', path: 'main', from: S.split + 26, to: S.t7 - 34, side: 'left', depth: 4.5 },
    { type: 'landmark', style: 'screen', ...front([307, 336], [307, 362]), depth: 3 },
    // --- Lung Wo Road: a covered stand over the hairpin leg, bleachers across the road from it
    { type: 'landmark', style: 'stand', ...front([606, 519], [752, 501]), depth: 14, tiers: 11 },
    { type: 'landmark', style: 'bleachers', ...front([758, 429], [668, 437]), tiers: 8, depth: 8 },
    { type: 'landmark', style: 'flags', ...front([806, 420], [806, 500]), depth: 1 },
    { type: 'crowd', path: 'main', from: S.t5 + 30, to: S.t6 - 24, side: 'left', depth: 5 },
    { type: 'landmark', style: 'flags', ...front([318, 196], [400, 216]), depth: 1 },
    // --- The service park on the rest of the event ground
    { type: 'paddock', x0: at(622, 0)[0], z0: at(0, 262)[1], x1: at(764, 0)[0], z1: at(0, 350)[1] },
    { type: 'landmark', style: 'trucks', ...front([680, 366], [762, 366]), depth: 14 },
    // --- Kerbs on the street corners
    kerb(S.t3 - 8, S.t3 + 14, 'left'),
    kerb(S.t5 - 14, S.t5 + 12, 'right'),
    kerb(S.t5 + 14, S.t5 + 40, 'left'),
    kerb(S.t6 - 14, S.t6 + 12, 'right'),
    // --- Barriers. Lung Wo Road: one concrete wall between the way out and the way back
    { type: 'barrier', path: 'main', from: wallFrom, to: S.hairpin, side: 'right', style: 'shared', gap: sharedGap, colours: ['white', 'red'] },
    { type: 'barrier', path: 'main', from: S.hairpin, to: wallTo, side: 'right', style: 'none' },
    tyres(S.t3 - 10, wallFrom, 'right', 1.2),
    wall(S.t3 + 14, S.hairpin - 16, 'left', fence),
    tyres(S.hairpin - 16, S.hairpinEnd + 14, 'left'),
    wall(S.hairpinEnd + 14, S.t5 - 22, 'left', fence),
    tyres(S.t5 - 22, S.t5 + 14, 'left'),
    wall(S.t5 + 14, S.t6 - 18, 'left', fence),
    tyres(S.t6 - 18, S.t6 + 16, 'left'),
    wall(wallTo, S.split - 1, 'right', { banners: false }),
    // The event ground: concrete with sponsor cloths, as in the photos
    wall(S.t6 + 16, stub, 'left', fence),
    { type: 'barrier', path: 'main', from: stub, to: L, side: 'left', style: 'none' },
    wall(S.split + 18, stub, 'right', { gap: 1.4 }),
    { type: 'barrier', path: 'main', from: stub, to: L, side: 'right', style: 'none' },
    { type: 'barrier', path: 'main', from: 0, to: besideJoker, side: 'right', style: 'none' },
    wall(besideJoker, S.t3 - 10, 'right', fence),
    wall(0, S.t3 + 14, 'left'),
    wall(0, J, 'left', { gap: 1.2 }, 'joker'),
    wall(0, J, 'right', { gap: 1.2 }, 'joker'),
    wall(0, startLength, 'left', fence, 'start'),
    wall(0, startLength, 'right', {}, 'start'),
  ];
}

/** Victoria Harbour: the shore as on the map, carried on both ways, and Kowloon on the other side. */
function harbour(at: Layout['at']): TrackDef['scenery'][number] {
  const shore = ([
    [-6200, -1500], [-1500, -520], [-420, -200], [60, -48], [200, -45], [270, 0], [300, 38], [345, 80], [372, 118], [395, 138], [455, 153], [500, 168], [800, 174], [1025, 177], [1060, 160], [1200, 120],
    [1550, 60], [1800, -60], [2120, -80], [2260, 60], [2900, 90], [6400, 500],
  ] as P[]).map((p) => at(...p));
  const tag: HarbourTag = {
    shore,
    seaward: [0, -1],
    level: 1.2,
    farShore: [[-3600, -1900], [-1500, -1500], [-700, -1180], [-260, -1010], [120, -900], [420, -930], [820, -1060], [1700, -1080], [3600, -700]],
    boats: [
      { kind: 'ferry', x: 60, z: -330, yaw: 1.9 },
      { kind: 'ferry', x: 330, z: -560, yaw: -0.9 },
      { kind: 'junk', x: 175, z: -205, yaw: 1.35 },
      { kind: 'junk', x: -190, z: -470, yaw: 1.7 },
    ],
  };
  return { type: 'harbour', ...tag };
}

/** The skyline, in metres from the timing line: the famous towers by hand, the rest filled in at random. */
function towers(round: (v: number, d?: number) => number): Tower[] {
  const T = (x: number, z: number, w: number, d: number, h: number, style: Tower['style'], colour: string, accent?: string, yaw = 0): Tower => ({ x, z, w, d, h, style, colour, ...(accent ? { accent } : {}), ...(yaw ? { yaw } : {}) });
  const named: Tower[] = [
    // Central, west of the track: Two and One IFC, the Four Seasons, Exchange Square, Jardine House, The Center
    T(-400, -40, 56, 56, 412, 'crown', '#a9c0cf'),
    T(-505, 45, 46, 46, 210, 'crown', '#a3b8c5'),
    T(-560, -70, 62, 30, 190, 'box', '#b9c6cc', undefined, 0.3),
    T(-420, 150, 40, 40, 188, 'round', '#d3bdb0'),
    T(-480, 205, 40, 40, 188, 'round', '#d3bdb0'),
    T(-330, 215, 44, 44, 179, 'box', '#d9dad6'),
    T(-800, 60, 52, 52, 346, 'pyramid', '#8aa3b5', '#7f9ab0'),
    // Behind City Hall: HSBC, Standard Chartered, Cheung Kong Center, the Bank of China
    T(-300, 420, 56, 40, 179, 'setback', '#9aa4a8', '#c5cacc'),
    T(-365, 440, 36, 36, 185, 'setback', '#b3a08f'),
    T(-185, 400, 50, 50, 283, 'box', '#9fb0ba'),
    T(-60, 440, 54, 54, 330, 'facets', '#7f9db1', '#92afc0', 0.35),
    T(-120, 520, 46, 46, 206, 'setback', '#8b9fae'),
    // Admiralty: Lippo, Far East Finance (gold), the tower under bamboo and orange netting
    T(65, 445, 34, 34, 186, 'waist', '#7c95a6', '#66808f', 0.4),
    T(110, 480, 34, 34, 172, 'waist', '#7c95a6', '#66808f', 0.4),
    T(165, 420, 40, 32, 180, 'box', '#c9a560'),
    T(20, 330, 60, 34, 74, 'setback', '#d18a3c', '#c07a30'),
    // City Hall and the old barracks tower
    T(20, 190, 70, 26, 16, 'box', '#e6e4dc'),
    T(-45, 215, 22, 30, 46, 'box', '#e2e0d8'),
    T(150, 215, 44, 44, 113, 'waist', '#cbbcae', '#b7a899'),
    // Tamar: the government offices with their open door, CITIC Tower
    T(345, 225, 128, 34, 128, 'gate', '#7d95a3', '#6f8896', -0.18),
    T(275, 330, 50, 42, 126, 'box', '#8ca5b3'),
    T(455, 300, 50, 36, 140, 'box', '#aab7bd', undefined, 0.2),
    // Wan Chai: the convention centre on its point, Central Plaza, Hopewell Centre
    T(1000, -5, 190, 130, 46, 'wings', '#d9dcdd', undefined, 0.15),
    T(850, 330, 58, 58, 374, 'pyramid', '#c9a894', '#cfab95'),
    T(920, 240, 70, 40, 160, 'box', '#b5c0c5'),
    T(760, 210, 62, 34, 150, 'box', '#c5c8c6'),
    T(700, 640, 46, 46, 216, 'round', '#d6d0c4'),
    // Kowloon: the ICC on the left, the Cultural Centre and its clock tower opposite
    T(-560, -1330, 74, 74, 484, 'crown', '#9db4c3'),
    T(-470, -1420, 60, 40, 270, 'box', '#a4b6c0'),
    T(-660, -1440, 60, 40, 256, 'box', '#adb9bf'),
    T(170, -960, 120, 60, 24, 'box', '#d8c7b2'),
    T(95, -935, 8, 8, 44, 'pyramid', '#b0644c', '#b0644c'),
    T(420, -1060, 44, 44, 261, 'box', '#8fa5b2'),
  ];
  const rng = createRng(1997);
  const walls = ['#c9cbc8', '#b9c3c8', '#a8b5bd', '#d8d0c4', '#d0c3b6', '#9fb2bd', '#dedcd4', '#c4bab0', '#bccac6'];
  const out = [...named];
  /** Scatter `n` towers over an area, keeping clear of the ones already there. */
  const fill = (n: number, x0: number, x1: number, z0: number, z1: number, h0: number, h1: number, w0 = 26, w1 = 48) => {
    for (let k = 0, tries = 0; k < n && tries < n * 30; tries++) {
      const [x, z] = [x0 + rng() * (x1 - x0), z0 + rng() * (z1 - z0)];
      const [w, d] = [w0 + rng() * (w1 - w0), w0 + rng() * (w1 - w0)];
      if (out.some((t) => Math.hypot(t.x - x, t.z - z) < (Math.max(t.w, t.d) + Math.max(w, d)) * 0.62)) continue;
      const r = rng();
      const style = r < 0.72 ? 'box' : r < 0.95 ? 'setback' : 'round';
      out.push(T(round(x), round(z), round(w), round(d), round(h0 + rng() ** 1.6 * (h1 - h0)), style, walls[Math.floor(rng() * walls.length)], undefined, round((rng() - 0.5) * 0.5, 2)));
      k++;
    }
  };
  // The front row across the road: mid-rise blocks, kept off the junctions.
  fill(9, -260, 760, 235, 330, 30, 95, 30, 58);
  // Hong Kong Island: a denser, taller mass behind the front row, thinning out to both sides.
  fill(34, -760, 620, 540, 760, 110, 260);
  fill(30, 520, 1700, 330, 700, 80, 210);
  fill(22, -1700, -620, 120, 560, 90, 220);
  fill(14, -300, 700, 300, 560, 60, 150);
  // Kowloon, along the far shore.
  fill(46, -1100, 1700, -1440, -1170, 45, 170, 34, 70);
  return out;
}
