/**
 * npx tsx scripts/trace-track-01.ts
 *
 * Builds tracks/track-01.json from Luke's drawing (tracks/source/track-01-layout.png):
 * black = asphalt, yellow = dirt. The waypoints below were placed by hand along
 * each route and are snapped sideways onto the middle of the drawn band.
 * Also writes tracks/source/track-01-trace-check.png (traced lines over the drawing).
 *
 * Everything that isn't in the drawing (scale, elevation, grid, jump) is set
 * here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, colourAt, distAt, loadDrawing, polylineLength, snapSideways } from './lib/drawingTrace';
import type { TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';

const ROOT = resolve(import.meta.dirname, '..');
const DRAWING = resolve(ROOT, 'tracks/source/track-01-layout.png');
const OUT = resolve(ROOT, 'tracks/track-01.json');
const CHECK = resolve(ROOT, 'tracks/source/track-01-trace-check.png');

/** Target lap length for the main route, metres ("approx 1 km"). */
const LAP_LENGTH_M = 1000;
/** Start/finish line in the drawing (the white line), px. */
const START_LINE_PX: [number, number] = [2437, 1048];

type P = [number, number];

// Main lap, in driving order from the start line (heading left, down the straight).
const MAIN: P[] = [
  [2437, 1048], [2250, 1048], [2000, 1048], [1700, 1048], [1400, 1048], [1100, 1048], [850, 1048], [680, 1047],
  // Right turn up the inner link (the joker carries on to the far-left loop).
  [590, 1040], [525, 1010], [482, 960], [465, 905], [472, 850], [505, 805], [560, 782], [625, 795],
  // Infield, back to the right and climbing.
  [750, 797], [900, 797], [1040, 797], [1110, 785], [1190, 745], [1260, 690], [1330, 652], [1400, 642],
  [1470, 652], [1600, 698], [1750, 750], [1880, 798], [1980, 826], [2060, 822], [2130, 790], [2185, 735],
  [2225, 660], [2262, 575],
  // Dirt: up and over the hill.
  [2310, 510], [2375, 450], [2460, 405], [2560, 400], [2700, 428], [2830, 448], [2930, 432], [3000, 385],
  [3045, 320], [3085, 230], [3140, 140], [3210, 92], [3300, 62], [3390, 75], [3460, 120], [3530, 190],
  [3610, 270], [3690, 350], [3750, 440], [3775, 540], [3745, 630], [3680, 690], [3600, 705], [3510, 690],
  [3430, 648], [3355, 635], [3285, 652], [3230, 690], [3185, 742], [3140, 798], [3085, 845], [3000, 830],
  [2900, 815], [2800, 792], [2700, 786], [2620, 812], [2565, 880], [2548, 955],
  // Down onto the straight and across the line.
  [2532, 1012], [2490, 1042],
];

// Joker: leaves the main straight where the main lap turns up the inner link,
// runs round the far-left loop and rejoins on the infield.
const JOKER: P[] = [
  [680, 1047], [520, 1048], [360, 1048], [220, 1046], [130, 1030], [75, 985], [50, 920], [55, 850], [85, 785],
  [130, 735], [210, 700], [300, 668], [380, 645], [450, 645], [530, 690], [610, 745], [680, 780], [750, 797],
];

// Start spur: the grid stretch to the right of the line, joining the main straight.
const START: P[] = [
  [3420, 1048], [3200, 1048], [2950, 1048], [2700, 1048], [2440, 1048],
];

/** Waypoints whose sideways snap would be pulled off by a junction: kept as placed. */
const NO_SNAP = new Set(['main:7', 'main:8', 'main:9', 'main:10', 'main:11', 'main:12', 'main:13', 'main:14', 'main:15', 'main:16', 'main:71', 'main:72', 'main:73', 'joker:0', 'joker:1', 'joker:14', 'joker:15', 'joker:16', 'joker:17']);

const drawing = await loadDrawing(DRAWING);

function trace(name: string, pts: P[]): P[] {
  return pts.map((p, i) => {
    if (NO_SNAP.has(`${name}:${i}`)) return p;
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    return snapSideways(drawing, p, [next[0] - prev[0], next[1] - prev[1]], 60);
  });
}

const mainPx = catmullRom(trace('main', MAIN), true, 6);
const jokerPx = catmullRom(trace('joker', JOKER), false, 6);
const startPx = catmullRom(trace('start', START), false, 6);

const mainLenPx = polylineLength(mainPx, true);
const SCALE = LAP_LENGTH_M / mainLenPx; // metres per px
const toM = ([x, y]: P): P => [round((x - START_LINE_PX[0]) * SCALE), round((y - START_LINE_PX[1]) * SCALE)];
function round(v: number) {
  return Math.round(v * 100) / 100;
}

