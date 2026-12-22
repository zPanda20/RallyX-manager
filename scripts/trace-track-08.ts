/**
 * npx tsx scripts/trace-track-08.ts
 *
 * Builds tracks/track-08.json from Luke's drawing (tracks/source/track-08-layout.png):
 * the rallycross circuit in Argentina, black = asphalt, yellow = dirt.
 * The waypoints below were placed by hand along each route and are snapped
 * sideways onto the middle of the drawn band. Also writes
 * tracks/source/track-08-trace-check.png.
 *
 * How the drawing is read: the grid is on the stub at the top left, facing right,
 * and the lap runs clockwise. Cars go down the front straight and round the long
 * right-hander, right and left onto the dirt, down to the short asphalt link at the
 * bottom and right again onto the dirt. There the lap takes the long outside curve
 * and the joker the tighter, twistier road inside it. They meet on the asphalt
 * diagonal, then a left hairpin and a long right lead back to the front straight.
 * The timing line is just past where the grid straight merges.
 *
 * Everything that isn't in the drawing (scale, widths, elevation, jump, grid,
 * scenery) is set here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, loadDrawing, polylineLength, snapSidewaysByColour } from './lib/drawingTrace';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-08-layout.png');
const OUT = resolve(ROOT, 'tracks/track-08.json');
const CHECK = resolve(ROOT, 'tracks/source/track-08-trace-check.png');

/** Main lap length (m). Luke had no measurement and asked for the smaller end of the tracks, not the smallest: 952 m is a length published for the real circuit at Rosario. */
const LAP_LENGTH_M = 952;
/** The timing line, just past where the grid straight merges with the lap (px). */
const START_LINE_PX: P = [192, 35.5];
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 11;

type P = [number, number];
/** A waypoint; a third value of 1 keeps it exactly as placed (junctions). */
type W = [number, number] | [number, number, 1];

// Main lap, in driving order from the timing line.
const MAIN: W[] = [
  // The front straight and the long right-hander.
  [192, 35.5, 1], [220, 35.5], [250, 35.5], [280, 35.5], [303, 36], [325, 40], [345, 48], [362, 61], [377, 78], [389, 96], [398, 115], [401, 128], [398, 139], [390, 148],
  // Right and left onto the dirt, down over the jump, and the kink to the asphalt.
  [376, 153], [363, 155], [354, 160], [347, 171], [340, 186], [332, 203], [323, 221], [315, 238], [312, 253], [314, 268], [320, 284], [327, 300], [329, 311], [325, 323],
  // The asphalt link, right, and the long dirt curve outside the joker.
  [315, 338], [305, 352], [297, 360], [286, 362], [276, 360, 1], [262, 353, 1], [248, 345, 1], [232, 333], [216, 317], [203, 298], [194, 275], [188, 250], [186.5, 230], [190, 214], [198, 196],
  // The diagonal, the left hairpin, the long right, and the right onto the front straight.
  [210, 173, 1], [221, 153], [230, 137], [232, 125], [226, 112], [216, 105], [205, 104], [194, 110], [180, 121], [165, 133], [153, 142], [140, 145], [124, 141], [110, 129], [103, 112], [104, 96], [112, 80], [122, 65],
  [132, 50, 1], [141, 41, 1], [153, 36.5, 1], [170, 35.5, 1],
];

// Joker: the twisty dirt road inside the long curve, joining the diagonal at a shallow angle.
const JOKER: W[] = [
  [286, 362, 1], [276, 358, 1], [267, 350, 1], [261.5, 339, 1], [261, 328], [265, 310], [270, 291], [274, 273], [271, 255], [262, 241], [249, 232], [235, 231.5], [220, 232, 1], [210, 229, 1], [206, 220, 1], [208, 206], [212, 190, 1], [217, 174, 1], [223, 157, 1], [228, 141, 1],
];

// Start spur, straight into the front straight. It ends about 8 m before the line: a car has to be on
// the lap when it crosses the line, or its laps are miscounted.
const START: W[] = [6, 30, 55, 80, 105, 130, 155, 182].map((x): W => [x, 35.5, 1]);

const drawing = await loadDrawing(DRAWING);
/** 1 = black (asphalt), 2 = yellow (dirt), 0 = background. */
const inkClass = ([r, , b, a]: [number, number, number, number]) => (a < 160 ? 0 : r < 90 ? 1 : r > 180 && b < 150 ? 2 : 0);

function trace(pts: W[]): P[] {
  return pts.map((p, i) => {
    if (p[2] === 1) return [p[0], p[1]];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSidewaysByColour(drawing, [p[0], p[1]], [next[0] - prev[0], next[1] - prev[1]], 6, (c) => Math.min(1, inkClass(c)));
  });
}

