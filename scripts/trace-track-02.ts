/**
 * npx tsx scripts/trace-track-02.ts
 *
 * Builds tracks/track-02.json from Luke's drawing (tracks/source/track-02-layout.png),
 * based on the rallycross layout at Circuit de Barcelona-Catalunya:
 * black = asphalt, yellow = dirt. The waypoints below were placed by hand along
 * each route and are snapped sideways onto the middle of the drawn band.
 * Also writes tracks/source/track-02-trace-check.png (traced lines over the drawing).
 *
 * How the drawing is read: the grid is at the left end of the bottom straight,
 * facing right. The start loop climbs onto the long diagonal, where the
 * start/finish line is. The lap runs up the diagonal, round the upper dirt
 * loop, down to the joker area and through the short inner link, round the big
 * right-hander onto the top straight, down the left-hand sweeper, along the
 * lower dirt and back through the hairpin onto the diagonal. The joker is the
 * outer box at the right.
 *
 * Everything that isn't in the drawing (scale, width, elevation, grid, jump,
 * scenery) is set here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, loadDrawing, polylineLength, snapSideways } from './lib/drawingTrace';
import type { TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-02-layout.png');
const OUT = resolve(ROOT, 'tracks/track-02.json');
const CHECK = resolve(ROOT, 'tracks/source/track-02-trace-check.png');

/** Main lap length (m): the Barcelona rallycross lap is about 1.13 km. */
const LAP_LENGTH_M = 1130;
/** Start/finish line on the diagonal, just past where the start loop and the hairpin join it (px). */
const START_LINE_PX: [number, number] = [745, 795];
/** The drawing's bands are schematic (about 8 m at this scale); the road is this wide. */
const MAIN_WIDTH = 14;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions, and arcs laid out for a set radius). */
type W = [number, number] | [number, number, 1];

// Main lap, in driving order from the start line (heading up the diagonal, north-west).
const MAIN: W[] = [
  [745, 795, 1], [720, 773, 1], [680, 738], [640, 703], [600, 668], [565, 638], [530, 611], [490, 586], [450, 565], [410, 548],
  // Dirt: the upper loop, a long right-hander, then the jump straight.
  [370, 534], [330, 524], [290, 515], [250, 505], [212, 494], [178, 478], [150, 455], [131, 427], [122, 395], [122, 360],
  [130, 322], [150, 287], [180, 258], [215, 238], [255, 225], [300, 218], [340, 222], [380, 232], [415, 238], [450, 232],
  [490, 216], [530, 200], [570, 184], [610, 168], [650, 153], [690, 140], [730, 132], [770, 130], [810, 135], [850, 147],
  [885, 165],
  // Asphalt down to the joker area; the lap turns left through the inner link.
  [915, 187], [940, 212], [960, 240], [976, 270], [990, 295, 1], [1004, 315, 1], [1022, 327, 1], [1048, 329], [1075, 321],
  [1100, 312],
  // Out of the link: a 10 m-radius left-hander onto the big sweep (the drawing's corner is tighter).
  [1131, 300, 1], [1143, 292.5, 1], [1152, 281, 1], [1157, 268, 1], [1156, 253.5, 1], [1150, 239.4, 1],
  // The big right-hand sweep onto the top straight.
  [1140.5, 225.1, 1], [1127, 194], [1105, 160], [1080, 126], [1050, 95], [1015, 68], [975, 45], [930, 28], [880, 18], [830, 16],
  [780, 21], [730, 31], [670, 44], [610, 57], [550, 70], [490, 83], [430, 95], [370, 108], [310, 120], [250, 133],
  [195, 145],
  // The long left-hand sweeper down the west side.
  [150, 157], [113, 175], [83, 197], [58, 225], [39, 256], [25, 290], [17, 325], [16, 362], [20, 400], [29, 438],
  [45, 475], [67, 509], [94, 538], [125, 563], [152, 587], [172, 615], [181, 645],
  // Dirt: down, then right along the lower section.
  [179, 678], [177, 710], [178, 740], [192, 760], [218, 766], [255, 762], [300, 757], [345, 751], [390, 746], [430, 749],
  [468, 762], [508, 780], [548, 799], [588, 818], [628, 836], [668, 854],
  // The hairpin back onto the diagonal: a 10 m-radius arc tangent to both (the drawing's is tighter).
  [700, 869, 1], [719, 878, 1], [732, 882, 1], [747, 881, 1], [760, 875, 1], [770, 865, 1], [776, 852, 1], [777, 837, 1],
  [773, 824, 1], [763, 810, 1],
];

