/**
 * npx tsx scripts/trace-track-05.ts
 *
 * Builds tracks/track-05.json from Luke's drawing (tracks/source/track-05-layout.png):
 * the rallycross circuit at Killarney, Cape Town, black = asphalt, yellow = dirt.
 * The waypoints below were placed by hand along each route and are snapped
 * sideways onto the middle of the drawn band. Also writes
 * tracks/source/track-05-trace-check.png.
 *
 * How the drawing is read (with the FIA map as a second reference): the grid is
 * on the stub at the bottom, facing left. Cars go round the long right-hander at
 * the far left, right again onto the dirt, left over the jump and along the back
 * straight to the right-left at the far end. There the lap goes round the inner
 * dirt loop and the joker round the longer asphalt loop outside it. They rejoin
 * on the dirt and come back along the middle to the left-right onto the start
 * straight. The timing line is just past where the grid straight merges.
 *
 * Everything that isn't in the drawing (scale, widths, elevation, grid, scenery)
 * is set here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, loadDrawing, polylineLength, snapSidewaysByColour } from './lib/drawingTrace';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-05-layout.png');
const OUT = resolve(ROOT, 'tracks/track-05.json');
const CHECK = resolve(ROOT, 'tracks/source/track-05-trace-check.png');

/** Main lap length (m): the published length of the real circuit. */
const LAP_LENGTH_M = 1067;
/** The timing line, just past where the grid straight merges with the lap (px). */
const START_LINE_PX: P = [350, 330];
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions). */
type W = [number, number] | [number, number, 1];

// Main lap, in driving order from the timing line.
const MAIN: W[] = [
  [350, 330, 1], [300, 314.6], [250, 299], [200, 284], [150, 268], [105, 254], [70, 237], [41, 213], [21, 182, 1], [15.5, 152, 1], [22, 115, 1], [42, 80, 1], [76, 47, 1], [115, 25, 1], [152, 16, 1], [182, 25, 1], [200, 45], [208, 65],
  // Onto the dirt, left, over the jump, and along the back straight.
  [217, 100], [226, 140], [240, 175], [262, 200], [290, 208], [340, 211], [400, 215], [480, 221], [560, 226], [650, 231], [750, 238], [850, 244],
  // Right, left, then the inner dirt loop.
  [878, 255], [886, 280], [883, 310], [888, 332], [905, 343], [932, 341, 1], [980, 324, 1], [1030, 307, 1], [1060, 303], [1100, 311], [1140, 335], [1180, 372], [1207, 415], [1217, 455], [1205, 480], [1180, 488], [1150, 483],
  [1100, 468, 1], [1000, 437, 1], [930, 415.5, 1], [866, 396, 1],
  // Back along the middle, left-right, and onto the start straight.
  [800, 376], [700, 345], [600, 315], [555, 301], [530, 297], [510, 303], [490, 325, 1], [467, 340, 1], [437, 346, 1], [400, 343, 1],
];

// Joker: the long asphalt loop round the outside, then dirt to the merge.
const JOKER: W[] = [
  [932, 341, 1], [985, 321, 1], [1035, 302, 1], [1080, 287, 1], [1113, 280], [1150, 289], [1191, 315, 1], [1229, 363, 1], [1255, 419, 1], [1266, 472, 1], [1264, 512, 1], [1257, 550, 1], [1242, 578, 1], [1219, 591, 1], [1195, 586], [1180, 570],
  [1168, 555], [1150, 535], [1110, 511], [1040, 490], [1000, 472, 1], [950, 443, 1], [900, 415, 1], [866, 396, 1],
];

// Start spur, straight into the start straight.
const START: W[] = [588, 555, 520, 485, 450, 420, 392].map((x): W => [x, 330 + (x - 350) * 0.3067, 1]);
// It ends about 6 m before the line: a car has to be on the lap when it crosses the line, or its laps are miscounted.
START.push([366, 334.9, 1]);

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = yellow (dirt), 0 = background. */
const inkClass = ([r, , b, a]: [number, number, number, number]) => (a < 160 ? 0 : r < 90 ? 1 : r > 180 && b < 150 ? 2 : 0);

function trace(pts: W[]): P[] {
  return pts.map((p, i) => {
    if (p[2] === 1) return [p[0], p[1]];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSidewaysByColour(drawing, [p[0], p[1]], [next[0] - prev[0], next[1] - prev[1]], 16, inkClass);
  });
}

/** Take the small kinks out of a traced line: each point becomes the average of its neighbours (`n` each side, fewer near an open end). */
function smoothed(px: P[], closed: boolean, n = 7): P[] {
  return px.map((_, i) => {
    const k = closed ? n : Math.min(n, i, px.length - 1 - i);
    let [x, y] = [0, 0];
    for (let j = -k; j <= k; j++) {
      const q = px[(i + j + px.length) % px.length];
      x += q[0];
      y += q[1];
    }
    return [x / (2 * k + 1), y / (2 * k + 1)];
  });
}

