/**
 * npx tsx scripts/trace-track-09.ts
 *
 * Builds tracks/track-09.json from Luke's event map (tracks/source/track-09-map.jpg):
 * the rallycross circuit on the Central Harbourfront in Hong Kong. The map shows
 * the road in one colour, so the surfaces come from Luke's second, shorter map
 * (dirt from just after turn 6 round to just after turn 2, asphalt on the streets).
 * The waypoints below follow the white centre line on the map. Also writes the
 * layout in the style of the other tracks (tracks/source/track-09-layout.png,
 * black = asphalt, yellow = dirt) and tracks/source/track-09-trace-check.png.
 *
 * How the map is read: the grid is on the stub at the right, facing left, and
 * runs straight into the dirt straight. The lap turns left (turns 1 and 2) out
 * onto Lung Wo Road, left again (turn 3), out to the hairpin (turn 4) and back
 * along the other side of one shared wall, right (turn 5) up to turn 6, then
 * onto the dirt, over the jump and right round turn 7 to the line. The joker
 * leaves before the jump and takes the tight loop inside it (7a, 7b, 7c).
 *
 * Everything that isn't in the map (scale, widths, elevation, grid, scenery)
 * is set here too, so the track can be re-generated after tweaking.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catmullRom, polylineLength } from './lib/drawingTrace';
import type { SurfaceRun, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { hongKongScenery } from './lib/hongKongScenery';

const ROOT = resolve(import.meta.dirname, '..');
const MAP = resolve(ROOT, 'tracks/source/track-09-map.jpg');
const LAYOUT = resolve(ROOT, 'tracks/source/track-09-layout.png');
const OUT = resolve(ROOT, 'tracks/track-09.json');
const CHECK = resolve(ROOT, 'tracks/source/track-09-trace-check.png');

/** Main lap length (m): the published length of the full circuit. */
const LAP_LENGTH_M = 1225;
/** The timing line, under the gantry (px). */
const LINE: P = [358.3, 318.3];
const MAIN_WIDTH = 14;
const JOKER_WIDTH = 10;
/** Metres between the centre lines of the two sides of the shared wall. */
const TWIN_M = 16.4;
/** Metres per map px, before the exact scale is known (only used to lay out the hairpin). */
const ROUGH_SCALE = 0.561;

type P = [number, number];

