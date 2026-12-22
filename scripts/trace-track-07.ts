/**
 * npx tsx scripts/trace-track-07.ts
 *
 * Builds tracks/track-07.json from Luke's drawing (tracks/source/track-07-layout.png):
 * the rallycross circuit at Trois-Rivières, Canada, black = asphalt, yellow = dirt.
 * The waypoints below were placed by hand along each route and are snapped
 * sideways onto the middle of the drawn band. Also writes
 * tracks/source/track-07-trace-check.png.
 *
 * How the drawing is read: the grid is on the stub at the top left, facing right,
 * and the lap runs clockwise. Cars go down the front straight, right, down the
 * hill at the right-hand side, through the kink and the right-handers at the
 * bottom, then onto the dirt. The dirt climbs to the hairpin (left), where the
 * lap takes the inside and the joker goes round the outside, drops to the back
 * straight, and leads out onto the asphalt at the left and back up to the front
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
const DRAWING = resolve(ROOT, 'tracks/source/track-07-layout.png');
const OUT = resolve(ROOT, 'tracks/track-07.json');
const CHECK = resolve(ROOT, 'tracks/source/track-07-trace-check.png');

/** Main lap length (m): the published length of the real circuit. */
const LAP_LENGTH_M = 1370;
/** The timing line, just past where the grid straight merges with the lap (px). */
const START_LINE_PX: P = [254, 55.5];
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 12;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions). */
type W = [number, number] | [number, number, 1];

// Main lap, in driving order from the timing line.
const MAIN: W[] = [
  // The front straight, right, and down the hill.
  [254, 55.5, 1], [300, 55.5], [350, 55.5], [400, 55.5], [440, 55.5], [462, 55.5], [478, 61], [488, 71], [493, 85], [493, 110], [492, 140], [490, 165], [486, 183], [480, 200], [474, 217],
  // The kink and the right-handers at the bottom.
  [469, 233], [468, 245, 1], [473, 255, 1], [481, 265, 1], [485.5, 273, 1], [483, 280.5, 1], [474, 283.5, 1], [455, 284], [435, 284], [422, 281], [414, 272],
  // The dirt: up to the hairpin (left, inside the joker), down to the back straight, right and back onto the asphalt.
  [408, 257], [400, 235], [392, 213], [384, 191, 1], [376, 169, 1], [369, 156, 1], [361, 149, 1], [351, 147, 1], [341, 149, 1], [333, 156, 1], [327, 169, 1], [318, 189, 1], [311, 200, 1], [301, 208, 1], [288, 213, 1],
  [260, 213], [230, 213], [195, 213], [180, 210], [167, 201], [158, 187], [154, 172], [152, 159], [145, 149], [132, 139], [118, 129], [104, 118], [90, 111], [60, 102],
  // The hairpin at the far left and back onto the front straight.
  [28, 92.5], [14, 84], [7, 73], [10, 61], [18, 47], [26, 34], [36, 30], [46, 34], [60, 44], [72, 52], [86, 55.5], [130, 55.5], [180, 55.5, 1], [220, 55.5, 1],
];

// Joker: straight on round the outside of the hairpin. The drawing's loop turns at y = 123 on a radius of
// about 17 px, 40 m longer than the lap's hairpin (2.8 s in the race sim). Luke asked for it to be a bit
// longer, but still short: this one is 57 m longer than the lap's hairpin and costs about 3.5 s.
const JOKER_TURN = { x: 351.5, y: 135, r: 20 };
const JOKER: W[] = [
  [392, 213, 1], [386, 193, 1], [380.5, 172, 1],
  ...Array.from({ length: 9 }, (_, i): W => [JOKER_TURN.x + JOKER_TURN.r * Math.cos((i * Math.PI) / 8), JOKER_TURN.y - JOKER_TURN.r * Math.sin((i * Math.PI) / 8), 1]),
  [322, 172, 1], [314.5, 193, 1], [307, 203.5, 1],
];

// Start spur, easing into the front straight. It ends about 8 m before the line: a car has to be on the
// lap when it crosses the line, or its laps are miscounted.
const START: W[] = [[49, 7, 1], [75, 14.5, 1], [100, 21.8, 1], [125, 28.8, 1], [150, 35.8, 1], [175, 42, 1], [200, 47.5, 1], [225, 52.5, 1], [246, 55.5, 1]];

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = yellow (dirt), 0 = background. */
const inkClass = ([r, , b, a]: [number, number, number, number]) => (a < 160 ? 0 : r < 90 ? 1 : r > 180 && b < 150 ? 2 : 0);

function trace(pts: W[]): P[] {
  return pts.map((p, i) => {
    if (p[2] === 1) return [p[0], p[1]];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSidewaysByColour(drawing, [p[0], p[1]], [next[0] - prev[0], next[1] - prev[1]], 5, (c) => Math.min(1, inkClass(c)));
  });
}