const mainPx = smoothed(catmullRom(trace(MAIN), true, 2), true);
// Junction ends sit exactly on the lap's spline.
const onMain = (p: P): P => mainPx.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best));
const jokerPts = trace(JOKER);
jokerPts[0] = onMain(jokerPts[0]);
jokerPts[jokerPts.length - 1] = onMain(jokerPts[jokerPts.length - 1]);
const startPts = trace(START);
startPts[startPts.length - 1] = onMain(startPts[startPts.length - 1]);
const jokerPx = smoothed(catmullRom(jokerPts, false, 2), false);
const startPx = catmullRom(startPts, false, 2);

const SCALE = LAP_LENGTH_M / polylineLength(mainPx, true); // metres per px
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
/** A drawing position in track metres. */
const at = (x: number, y: number): P => [round((x - START_LINE_PX[0]) * SCALE), round((y - START_LINE_PX[1]) * SCALE)];

// Surfaces along a route from the drawing's colour (yellow = dirt).
function surfaceRuns(px: P[]): SurfaceRun[] {
  const runs: SurfaceRun[] = [];
  let s = 0;
  for (let i = 0; i < px.length; i++) {
    if (i > 0) s += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    const type = inkClass(colourAt(drawing, px[i][0], px[i][1])) === 2 ? 'dirt' : 'asphalt';
    const last = runs[runs.length - 1];
    if (last && last.type === type) last.to = round(s);
    else runs.push({ from: round(s), to: round(s), type });
  }
  // Merge away blips shorter than 3 m (anti-aliased edges).
  const out: SurfaceRun[] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && (r.to - r.from < 3 || last.type === r.type)) last.to = r.to;
    else out.push({ ...r });
  }
  return out;
}

// Thin the route to control points about every `everyM` metres.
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
    if (acc < everyM / 2 && out.length > 1) out.pop();
    out.push(px[px.length - 1]);
  }
  return out.map(([x, y]) => at(x, y));
}

const mainCtrl = controlPoints(mainPx, 6, true);
const jokerCtrl = controlPoints(jokerPx, 5, false);
const startCtrl = controlPoints(startPx, 6, false);
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: mainCtrl });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: jokerCtrl });
const startLen = polylineLength(startCtrl, false);
/** Distance along the lap or the joker of a drawing position. */
const sMain = (x: number, y: number) => Math.round(mainPath.project(...at(x, y)).s);
const sJoker = (x: number, y: number) => Math.round(jokerPath.project(...at(x, y)).s);

// --- Elevation: flat, with a gentle roll, and the grass bank for the public ------------
const bump = (x: number, y: number, r: number, h: number) => ({ x: at(x, y)[0], z: at(x, y)[1], r, h });
const bumps = [bump(60, 130, 90, 1.1), bump(620, 260, 110, -0.7), bump(1230, 470, 80, 1.4), bump(1000, 420, 60, -0.5)];
/** The bank runs along the outside of the back straight, about 45 m from the middle of the road. */
const BANK: P[] = [];
for (let x = 560; x <= 1040; x += 48) BANK.push([x, 226 + (x - 560) * 0.062 - 122]);
for (const [i, [x, y]] of BANK.entries()) bumps.push(bump(x, y, 23, i === 0 || i === BANK.length - 1 ? 2.2 : 2.9));