// Lung Wo Road: out from turn 3 to the hairpin. The way back runs beside it, one wall between them.
const OUT_LEG: P[] = [[370, 473], [400, 472], [450, 469.5], [500, 467], [550, 466.3], [600, 465], [650, 462], [700, 457], [740, 452], [768, 448.5]];
const TWIN_PX = TWIN_M / ROUGH_SCALE;
const { HAIRPIN, BACK_LEG } = (() => {
  const px = catmullRom(OUT_LEG, false, 2);
  const beside = (i: number, d: number): P => {
    const [a, b] = [px[Math.max(0, i - 2)], px[Math.min(px.length - 1, i + 2)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [px[i][0] - ((b[1] - a[1]) / l) * d, px[i][1] + ((b[0] - a[0]) / l) * d];
  };
  const end = px.length - 1;
  const [cx, cy] = beside(end, TWIN_PX / 2);
  const a0 = Math.atan2(px[end][1] - cy, px[end][0] - cx);
  const turn = Array.from({ length: 7 }, (_, k): P => [cx + (Math.cos(a0 + (k * Math.PI) / 6) * TWIN_PX) / 2, cy + (Math.sin(a0 + (k * Math.PI) / 6) * TWIN_PX) / 2]);
  const back: P[] = [];
  for (let i = end - 12; i > 0 && px[i][0] > 440; i -= 12) back.push(beside(i, TWIN_PX));
  return { HAIRPIN: turn, BACK_LEG: back };
})();

// Main lap, in driving order from the timing line.
const MAIN: P[] = [
  LINE, [325, 306.4], [310, 303], [297.5, 303.5], [285, 309.5], [275, 321], [268.5, 340], [266.5, 360], [270, 375], [278.8, 388.8], [290, 397.5], [304, 401.5],
  [322, 403.5], [336, 410], [345, 421], [350, 436], [354, 452], [357, 461], [362, 469.5],
  ...OUT_LEG.slice(0, -1), ...HAIRPIN, ...BACK_LEG,
  [410, 501.5], [380, 502.8], [350, 502.8], [300, 502.5], [250, 502], [220, 498], [201, 486.5], [191.5, 467.5], [187, 442.5], [181.5, 400], [176.5, 360], [172.5, 320], [170.5, 288], [174.5, 263],
  [187.5, 235], [197.5, 215.5], [204.5, 209], [213.5, 206.5], [225, 208], [250, 217], [287.5, 229.5], [330, 241], [387.5, 252], [445, 260.8], [477.5, 265.5], [500, 269.5], [517.5, 277.5], [532.5, 292.5], [539, 307.5], [539.5, 323],
  [534, 340], [522.5, 353], [508, 360.5], [490, 361.5], [470, 355.8], [450, 349.2], [400, 332.5],
];

// Joker: off to the right before the jump, down beside the start straight, 7a, 7b and the tight 7c.
const JOKER: P[] = [
  [262, 221.2], [277, 230], [292, 242.5], [310, 259], [325, 272.5], [338, 281], [355, 288], [375, 295], [398, 303], [422, 311.3], [438, 316.3], [448.5, 314], [451.5, 304], [448.5, 295.5], [453, 289.2], [464, 288.6], [482, 291.6], [496, 294.5], [503.5, 302], [505.5, 312],
  [502, 321.5], [493, 328.5], [480, 336], [466, 343], [449, 346.2], [432, 343],
];

// Start spur: one straight line from the back of the grid to a few metres before the timing line.
const START_BACK: P = [632, 412];
const START: P[] = Array.from({ length: 12 }, (_, i): P => {
  const f = i / 11;
  const end: P = [LINE[0] + 10, LINE[1] + 3.5];
  return [START_BACK[0] + (end[0] - START_BACK[0]) * f, START_BACK[1] + (end[1] - START_BACK[1]) * f];
});

/** Take the small kinks out of a line: each point becomes the average of its neighbours (`n` each side, fewer near an open end). */
function smoothed(px: P[], closed: boolean, n = 3): P[] {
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

const mainPx = smoothed(catmullRom(MAIN, true, 1), true);
// Junction ends sit exactly on the lap's spline.
const onMain = (p: P): P => mainPx.reduce((best, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]) ? q : best));
const jokerPts = [...JOKER];
jokerPts[0] = onMain(jokerPts[0]);
jokerPts[jokerPts.length - 1] = onMain(jokerPts[jokerPts.length - 1]);
const jokerPx = smoothed(catmullRom(jokerPts, false, 1), false);
const startPts = [...START];
startPts[startPts.length - 1] = onMain(startPts[startPts.length - 1]);
const startPx = catmullRom(startPts, false, 1);

const SCALE = LAP_LENGTH_M / polylineLength(mainPx, true); // metres per px
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
/** A map position in track metres. */
const at = (x: number, y: number): P => [round((x - LINE[0]) * SCALE), round((y - LINE[1]) * SCALE)];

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

const mainCtrl = controlPoints(mainPx, 5.5, true);
const jokerCtrl = controlPoints(jokerPx, 5, false);
const startCtrl = controlPoints(startPx, 6, false);
const mainPath = new TrackPath({ closed: true, width: MAIN_WIDTH, points: mainCtrl });
const jokerPath = new TrackPath({ closed: false, width: JOKER_WIDTH, points: jokerCtrl });
const startPath = new TrackPath({ closed: false, width: MAIN_WIDTH, points: startCtrl });
/** Distance along a route of a map position. */
const sMain = (x: number, y: number) => Math.round(mainPath.project(...at(x, y)).s);
const sStart = (x: number, y: number) => Math.round(startPath.project(...at(x, y)).s);

// Surfaces: dirt from just after turn 6, over the jump and round to just after turn 2.
const DIRT_ENDS = sMain(348.5, 431);
const DIRT_STARTS = sMain(250, 217);
const L = round(mainPath.length);
const surfaces: TrackDef['surfaces'] = {
  main: [{ from: 0, to: DIRT_ENDS, type: 'dirt' }, { from: DIRT_ENDS, to: DIRT_STARTS, type: 'asphalt' }, { from: DIRT_STARTS, to: L, type: 'dirt' }] as SurfaceRun[],
  joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }],
  start: [{ from: 0, to: sStart(530, 376), type: 'asphalt' }, { from: sStart(530, 376), to: round(startPath.length), type: 'dirt' }],
};

const S = {
  t1: sMain(268.5, 340),
  t2: sMain(336, 410),
  t3: sMain(358, 465),
  hairpin: sMain(...OUT_LEG[OUT_LEG.length - 1]),
  hairpinEnd: sMain(...HAIRPIN[HAIRPIN.length - 1]),
  t5: sMain(200, 486),
  t6: sMain(209, 207.5),
  split: sMain(...JOKER[0]),
  t7: sMain(539, 312),
  merge: sMain(...JOKER[JOKER.length - 1]),
};
/** The front row, level with the START board on the map. */
const FRONT_ROW = [561, 387.5] as P;