/** Take the small kinks out of a traced line: each point becomes the average of its neighbours (`n` each side, fewer near an open end). */
function smoothed(px: P[], closed: boolean, n = 4): P[] {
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

const mainPx = smoothed(catmullRom(trace(MAIN), true, 1), true);
// Junction ends sit exactly on the lap's spline.
const onMain = (p: P): P => mainPx.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best));
const jokerPts = trace(JOKER);
jokerPts[0] = onMain(jokerPts[0]);
jokerPts[jokerPts.length - 1] = onMain(jokerPts[jokerPts.length - 1]);
const startPts = trace(START);
startPts[startPts.length - 1] = onMain(startPts[startPts.length - 1]);
const jokerPx = smoothed(catmullRom(jokerPts, false, 1), false);
const startPx = catmullRom(startPts, false, 1);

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

// --- Elevation: the front straight is on a shelf and the dirt section lies below it --------
/** How far the dirt back straight lies below the front straight (m), and where the slope between them is (px down the drawing). */
const DROP = 8;
const SLOPE_Y = 112;
const bumps: { x: number; z: number; r: number; h: number }[] = [];
{
  // A lattice of broad bumps adds up to level ground, with a smooth edge half a step past its last row.
  const [step, r] = [54, 60];
  const h = round((DROP * step * step) / (Math.PI * r * r), 3);
  const edge = at(0, SLOPE_Y)[1];
  for (let row = 0; row < 5; row++) for (let i = -5; i <= 11; i++) bumps.push({ x: i * step, z: round(edge - step / 2 - row * step), r, h });
}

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
const RED_WHITE = ['red', 'white'];
const kerb = (path: 'main' | 'joker', from: number, to: number, side: 'left' | 'right') => ({ type: 'kerb', path, from, to, side, width: 1.4, colours: RED_WHITE, stripe: 2 });
const S = {
  t1: sMain(462, 55.5),
  t1out: sMain(493, 100),
  kink: sMain(469, 233),
  bottom: sMain(485.5, 273),
  bottomOut: sMain(435, 284),
  split: sMain(392, 213),
  merge: sMain(307, 203.5),
  /** Back onto the asphalt. */
  asphalt: sMain(118, 129),
  farHairpin: sMain(20, 89),
  lastRight: sMain(36, 30),
};

