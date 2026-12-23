/**
 * npm run template
 * Renders a livery template (2048 x 1024) for every car: its real outline in each
 * of the five panels, labelled, with the number plate and badge areas.
 * liveries/template/livery-template.png is Rally Car 01; our own cars are <id>.png.
 *
 * Our own cars fetch their paint from a little higher or lower than where it lands,
 * so that every livery fits every car. Their templates are drawn where the paint is
 * fetched from: what you paint on a line lands on that line.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import * as THREE from 'three';
import { loadCarNode } from './lib/loadCarNode';
import { CARS } from './cars';
import { carTriangles, isLiveryMaterial, modelTriangles, panelWeights, type CarTri } from './lib/carTriangles';
import data from '../data/cars.json';
import {
  DOOR_PLATE,
  PANELS,
  PX_PER_M,
  ROOF_PLATE,
  TEMPLATE_HEIGHT,
  TEMPLATE_WIDTH,
  carToTemplate,
  panelPixelSize,
  type Panel,
} from '../src/livery/layout';

const DIR = resolve(import.meta.dirname, '../liveries/template');

const C = {
  page: '#f4f5f7',
  panelBg: '#e3e7ec',
  panelBorder: '#9aa3ad',
  outline: '#14171b',
  line: '#2a2f36',
  own: '#ffffff',
  blend: '#cdd5de',
  other: '#a9b3bf',
  glass: '#6e8496',
  dark: '#555b63',
  plate: '#e0362c',
  text: '#1c2026',
  sub: '#5d6670',
};

type P = [number, number, number];
/** A runtime plate or badge: its corners on the car, and the panel it shows on. */
interface Spot {
  panel: Panel['id'];
  words: string[];
  corners: P[];
}

/** The car being drawn. */
let tris: CarTri[] = [];
let spots: Spot[] = [];
let ctx: SKRSContext2D;

function faceColour(material: string, n: THREE.Vector3, panel: Panel): string {
  if (material === 'Glass') return C.glass;
  if (!isLiveryMaterial(material)) return C.dark;
  const w = panelWeights(n).get(panel.id)!;
  if (w >= 0.5) return C.own;
  if (w > 0.02) return C.blend;
  return C.other;
}