/** Take the small kinks out of a traced line: each point becomes the average of its neighbours (`n` each side, fewer near an open end). */
function smoothed(px: P[], closed: boolean, n = 5): P[] {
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

// --- Elevation: flat pampas with a gentle roll; the dirt section lies a little lower ------
const bump = (x: number, y: number, r: number, h: number) => ({ x: at(x, y)[0], z: at(x, y)[1], r, h });
const bumps = [bump(380, 90, 75, 1.2), bump(290, 350, 80, -1.6), bump(200, 260, 65, 0.9), bump(140, 130, 70, -0.8), bump(320, 180, 60, 0.7)];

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
type Side = 'left' | 'right';
const RED_WHITE = ['red', 'white'];
/** The blue and white wall in Luke's photo. */
const BLUE_WHITE = ['#2173b8', 'white'];
const J = Math.floor(jokerPath.length);
const S = {
  t1: sMain(303, 36),
  t1out: sMain(398, 139),
  /** Left onto the dirt straight. */
  t2: sMain(354, 160),
  kink: sMain(312, 253),
  link: sMain(328, 306),
  bottom: sMain(297, 360),
  split: sMain(286, 362),
  curve: sMain(203, 298),
  diagonal: sMain(190, 214),
  merge: sMain(228, 141),
  hairpin: sMain(216, 105),
  longRight: sMain(110, 129),
  last: sMain(141, 41),
};
const kerb = (path: 'main' | 'joker', from: number, to: number, side: Side) => ({ type: 'kerb', path, from, to, side, width: 1.4, colours: RED_WHITE, stripe: 2 });
const wall = (from: number, to: number, side: Side, more: object = {}, path = 'main') => ({ type: 'barrier', path, from, to, side, style: 'concrete', gap: 3, banners: true, fence: true, ...more });
const blueWall = (from: number, to: number, side: Side, path = 'main') => ({ type: 'barrier', path, from, to, side, style: 'tyres', gap: 2.8, colours: BLUE_WHITE, block: 5 });
/** Marker posts on the inside of a corner, every 5 m. */
const posts = (path: TrackPath, from: number, to: number, side: Side): P[] => {
  const out: P[] = [];
  for (let s = from; s <= to; s += 5) out.push(path.pointAt(s, (side === 'right' ? 1 : -1) * (path.width / 2 + 1.1)).map((v) => round(v)) as P);
  return out;
};

const scenery: TrackDef['scenery'] = [
  { type: 'theme', name: 'pampa' },
  { type: 'clouds', count: 16 },
  // --- The autódromo's road circuit: from behind the grid round the outside to the long right-hander, and the links the rallycross borrows its asphalt from.
  { type: 'circuit', id: 'autodromo', points: pxPath([[6, 35.5], [-60, 36], [-125, 48], [-172, 88], [-182, 150], [-146, 208], [-70, 246], [20, 280], [92, 336], [160, 400], [250, 432], [345, 426], [408, 382], [434, 310], [432, 225], [417, 165], [402, 124]]), width: 12, runoff: 0, kerbs: true },
  { type: 'circuit', id: 'link-north', points: pxPath([[232, 130], [243, 104], [262, 76], [288, 50], [318, 38]]), width: 10, runoff: 0 },
  { type: 'circuit', id: 'link-west', points: pxPath([[190, 216], [172, 250], [146, 292], [112, 352]]), width: 10, runoff: 0 },
  { type: 'circuit', id: 'link-east', points: pxPath([[329, 306], [342, 282], [368, 256], [402, 242], [433, 240]]), width: 10, runoff: 0 },
  // --- Ground: mown grass where the TV cameras look across, and churned earth beside the dirt
  { type: 'ground', points: pxPath([[118, 118], [135, 128], [160, 118], [190, 92], [225, 90], [240, 110], [242, 135], [236, 165], [226, 215], [255, 216], [278, 238], [290, 275], [276, 335], [292, 340], [308, 318], [302, 262], [303, 235], [340, 160], [352, 144], [382, 138], [386, 118], [368, 80], [340, 56], [310, 47], [160, 47], [118, 92]]), colour: '#7e8d49' },
  { type: 'ground', points: pxPath([[202, 238], [240, 242], [258, 254], [262, 275], [248, 330], [225, 308], [206, 278]]), colour: '#878d4b' },
  { type: 'ground', points: pxPath([[114, 104], [120, 126], [140, 134], [158, 126], [176, 110], [150, 108]]), colour: '#6f5742' },
  { type: 'ground', points: pxPath([[198, 238], [214, 240], [212, 258], [218, 290], [246, 322], [246, 334], [222, 312], [204, 280]]), colour: '#6f5742' },
  // --- Kerbs, red and white
  kerb('main', S.t1 + 8, S.t1out + 8, 'right'),
  kerb('main', S.t2 - 10, S.t2 + 10, 'left'),
  kerb('main', S.kink - 14, S.kink + 14, 'left'),
  kerb('main', S.link - 6, S.link + 16, 'right'),
  kerb('main', S.bottom - 16, S.split - 2, 'right'),
  kerb('main', S.hairpin - 24, S.hairpin + 20, 'left'),
  kerb('main', S.longRight - 26, S.longRight + 26, 'right'),
  kerb('main', S.last - 10, S.last + 12, 'right'),
  kerb('joker', sJoker(271, 255) - 12, sJoker(271, 255) + 18, 'left'),
  kerb('joker', sJoker(206, 220) - 10, sJoker(206, 220) + 8, 'right'),
  // The posts that mark the inside of the dirt corners.
  { type: 'landmark', style: 'marker-posts', ...frontPx([150, 100], [154, 100]), depth: 1, points: [...posts(mainPath, S.longRight - 40, S.longRight + 45, 'right'), ...posts(mainPath, S.hairpin - 28, S.hairpin + 30, 'left'), ...posts(mainPath, S.kink - 20, S.kink + 20, 'left'), ...posts(mainPath, S.t2 - 14, S.t2 + 14, 'left')] },
  // --- Barriers: sponsor cloths where the public stand, blue and white round the outside of the bends
  wall(0, S.t1 + 6, 'left'),
  wall(0, S.t1 - 20, 'right', { fence: false }),
  blueWall(S.t1 + 6, S.t2 - 8, 'left'),
  wall(S.t2 + 14, S.link - 30, 'left'),
  blueWall(S.link - 30, S.split + 14, 'left'),
  wall(S.split + 14, S.diagonal, 'left'),
  blueWall(S.t2 - 14, S.t2 + 24, 'right'),
  { type: 'barrier', path: 'main', from: S.split + 24, to: S.diagonal - 10, side: 'right', style: 'blocks', gap: 2.4 },
  { type: 'barrier', path: 'joker', from: 16, to: J - 30, side: 'left', style: 'blocks', gap: 2 },
  wall(10, J - 20, 'right', { fence: false }, 'joker'),
  blueWall(S.hairpin - 34, S.hairpin + 26, 'right'),
  blueWall(S.longRight - 50, S.longRight + 46, 'left'),
  wall(S.longRight + 46, S.last - 6, 'left'),
  wall(0, Math.floor(startLen) - 4, 'left', {}, 'start'),
  wall(0, 100, 'right', { fence: false }, 'start'),
  // The grid straight and the lap share their walls where they merge.
  { type: 'barrier', path: 'start', from: 100, to: Math.ceil(startLen), side: 'right', style: 'none' },
  { type: 'barrier', path: 'main', from: S.last - 6, to: Math.floor(mainPath.length) - 15, side: 'left', style: 'none' },
  wall(Math.floor(mainPath.length) - 15, Math.floor(mainPath.length), 'left'),
  // --- The front straight: the big stand, the pit building and race control, the paddock behind
  { type: 'landmark', style: 'stand', ...frontPx([318, 11], [172, 11]), tiers: 14, depth: 16 },
  { type: 'building', style: 'pits', ...rectPx(14, -4, 118, 14), face: 'south' },
  { type: 'building', style: 'cabin', ...rectPx(130, 0, 156, 14), face: 'south' },
  { type: 'paddock', ...rectPx(-10, -78, 150, -22) },
  { type: 'landmark', style: 'trucks', ...frontPx([-20, 62], [62, 62]), depth: 14 },
  { type: 'landmark', style: 'argentina-flags', ...frontPx([360, 14], [322, 5]), depth: 1 },
  { type: 'landmark', style: 'argentina-flags', ...frontPx([166, 18], [120, 18]), depth: 1 },
  { type: 'landmark', style: 'screen', ...frontPx([262, 160], [280, 170]), depth: 3 },
  // --- Stands and crowds round the dirt
  { type: 'landmark', style: 'stand', ...frontPx([77, 66], [77, 134]), tiers: 12, depth: 14 },
  { type: 'landmark', style: 'bleachers', ...frontPx([100, 168], [168, 168]), tiers: 10, depth: 10 },
  { type: 'landmark', style: 'bleachers', ...frontPx([172, 306], [226, 360]), tiers: 10, depth: 10 },
  { type: 'landmark', style: 'argentina-flags', ...frontPx([246, 376], [292, 386]), depth: 1 },
  { type: 'crowd', path: 'main', from: S.t1 + 20, to: S.t1out - 34, side: 'left', depth: 12 },
  { type: 'crowd', path: 'main', from: S.t2 + 16, to: S.kink + 6, side: 'left', depth: 11 },
  { type: 'landmark', style: 'tents', ...frontPx([372, 172], [366, 222]), depth: 7 },
];

const track: TrackDef = {
  id: 'track-08',
  name: 'Argentina',
  notes: 'A rallycross circuit at an Argentine autódromo, after the World RX of Argentina. Traced from tracks/source/track-08-layout.png by scripts/trace-track-08.ts.',
  metresPerDrawingPx: round(SCALE, 4),
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: JOKER_WIDTH, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 14, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: { main: surfaceRuns(mainPx), joker: surfaceRuns(jokerPx), start: surfaceRuns(startPx) },
  elevation: { plane: { h0: 2, dhdx: 0, dhdz: 0 }, bumps },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 78, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [],
  cameras: [],
  scenery,
};

// The jump, on the dirt straight after turn 2 (the event map marks one on its dirt straight).
{
  const s = sMain(336, 195);
  const p = mainPath.sample(s);
  track.elevation.ridges = [{ x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.85, up: 9, down: 20, halfWidth: 8.5, edge: 6 }];
  track.jumps = [{ path: 'main', s, note: 'The dirt straight jump' }];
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