// --- Scenery ----------------------------------------------------------------------------
const pxPath = (pts: P[]) => pts.map((p) => at(...p));
/** A landmark whose front runs from a to b (px); it faces left of that direction. */
const frontPx = (a: P, b: P) => {
  const [ax, az] = at(...a);
  const [bx, bz] = at(...b);
  const l = Math.hypot(bx - ax, bz - az);
  return { x: ax, z: az, dirX: round((bx - ax) / l, 4), dirZ: round((bz - az) / l, 4), length: round(l) };
};
const rectPx = (x0: number, y0: number, x1: number, y1: number) => ({ x0: at(x0, y0)[0], z0: at(x0, y0)[1], x1: at(x1, y1)[0], z1: at(x1, y1)[1] });
const L = Math.floor(mainPath.length);
const RED_WHITE = ['red', 'white'];
const kerb = (path: 'main' | 'joker', from: number, to: number, side: 'left' | 'right') => ({ type: 'kerb', path, from, to, side, width: 1.4, colours: RED_WHITE, stripe: 2 });
const S = {
  t1: sMain(105, 254),
  t2out: sMain(208, 62),
  t3: sMain(250, 190),
  bank0: sMain(560, 226),
  bank1: sMain(846, 243),
  t4: sMain(850, 244),
  split: sMain(932, 341),
  loop: sMain(1100, 311),
  loopEnd: sMain(1090, 465),
  merge: sMain(866, 396),
  t7: sMain(575, 307),
  t8: sMain(420, 345),
};

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'cape' },
  // Table Mountain, up and to the left of the drawing, behind the grass bank (as in Luke's photos).
  { type: 'mountain', bearing: -0.62, distance: 2700, width: 2300, height: 520, cloud: [-0.3, 0.12] },
  { type: 'clouds', count: 13 },
  // --- Killarney's main circuit: from the back of the grid round to the end of the start straight, and pieces of it across the infield.
  { type: 'circuit', id: 'killarney', points: pxPath([[588, 403], [640, 419], [684, 446], [708, 495], [704, 563], [664, 628], [606, 678], [535, 699], [446, 699], [356, 668], [172, 584], [-20, 498], [-130, 440], [-205, 372], [-232, 300], [-205, 236], [-140, 205], [-60, 205], [20, 228], [105, 254]]), width: 12, runoff: 0, kerbs: true },
  { type: 'circuit', id: 'link-west', points: pxPath([[206, 50], [280, 82], [357, 125], [440, 172], [500, 222], [522, 290]]), width: 10, runoff: 0 },
  { type: 'circuit', id: 'link-east', points: pxPath([[846, 243], [900, 258], [990, 274], [1090, 284]]), width: 10, runoff: 0 },
  // --- Bare earth: inside the dirt loop, where the lines meet, and the cut at the end of the bank
  { type: 'ground', points: pxPath([[1010, 345], [1060, 330], [1110, 345], [1160, 390], [1185, 430], [1185, 458], [1150, 455], [1040, 420], [960, 392]]), colour: '#c28d55' },
  { type: 'ground', points: pxPath([[1100, 300], [1150, 325], [1200, 380], [1235, 450], [1235, 500], [1190, 530], [1110, 490], [1000, 450], [1010, 480], [1120, 520], [1180, 580], [1235, 570], [1255, 490], [1215, 370], [1150, 305]]), colour: '#b98650' },
  { type: 'ground', points: pxPath([[205, 185], [235, 215], [300, 232], [420, 238], [420, 262], [280, 256], [205, 225]]), colour: '#bd8c56' },
  { type: 'ground', points: pxPath([[1010, 80], [1090, 90], [1140, 150], [1130, 215], [1060, 215], [1040, 150]]), colour: '#d0a468' },
  // --- Kerbs, red and white, on both sides of the asphalt corners
  kerb('main', S.t1 - 12, S.t2out - 2, 'right'),
  kerb('main', S.t1 + 10, S.t2out - 2, 'left'),
  kerb('main', S.t4 - 8, S.t4 + 26, 'right'),
  kerb('main', S.t4 + 14, S.split - 2, 'left'),
  kerb('main', S.t7 - 4, S.t7 + 34, 'left'),
  kerb('main', S.t7 + 22, S.t8, 'right'),
  kerb('joker', sJoker(1100, 281), sJoker(1222, 591), 'left'),
  kerb('joker', sJoker(1150, 289), sJoker(1222, 591), 'right'),
  // --- Barriers
  // Red and white blocks: between the dirt loop and the asphalt joker, and on the inside of the corners.
  { type: 'barrier', path: 'joker', from: 0, to: Math.floor(jokerPath.length), side: 'right', style: 'blocks', gap: 1.6 },
  { type: 'barrier', path: 'main', from: S.split, to: S.merge, side: 'left', style: 'none' },
  { type: 'barrier', path: 'main', from: S.loop - 34, to: S.loopEnd, side: 'right', style: 'tyres', gap: 1.8, colours: ['#e2701f'], block: 6 },
  { type: 'barrier', path: 'main', from: S.t2out - 30, to: S.t3 + 30, side: 'right', style: 'blocks', gap: 2.4 },
  { type: 'barrier', path: 'main', from: S.t7 - 30, to: L, side: 'right', style: 'blocks', gap: 2.4 },
  { type: 'barrier', path: 'main', from: S.t4 - 40, to: S.split - 4, side: 'right', style: 'blocks', gap: 2.4 },
  // Sponsor cloths on concrete with a wire fence behind, where the public stand.
  { type: 'barrier', path: 'main', from: 0, to: S.t1 + 20, side: 'left', style: 'concrete', gap: 3, banners: true, fence: true },
  { type: 'barrier', path: 'main', from: S.t1 + 20, to: S.t2out + 20, side: 'left', style: 'blocks', gap: 3, fence: true },
  { type: 'barrier', path: 'main', from: S.t2out + 20, to: S.bank0 - 40, side: 'left', style: 'concrete', gap: 3, banners: true },
  { type: 'barrier', path: 'main', from: S.bank0 - 40, to: S.split, side: 'left', style: 'blocks', gap: 3, fence: true },
  { type: 'barrier', path: 'joker', from: 0, to: sJoker(1263, 475), side: 'left', style: 'concrete', gap: 3, banners: true, fence: true },
  { type: 'barrier', path: 'joker', from: sJoker(1263, 475), to: Math.floor(jokerPath.length), side: 'left', style: 'blocks', gap: 3 },
  // --- Spectators
  // The grass bank, the flags along its top and the big screen.
  { type: 'crowd', path: 'main', from: S.bank0 + 2, to: S.bank1 + 4, side: 'left', depth: 33 },
  { type: 'crowd', path: 'link-east', from: 6, to: 74, side: 'left', depth: 24 },
  { type: 'crowd', path: 'joker', from: sJoker(1000, 316), to: sJoker(1100, 281), side: 'left', depth: 16 },
  { type: 'crowd', path: 'main', from: S.t1 + 6, to: S.t1 + 34, side: 'left', depth: 9 },
  { type: 'landmark', style: 'flags', ...frontPx([1040, 126], [560, 96]), depth: 1 },
  { type: 'landmark', style: 'screen', ...frontPx([800, 100], [768, 98]), depth: 3 },
  // Open stands with blue seats, outside the joker and outside turn 1.
  { type: 'landmark', style: 'bleachers', ...frontPx([1278, 348], [1186, 246]), tiers: 9, depth: 9 },
  { type: 'landmark', style: 'bleachers', ...frontPx([1326, 512], [1294, 384]), tiers: 9, depth: 9 },
  { type: 'landmark', style: 'bleachers', ...frontPx([-26, 40], [-42, 158]), tiers: 8, depth: 8 },
  // Hospitality above turn 2, the paddock and race control below the start straight.
  { type: 'landmark', style: 'tents', ...frontPx([250, -66], [70, -66]), depth: 13 },
  { type: 'landmark', style: 'trucks', ...frontPx([540, 72], [430, 60]), depth: 14 },
  { type: 'paddock', ...rectPx(40, 420, 330, 500) },
  { type: 'building', style: 'pits', ...rectPx(120, 382, 300, 408), face: 'north' },
  { type: 'building', style: 'cabin', ...rectPx(505, 442, 540, 460), face: 'north' },
];