function drawPanel(p: Panel) {
  const { w, h } = panelPixelSize(p);
  ctx.save();
  ctx.fillStyle = C.panelBg;
  ctx.fillRect(p.x, p.y, w, h);
  ctx.beginPath();
  ctx.rect(p.x, p.y, w, h);
  ctx.clip();

  const view = new THREE.Vector3(...p.normal);
  const visible = tris
    .filter((t) => t.normal.dot(view) > 1e-3)
    .map((t) => ({ t, depth: (dot(t.a, p.normal) + dot(t.b, p.normal) + dot(t.c, p.normal)) / 3 }))
    .sort((x, y) => x.depth - y.depth);

  const corners = (t: CarTri) => (t.paint ?? [t.a, t.b, t.c]).map((pt) => carToTemplate(p, pt));
  const proj = (pt: P) => carToTemplate(p, pt);
  const path = (pts: [number, number][]) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath();
  };

  // 1. Silhouette: every visible face, filled and stroked wide in the outline colour.
  ctx.lineJoin = 'round';
  ctx.fillStyle = C.outline;
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 5;
  for (const { t } of visible) {
    path(corners(t));
    ctx.fill();
    ctx.stroke();
  }

  // 2. Faces back to front, each followed by its crease lines (hidden-line removal by overdraw).
  for (const { t } of visible) {
    const pts = corners(t);
    const col = faceColour(t.material, t.normal, p);
    path(pts);
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.3; // closes hairline seams between faces
    ctx.fill();
    ctx.stroke();
    if (t.creases.length) {
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const [i, j] of t.creases) {
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[j][0], pts[j][1]);
      }
      ctx.stroke();
    }
  }

  // 3. Centre line on symmetric views.
  if (p.id === 'top' || p.id === 'front' || p.id === 'rear') {
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(30,110,220,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (p.id === 'top') {
      const [x0, y0] = proj([0, 0, -2.15]);
      const [x1, y1] = proj([0, 0, 2.15]);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    } else {
      const [x0, y0] = proj([0, 0, 0]);
      const [x1, y1] = proj([0, 1.65, 0]);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 4. Number plates and badges (added at runtime, they cover the livery here).
  for (const { words, corners } of spots.filter((x) => x.panel === p.id)) {
    const small = words.length === 1;
    // A badge moves as one piece; the lights and ledges round it move by different amounts.
    const middle = corners[0].map((v, i) => (v + corners[2][i]) / 2) as P;
    const from = paintUnder(middle, p);
    const quad = corners.map((q) => carToTemplate(p, small ? (q.map((v, i) => v + from[i] - middle[i]) as P) : paintUnder(q, p)));
    ctx.setLineDash(small ? [5, 3] : [12, 7]);
    ctx.strokeStyle = C.plate;
    ctx.lineWidth = small ? 1.5 : 3;
    ctx.fillStyle = 'rgba(224,54,44,0.10)';
    ctx.beginPath();
    quad.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    const cx = quad.reduce((s, q) => s + q[0], 0) / 4;
    const cy = quad.reduce((s, q) => s + q[1], 0) / 4;
    ctx.fillStyle = C.plate;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    words.forEach((word, i) => {
      ctx.font = small ? 'bold 9px Arial, sans-serif' : i < 2 ? 'bold 14px Arial, sans-serif' : '12px Arial, sans-serif';
      ctx.fillText(word, cx, cy + (small ? 0 : (i - 1) * 16));
    });
  }
  ctx.restore();

  // Border and labels.
  ctx.strokeStyle = C.panelBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(p.x - 0.5, p.y - 0.5, w + 1, h + 1);
  ctx.fillStyle = C.text;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(p.label, p.x, p.y - 10);
  const labelW = ctx.measureText(p.label).width;
  ctx.fillStyle = C.sub;
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(p.hint, p.x + labelW + 18, p.y - 10);
}

/** Where in the livery the paint under a point comes from, seen from this panel. */
function paintUnder(q: P, p: Panel): P {
  const flat = (pt: P) => [dot(pt, p.uAxis), dot(pt, p.vAxis)];
  const [x, y] = flat(q);
  let best: P = q;
  let gap = Infinity;
  for (const t of tris) {
    if (!t.paint || t.normal.dot(new THREE.Vector3(...p.normal)) < 0.3) continue;
    const [[ax, ay], [bx, by], [cx, cy]] = [t.a, t.b, t.c].map(flat);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
    const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const blend = (a: P, b: P, c: P) => a.map((n, i) => n + u * (b[i] - n) + v * (c[i] - n)) as P;
    // The surface it lies on, not a wing in front of it.
    const d = Math.abs(dot(blend(t.a, t.b, t.c), p.normal) - dot(q, p.normal));
    if (d < gap) [gap, best] = [d, blend(...t.paint)];
  }
  return best;
}

const rectangle = (c: P, right: P, up: P, w: number, h: number): P[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => c.map((v, i) => v + (right[i] * sx * w) / 2 + (up[i] * sy * h) / 2) as P);

function plateSpots(left: P, right: P, roof: P): Spot[] {
  const words = ['NUMBER', 'PLATE', 'added in game'];
  const door = (c: P) => rectangle(c, [0, 0, 1], [0, 1, 0], DOOR_PLATE.width, DOOR_PLATE.height);
  return [
    { panel: 'left', words, corners: door(left) },
    { panel: 'right', words, corners: door(right) },
    { panel: 'top', words, corners: rectangle(roof, [1, 0, 0], [0, 0, 1], ROOF_PLATE.width, ROOF_PLATE.height) },
  ];
}

function dot(a: [number, number, number], b: readonly number[]) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function drawLegend(c: SKRSContext2D, name: string, credit: string) {
  const x = 1035;
  const y = 912;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillStyle = C.text;
  c.font = 'bold 18px Arial, sans-serif';
  c.fillText(`${name.toUpperCase()} · LIVERY TEMPLATE 2048 × 1024`, x, y);
  c.font = '14px Arial, sans-serif';
  c.fillStyle = C.sub;
  c.fillText(`Paint over this, save as liveries/<id>.png. ${PX_PER_M} px = 1 m on every panel. Only the car shape is used.`, x, y + 22);
  const items: [string, string][] = [
    [C.own, 'Painted from this panel'],
    [C.blend, 'Blends with the next panel'],
    [C.other, 'Uses another panel'],
    [C.glass, 'Glass (not painted)'],
    [C.dark, 'Trim, lights, wheels'],
  ];
  let ix = x;
  const iy = y + 52;
  c.font = '14px Arial, sans-serif';
  for (const [col, label] of items) {
    c.fillStyle = col;
    c.fillRect(ix, iy - 9, 18, 18);
    c.strokeStyle = C.outline;
    c.lineWidth = 1;
    c.strokeRect(ix + 0.5, iy - 8.5, 17, 17);
    c.fillStyle = C.text;
    c.fillText(label, ix + 24, iy);
    ix += 24 + c.measureText(label).width + 20;
  }
  c.fillStyle = C.sub;
  c.font = '13px Arial, sans-serif';
  c.fillText('Transparent pixels show the Paint / Paint2 colours from liveries.json. Text reads correctly on the car as drawn here.', x, iy + 30);
  c.fillText(credit, x, iy + 50);
}

function draw(name: string, file: string, credit: string) {
  const canvas = createCanvas(TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  ctx = canvas.getContext('2d');
  ctx.fillStyle = C.page;
  ctx.fillRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
  for (const p of PANELS) drawPanel(p);
  drawLegend(ctx, name, credit);
  writeFileSync(resolve(DIR, `${file}.png`), canvas.toBuffer('image/png'));
  console.log(`wrote liveries/template/${file}.png`);
}

mkdirSync(DIR, { recursive: true });

const old = await loadCarNode();
tris = carTriangles(old);
const board = (side: 'left' | 'right'): P => {
  const c = old.plates.doors.find((d) => d.side === side)?.center;
  return c ? [c.x, c.y, c.z] : [side === 'left' ? 0.856 : -0.856, DOOR_PLATE.centerY, DOOR_PLATE.centerZ];
};
spots = plateSpots(board('left'), board('right'), [0, ROOF_PLATE.y, ROOF_PLATE.centerZ]);
draw('Rally Car 01', 'livery-template', '"Rally Car 01" by vinish.dev, CC BY 4.0');

interface Extras {
  plates: { door: { center: P }; roof: { center: P } };
  badges: { center: P; normal: P; width: number; height: number }[];
}
for (const { id, make, name } of data.cars) {
  if (!CARS[id]) continue;
  const car = CARS[id]();
  tris = modelTriangles(car);
  const { plates, badges } = car.extras as Extras;
  const [x, y, z] = plates.door.center;
  spots = [
    ...plateSpots([x, y, z], [-x, y, z], plates.roof.center),
    ...badges.map((b): Spot => ({ panel: b.normal[2] > 0 ? 'front' : 'rear', words: ['BADGE'], corners: rectangle(b.center, [1, 0, 0], [0, 1, 0], b.width, b.height) })),
  ];
  draw(`${make} ${name}`, id, 'Red boxes are added in the game and cover the paint. The rear pillar is drawn a little behind its window: that is where its paint comes from.');
}