// Joker: carries straight on where the lap turns into the inner link, round
// the outer box, and up the right side to rejoin the big sweep.
const JOKER: W[] = [
  [990, 295, 1], [1004, 323, 1], [1019, 351, 1], [1031, 378], [1045, 406], [1059, 434], [1074, 462], [1094, 487], [1120, 497],
  [1148, 491], [1176, 481], [1204, 471], [1230, 460], [1249, 440], [1251, 413], [1238, 386], [1222, 357], [1206, 329],
  [1190, 301, 1], [1176, 278, 1], [1160, 254, 1], [1150, 239.4, 1], [1140.5, 225.1, 1],
];

// Start spur: the grid straight at the bottom, then the loop up onto the diagonal.
const START: W[] = [
  [224, 999], [300, 999], [400, 1000], [500, 1000], [600, 1001], [700, 1001], [760, 1000], [800, 994], [834, 979],
  [857, 956], [867, 927], [863, 898], [848, 875], [825, 857, 1], [800, 842, 1], [770, 816, 1],
];

const drawing = await loadDrawing(DRAWING);

function trace(pts: W[]): P[] {
  return pts.map((p, i) => {
    if (p[2] === 1) return [p[0], p[1]];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSideways(drawing, [p[0], p[1]], [next[0] - prev[0], next[1] - prev[1]], 22);
  });
}

const mainPx = catmullRom(trace(MAIN), true, 2);
const jokerPx = catmullRom(trace(JOKER), false, 2);
const startPx = catmullRom(trace(START), false, 2);

const mainLenPx = polylineLength(mainPx, true);
const SCALE = LAP_LENGTH_M / mainLenPx; // metres per px
const toM = ([x, y]: P): P => [round((x - START_LINE_PX[0]) * SCALE), round((y - START_LINE_PX[1]) * SCALE)];
function round(v: number) {
  return Math.round(v * 100) / 100;
}

// Surfaces along the main route from the drawing's colour (yellow = dirt).
function surfaceRuns(px: P[]) {
  const runs: { from: number; to: number; type: 'asphalt' | 'dirt' }[] = [];
  let s = 0;
  for (let i = 0; i < px.length; i++) {
    if (i > 0) s += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    const [r, g, b, a] = colourAt(drawing, px[i][0], px[i][1]);
    const type = a > 128 && r > 150 && g > 150 && b < 170 ? 'dirt' : 'asphalt';
    const last = runs[runs.length - 1];
    if (last && last.type === type) last.to = round(s);
    else runs.push({ from: round(s), to: round(s), type });
  }
  return runs.filter((r) => r.to - r.from > 3);
}

// Thin the route to control points about every 6 m (the runtime spline goes through them).
// An open route always ends exactly on its last waypoint; a closer-than-half-spacing
// point before it is dropped so the spline doesn't kink at the end.
function controlPoints(px: P[], everyM: number, closed: boolean): P[] {
  const out: P[] = [px[0]];
  let acc = 0;
  for (let i = 1; i < px.length; i++) {
    acc += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    if (acc >= everyM) {
      out.push(px[i]);
      acc = 0;
    }
  }
  if (!closed) {
    const last = px[px.length - 1];
    if (acc < everyM / 2 && out.length > 1) out.pop();
    out.push(last);
  }
  return out.map(toM);
}