const track: TrackDef = {
  id: 'track-05',
  name: 'Cape Town',
  notes: 'The rallycross circuit at Killarney International Raceway, Cape Town, South Africa. Traced from tracks/source/track-05-layout.png by scripts/trace-track-05.ts.',
  metresPerDrawingPx: round(SCALE, 4),
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: JOKER_WIDTH, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 14, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: { main: surfaceRuns(mainPx), joker: surfaceRuns(jokerPx), start: surfaceRuns(startPx) },
  elevation: { plane: { h0: 2, dhdx: 0.002, dhdz: -0.002 }, bumps },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: round(startLen - 40), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [],
  cameras: [],
  scenery,
};

// The Cape Town jump: on the dirt after turn 3, before the back straight's asphalt.
{
  const s = sMain(362, 213);
  const p = mainPath.sample(s);
  track.elevation.ridges = [{ x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.93, up: 9, down: 22, halfWidth: 8.5, edge: 6 }];
  track.jumps = [{ path: 'main', s, note: 'The Cape Town jump' }];
}

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
const dirt = track.surfaces.main!.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
console.log(`main ${mainPath.length.toFixed(0)} m, ${((dirt / LAP_LENGTH_M) * 100).toFixed(0)}% dirt, joker ${jokerPath.length.toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('stations', S, 'surfaces', track.surfaces, 'jump', track.jumps[0]);
// Room between the lap and the joker beside it (road edge to road edge).
let [room, roomAt] = [Infinity, 0];
for (let s = sJoker(1150, 289); s < sJoker(1110, 511); s++) {
  const d = mainPath.project(...jokerPath.pointAt(s, 0)).dist - (MAIN_WIDTH + JOKER_WIDTH) / 2;
  if (d < room) [room, roomAt] = [d, s];
}
console.log(`least room between lap and joker ${room.toFixed(1)} m, at ${roomAt} m along the joker`);

// Check image: traced routes over the drawing.
const img = await loadImage(DRAWING);
const SC = 2;
const c = createCanvas(img.width * SC, img.height * SC);
const ctx = c.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, c.width, c.height);
ctx.drawImage(img, 0, 0, c.width, c.height);
const draw = (line: P[], closed: boolean, colour: string, raw: W[]) => {
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x * SC, y * SC) : ctx.moveTo(x * SC, y * SC)));
  if (closed) ctx.closePath();
  ctx.stroke();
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