const track: TrackDef = {
  id: 'track-09',
  name: 'Hong Kong',
  notes: 'The rallycross circuit on the Central Harbourfront, Hong Kong. Traced from tracks/source/track-09-map.jpg by scripts/trace-track-09.ts.',
  metresPerDrawingPx: round(SCALE, 4),
  paths: {
    main: { closed: true, width: MAIN_WIDTH, points: mainCtrl },
    joker: { closed: false, width: JOKER_WIDTH, points: jokerCtrl, from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: MAIN_WIDTH, points: startCtrl, to: { path: 'main' } },
  },
  surfaces,
  // Reclaimed land: dead level, 4 m above the harbour.
  elevation: { plane: { h0: 4, dhdx: 0, dhdz: 0 }, bumps: [] },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: round(startPath.length - sStart(...FRONT_ROW)), rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'left', slots: 15 },
  jumps: [],
  cameras: [],
  scenery: hongKongScenery({ at, S, L, J: Math.floor(jokerPath.length), startLength: Math.floor(startPath.length), sMain, sStart, sharedGap: round((TWIN_PX * SCALE - MAIN_WIDTH) / 2) }),
};

// The jump, in the box marked on the map.
{
  const s = sMain(388, 252);
  const p = mainPath.sample(s);
  track.elevation.ridges = [{ x: round(p.x), z: round(p.z), dirX: round(p.tx, 3), dirZ: round(p.tz, 3), h: 0.64, up: 9, down: 20, halfWidth: 9, edge: 5 }];
  track.jumps = [{ path: 'main', s, note: 'The harbour jump' }];
}

writeFileSync(OUT, JSON.stringify(track, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2]') + '\n');
const dirt = surfaces.main!.filter((r) => r.type === 'dirt').reduce((a, r) => a + r.to - r.from, 0);
console.log(`main ${mainPath.length.toFixed(0)} m, ${((dirt / L) * 100).toFixed(0)}% dirt, joker ${jokerPath.length.toFixed(0)} m (replaces ${S.merge - S.split}), start ${startPath.length.toFixed(0)} m, scale ${SCALE.toFixed(4)} m/px`);
console.log('stations', S, 'dirt ends', DIRT_ENDS, 'starts', DIRT_STARTS);

// The layout in the same style as the other tracks' drawings, and the traced routes over the map.
const img = await loadImage(MAP);
const stroke = (ctx: ReturnType<ReturnType<typeof createCanvas>['getContext']>, line: P[], closed: boolean, colour: string, width: number, k: number, [ox, oy]: P = [0, 0]) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo((x - ox) * k, (y - oy) * k) : ctx.moveTo((x - ox) * k, (y - oy) * k)));
  if (closed) ctx.closePath();
  ctx.stroke();
};
{
  const k = 2;
  const o: P = [140, 180];
  const c = createCanvas(680 * k, 350 * k);
  const ctx = c.getContext('2d');
  const w = (m: number) => (m / SCALE) * k;
  const [BLACK, YELLOW] = ['#2b2a29', '#dccf72'];
  /** The part of a route between two distances, in map px. */
  const part = (path: TrackPath, from: number, to: number): P[] => {
    const out: P[] = [];
    for (let s = from; s <= to; s += 1) {
      const [x, z] = path.pointAt(s, 0);
      out.push([x / SCALE + LINE[0], z / SCALE + LINE[1]]);
    }
    return out;
  };
  stroke(ctx, startPx, false, BLACK, w(MAIN_WIDTH), k, o);
  stroke(ctx, part(mainPath, DIRT_ENDS, DIRT_STARTS), false, BLACK, w(MAIN_WIDTH), k, o);
  stroke(ctx, jokerPx, false, YELLOW, w(JOKER_WIDTH), k, o);
  stroke(ctx, [...part(mainPath, DIRT_STARTS, L), ...part(mainPath, 0, DIRT_ENDS)], false, YELLOW, w(MAIN_WIDTH), k, o);
  writeFileSync(LAYOUT, c.toBuffer('image/png'));
}
{
  const k = 2;
  const c = createCanvas(img.width * k, img.height * k);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  stroke(ctx, mainPx, true, '#ff2bd6', 3, k);
  stroke(ctx, jokerPx, false, '#20d0ff', 3, k);
  stroke(ctx, startPx, false, '#40ff60', 3, k);
  writeFileSync(CHECK, c.toBuffer('image/png'));
}