const mainCtrl = controlPoints(mainPx, 6, true);
const jokerCtrl = controlPoints(jokerPx, 6, false);
const startCtrl = controlPoints(startPx, 6, false);
const startLen = polylineLength(startCtrl, false);

// The Grand Prix circuit's final sector, as scenery (no car drives it). The
// rallycross grid sits on the F1 straight that runs from turn 10 to the last
// corner: behind the grid that straight carries on west and round the turn 10
// hairpin; where the rallycross turns off north, the F1 track carries on east
// into the last corner and comes back west along the main straight, with the
// pits between the two straights. Both pieces join the start spur exactly, so
// the spur reads as part of the F1 track. In track metres.
const spurStart = startCtrl[0];
// The last spur point that is still on the straight, and the direction there.
const spurStraight = startCtrl.reduce((best, q) => (Math.abs(q[0] - 4) < Math.abs(best[0] - 4) ? q : best));
const F1_WEST: [number, number][] = [
  [-40, -372], [-120, -338], [-205, -302], [-292, -266], [-380, -229], [-465, -193], [-540, -160], [-596, -126], [-622, -94],
  [-616, -64], [-588, -46], [-545, -38], [-490, -24], [-420, -2], [-350, 19], [-288, 36], [-230, 45.5], [-178, 49.3], spurStart,
];
const F1_EAST: [number, number][] = [
  spurStraight, [spurStraight[0] + 14, spurStraight[1] + 0.2], [34, 50.8], [56, 51.6], [80, 53.5], [104, 59], [126, 71], [142, 90],
  [150, 113], [147, 137], [134, 155], [112, 166], [84, 170], [50, 170], [0, 170], [-80, 170], [-180, 170], [-280, 170], [-380, 170],
  [-480, 170], [-580, 170], [-680, 170], [-780, 170], [-880, 170],
];
const f1West = new TrackPath({ closed: false, width: 15, points: F1_WEST });
const f1East = new TrackPath({ closed: false, width: 15, points: F1_EAST });
/** Distance along an F1 piece nearest a point (for placing its grandstands). */
const sOn = (path: TrackPath, x: number, z: number) => Math.round(path.project(x, z).s);

/** A drawing position in track metres (for elevation features and scenery). */
const at = (x: number, y: number) => toM([x, y]);