// Widths: twice the distance-to-edge on the traced line, median per route.
function medianWidthM(px: P[]) {
  const w = px.map((p) => 2 * distAt(drawing, p[0], p[1])).filter((v) => v > 20).sort((a, b) => a - b);
  return round(w[Math.floor(w.length / 2)] * SCALE);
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
function controlPoints(px: P[], everyM: number): P[] {
  const out: P[] = [px[0]];
  let acc = 0;
  for (let i = 1; i < px.length; i++) {
    acc += Math.hypot(px[i][0] - px[i - 1][0], px[i][1] - px[i - 1][1]) * SCALE;
    if (acc >= everyM) {
      out.push(px[i]);
      acc = 0;
    }
  }
  return out.map(toM);
}

const mainCtrl = controlPoints(mainPx, 6);
const jokerCtrl = controlPoints(jokerPx, 6);
jokerCtrl.push(toM(jokerPx[jokerPx.length - 1]));
const startCtrl = controlPoints(startPx, 6);
startCtrl.push(toM(startPx[startPx.length - 1]));

const track: TrackDef = {
  id: 'track-01',
  name: 'Serra Alta (placeholder name)',
  notes: 'Based on the layout of Pista Automóvel de Montalegre. Traced from tracks/source/track-01-layout.png by scripts/trace-track-01.ts.',
  metresPerDrawingPx: round(SCALE * 10000) / 10000,
  paths: {
    main: { closed: true, width: Math.max(12, medianWidthM(mainPx)), points: mainCtrl },
    joker: { closed: false, width: 12, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 16, points: startCtrl, to: { path: 'main' } },
  },
  surfaces: {
    main: surfaceRuns(mainPx),
  },
  // Height (m) = plane + bumps. The whole circuit sits on a hillside: the start
  // straight runs steeply downhill to the left (about 8.5%), the dirt section
  // climbs over the hill at the top right.
  elevation: {
    plane: { h0: 0, dhdx: 0.085, dhdz: -0.05 },
    bumps: [
      // The hill the dirt loop climbs over.
      { x: round((3330 - START_LINE_PX[0]) * SCALE), z: round((330 - START_LINE_PX[1]) * SCALE), r: 45, h: 4 },
      // Hollow at the bottom of the straight, so the hairpin sits in a dip.
      { x: round((250 - START_LINE_PX[0]) * SCALE), z: round((900 - START_LINE_PX[1]) * SCALE), r: 40, h: -2.5 },
    ],
  },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 6, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.4, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [],
  cameras: [],
  scenery: [
    { type: 'theme', name: 'highland' },
    // Flat service area south of the start straight.
    { type: 'paddock', x0: -20, z0: 24, x1: 118, z1: 50 },
    // The main stand, on the outside of the start straight.
    { type: 'grandstand', path: 'main', from: 45, to: 125, side: 'left', tiers: 7 },
  ],
};

// The jump: a ridge across the dirt back straight, before the drop to the finish.
// It sits on the straight (s 905-935) so cars land before the left-hander; the
// long landing slope matches the drop beyond, for about 0.9 s of airtime.
const JUMP_S = 914;
{
  const main = new TrackPath(track.paths.main);
  const p = main.sample(JUMP_S);
  track.elevation.ridges = [
    { x: round(p.x), z: round(p.z), dirX: Math.round(p.tx * 1000) / 1000, dirZ: Math.round(p.tz * 1000) / 1000, h: 1.2, up: 8, down: 30, halfWidth: 9, edge: 10 },
  ];
  track.jumps = [{ path: 'main', s: JUMP_S, note: 'Dirt crest' }];
}

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
console.log(`main ${polylineLength(mainCtrl, true).toFixed(0)} m, joker ${polylineLength(jokerCtrl, false).toFixed(0)} m, start ${polylineLength(startCtrl, false).toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px, width ${track.paths.main.width} m`);
console.log('surfaces', track.surfaces.main);

// Check image: traced routes over the drawing.
const img = await loadImage(DRAWING);
const c = createCanvas(img.width, img.height);
const ctx = c.getContext('2d');
ctx.fillStyle = '#ffffff';
ctx.fillRect(0, 0, c.width, c.height);
ctx.drawImage(img, 0, 0);
const draw = (pts: P[], closed: boolean, colour: string, raw: P[]) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 5;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (closed) ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = colour;
  for (const [x, y] of raw) {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
};
draw(mainPx, true, '#ff2bd6', MAIN);
draw(jokerPx, false, '#20d0ff', JOKER);
draw(startPx, false, '#40ff60', START);
writeFileSync(CHECK, c.toBuffer('image/png'));