const JOKER_TOP_S = sJoker(JOKER_TURN.x, JOKER_TURN.y - JOKER_TURN.r);
const J = Math.floor(jokerPath.length);
type Side = 'left' | 'right';
const wall = (from: number, to: number, side: Side, more: object = {}, path = 'main') => ({ type: 'barrier', path, from, to, side, style: 'concrete', gap: 3, fence: true, ...more });

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'laurentian' },
  { type: 'clouds', count: 18 },
  // --- The front straight: the round tower by the start line, the long covered stand beside it
  { type: 'landmark', style: 'round-tower', ...frontPx([268, 34], [250, 34]), depth: 18 },
  { type: 'landmark', style: 'farmhouse', ...frontPx([246, 26], [226, 26]), depth: 11 },
  { type: 'landmark', style: 'stand', ...frontPx([448, 34], [282, 34]), depth: 16, tiers: 12 },
  // --- The white building along the back straight, with tents and flags in front of it
  { type: 'landmark', style: 'white-hall', ...frontPx([186, 247], [292, 247]), depth: 18 },
  { type: 'landmark', style: 'tents', ...frontPx([196, 236], [282, 236]), depth: 6 },
  // --- The service park behind the grid, and the street that leads to it
  { type: 'paddock', ...rectPx(60, -78, 200, -28) },
  { type: 'circuit', id: 'street', points: pxPath([[49, 7], [24, 0], [6, -12], [2, -30], [14, -46], [36, -52], [66, -52]]), width: 12, runoff: 0 },
  { type: 'landmark', style: 'trucks', ...frontPx([330, 5], [420, 5]), depth: 14 },
  { type: 'landmark', style: 'mast', ...frontPx([-46, 40], [-42, 40]), depth: 4 },
  // --- Ground: the wide dirt arena round the dirt section, and mown grass where the TV cameras look across the infield (a small wood stands in the middle)
  { type: 'ground', points: pxPath([[300, 222], [330, 205], [352, 160], [374, 205], [398, 262], [398, 284], [340, 262], [300, 236], [180, 236], [150, 215], [140, 180], [170, 222]]), colour: '#7d6853' },
  { type: 'ground', points: pxPath([[165, 160], [330, 150], [318, 175], [300, 198], [180, 203], [164, 180]]), colour: '#7d6853' },
  { type: 'ground', points: pxPath([[90, 66], [270, 66], [270, 92], [150, 92], [150, 128], [290, 128], [290, 66], [462, 66], [482, 90], [482, 165], [462, 232], [474, 270], [425, 272], [384, 165], [374, 110], [352, 98], [328, 110], [320, 150], [165, 160], [150, 142], [100, 108], [30, 85], [18, 72], [34, 42]]), colour: '#6d8c48' },
  // --- Kerbs, red and white, at the asphalt corners
  kerb('main', S.t1 - 6, S.t1out, 'right'),
  kerb('main', S.t1out - 8, S.t1out + 30, 'left'),
  kerb('main', S.kink - 10, S.kink + 26, 'left'),
  kerb('main', S.bottom - 14, S.bottom + 26, 'right'),
  kerb('main', S.bottomOut - 4, S.bottomOut + 34, 'right'),
  kerb('main', S.farHairpin - 6, S.farHairpin + 44, 'right'),
  kerb('main', S.lastRight - 24, S.lastRight + 18, 'right'),
  kerb('main', S.lastRight + 34, S.lastRight + 62, 'left'),
  // --- Barriers: a street circuit between concrete walls and wire fences
  wall(0, S.t1out + 40, 'left', { banners: true }),
  wall(0, S.t1 - 10, 'right', { fence: false }),
  wall(S.t1out + 40, S.bottom - 30, 'left'),
  { type: 'barrier', path: 'main', from: S.bottom - 30, to: S.bottom + 40, side: 'left', style: 'tyres', gap: 2.6, colours: RED_WHITE, block: 5 },
  wall(S.bottom + 40, S.merge - 14, 'left', { banners: true }),
  wall(S.split - 60, S.split - 1, 'right'),
  // Round the joker; red and white blocks between it and the lap.
  wall(0, J, 'right', { banners: true }, 'joker'),
  { type: 'barrier', path: 'joker', from: 0, to: J, side: 'left', style: 'blocks', gap: 1.4 },
  { type: 'barrier', path: 'main', from: S.split, to: S.merge, side: 'right', style: 'none' },
  wall(S.merge - 14, S.asphalt + 4, 'left', { banners: true }),
  wall(S.asphalt + 4, S.lastRight + 80, 'left', {}),
  wall(0, 128, 'left', { banners: true }, 'start'),
  // --- Spectators: beside the hill down from turn 1, above the joker, and at the far left
  { type: 'crowd', path: 'main', from: S.t1out + 10, to: S.kink - 20, side: 'left', depth: 11 },
  { type: 'crowd', path: 'joker', from: JOKER_TOP_S - 34, to: JOKER_TOP_S + 34, side: 'right', depth: 9 },
  { type: 'crowd', path: 'main', from: S.asphalt + 20, to: S.farHairpin - 6, side: 'left', depth: 9 },
  { type: 'landmark', style: 'bleachers', ...frontPx([414, 302], [476, 302]), tiers: 7, depth: 7 },
  { type: 'landmark', style: 'flags', ...frontPx([530, 100], [528, 180]), depth: 1 },
];

const track: TrackDef = {
  id: 'track-07',
  name: 'Trois-Rivières',
  notes: 'The rallycross circuit at Trois-Rivières, Quebec, Canada. Traced from tracks/source/track-07-layout.png by scripts/trace-track-07.ts.',
  metresPerDrawingPx: round(SCALE, 4),
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: JOKER_WIDTH, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 14, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: { main: surfaceRuns(mainPx), joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: surfaceRuns(startPx) },
  elevation: { plane: { h0: 2, dhdx: 0, dhdz: 0 }, bumps },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: round(startLen - 60), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [],
  cameras: [],
  scenery,
};

// A small jump on the dirt back straight, in front of the white building.
{
  const s = sMain(262, 213);
  const p = mainPath.sample(s);
  track.elevation.ridges = [{ x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.85, up: 9, down: 20, halfWidth: 8.5, edge: 6 }];
  track.jumps = [{ path: 'main', s, note: 'The back straight jump' }];
}

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
const dirt = track.surfaces.main!.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
console.log(`main ${mainPath.length.toFixed(0)} m, ${((dirt / LAP_LENGTH_M) * 100).toFixed(0)}% dirt, joker ${jokerPath.length.toFixed(0)} m, start ${startLen.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('stations', S, 'surfaces', track.surfaces, 'jump', track.jumps[0]);
// Check image: traced routes over the drawing.
const img = await loadImage(DRAWING);
const SC = 4;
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
    ctx.arc(x * SC, y * SC, 5, 0, Math.PI * 2);
    ctx.fill();
  }
};
draw(mainPx, true, '#ff2bd6', MAIN);
draw(jokerPx, false, '#20d0ff', JOKER);
draw(startPx, false, '#40ff60', START);
writeFileSync(CHECK, c.toBuffer('image/png'));