const track: TrackDef = {
  id: 'track-02',
  name: "Vall d'Or (placeholder name)",
  notes:
    'Based on the rallycross layout at Circuit de Barcelona-Catalunya. Traced from tracks/source/track-02-layout.png by scripts/trace-track-02.ts.',
  metresPerDrawingPx: round(SCALE * 10000) / 10000,
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: 12, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 16, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: {
    main: surfaceRuns(mainPx),
  },
  // A gentle site compared with track 1: the infield rises a few metres to the
  // north, the upper dirt loop sits on a raised bank, and the start straight
  // is in the lowest corner.
  elevation: {
    plane: { h0: 0, dhdx: 0.012, dhdz: -0.03 },
    bumps: [
      { x: at(330, 300)[0], z: at(330, 300)[1], r: 70, h: 3.5 },
      { x: at(1150, 400)[0], z: at(1150, 400)[1], r: 45, h: -1.5 },
      { x: at(520, 1000)[0], z: at(520, 1000)[1], r: 60, h: -1 },
    ],
  },
  startLine: { path: 'main', s: 0 },
  // The grid is at the left end of the bottom straight: front row 40 m from the end of the stub.
  grid: { path: 'start', frontRowGap: round(startLen - 40), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'left', slots: 12 },
  jumps: [],
  cameras: [],
  scenery: [
    { type: 'theme', name: 'mediterranean' },
    // East of the start loop, clear of the F1 last corner.
    { type: 'paddock', x0: 182, z0: -14, x1: 282, z1: 18 },
    // The big stand along the start spur, looking over the grid and the lower dirt.
    { type: 'grandstand', path: 'start', from: 12, to: 132, side: 'right', tiers: 10 },
    // Along the top straight, on the outside.
    { type: 'grandstand', path: 'main', from: 600, to: 772, side: 'right', tiers: 9 },
    // In the infield beside the Salto (jump).
    { type: 'grandstand', path: 'main', from: 296, to: 368, side: 'right', tiers: 6 },
    // The Grand Prix circuit's final sector around it, joined to the start spur.
    { type: 'circuit', id: 'f1-west', points: F1_WEST, width: 15, runoff: 9, green: true, kerbs: true, walls: true },
    { type: 'circuit', id: 'f1-east', points: F1_EAST, width: 15, runoff: 9, green: true, kerbs: true, walls: true },
    // The red bridge over the track just behind the grid, with its stair tower on the pit side.
    { type: 'building', style: 'bridge', x0: -170, z0: 24, x1: -155, z1: 76, face: 'south' },
    // Pits between the two straights, facing the main straight; the paddock behind them.
    { type: 'circuit', id: 'pitlane', points: [[-575, 156], [-530, 142], [-150, 142], [-105, 156]], width: 10, runoff: 0 },
    { type: 'apron', x0: -535, z0: 84, x1: -140, z1: 136 },
    { type: 'building', style: 'pits', x0: -520, z0: 106, x1: -150, z1: 130, face: 'south' },
    { type: 'building', style: 'motorhomes', x0: -515, z0: 84, x1: -160, z1: 104 },
    // Main grandstand, red and white, opposite the pits.
    { type: 'grandstand', path: 'f1-east', from: sOn(f1East, -150, 170), to: sOn(f1East, -500, 170), side: 'left', tiers: 16, seats: ['#c8262c', '#c8262c', '#f1f1ee'] },
    // Round the outside of the last corner, and at the turn 10 hairpin.
    { type: 'grandstand', path: 'f1-east', from: sOn(f1East, 112, 60), to: sOn(f1East, 146, 136), side: 'left', tiers: 10, seats: ['#c9c2b2', '#bdb5a4'] },
    { type: 'grandstand', path: 'f1-west', from: sOn(f1West, -560, -150), to: sOn(f1West, -590, -48), side: 'right', tiers: 10, seats: ['#c9c2b2', '#bdb5a4'] },
  ],
};

// The jump ("salto"): a ridge across the upper dirt straight.
const JUMP_PX: P = [560, 188];
{
  const main = new TrackPath(track.paths.main);
  const [jx, jz] = at(...JUMP_PX);
  const s = Math.round(main.project(jx, jz).s);
  const p = main.sample(s);
  track.elevation.ridges = [
    { x: round(p.x), z: round(p.z), dirX: Math.round(p.tx * 1000) / 1000, dirZ: Math.round(p.tz * 1000) / 1000, h: 0.8, up: 10, down: 26, halfWidth: 9, edge: 10 },
  ];
  track.jumps = [{ path: 'main', s, note: 'Salto (dirt jump)' }];
}

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
console.log(`main ${polylineLength(mainCtrl, true).toFixed(0)} m, joker ${polylineLength(jokerCtrl, false).toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('surfaces', track.surfaces.main);
console.log('jump at main s =', track.jumps[0].s);

// Check image: traced routes over the drawing.
const img = await loadImage(DRAWING);
const SC = 2;
const c = createCanvas(img.width * SC, img.height * SC);
const ctx = c.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, c.width, c.height);
ctx.drawImage(img, 0, 0, c.width, c.height);
const draw = (pts: P[], closed: boolean, colour: string, raw: W[]) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * SC, y * SC) : ctx.moveTo(x * SC, y * SC)));
  if (closed) ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = colour;
  for (const [x, y] of raw) {
    ctx.beginPath();
    ctx.arc(x * SC, y * SC, 4, 0, Math.PI * 2);
    ctx.fill();
  }
};
draw(mainPx, true, '#ff2bd6', MAIN);
draw(jokerPx, false, '#20d0ff', JOKER);
draw(startPx, false, '#40ff60', START);
writeFileSync(CHECK, c.toBuffer('image/png'));
