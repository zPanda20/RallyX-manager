/**
 * npm run template
 * Renders liveries/template/livery-template.png (2048 x 1024): the car's real
 * outline in each of the five panels, labelled, with the number plate areas.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import * as THREE from 'three';
import { loadCarNode } from './lib/loadCarNode';
import { carTriangles, isLiveryMaterial, panelWeights } from './lib/carTriangles';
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

const OUT = resolve(import.meta.dirname, '../liveries/template/livery-template.png');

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

const template = await loadCarNode();
const tris = carTriangles(template);

const canvas = createCanvas(TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
const ctx = canvas.getContext('2d');
ctx.fillStyle = C.page;
ctx.fillRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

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

  const proj = (pt: [number, number, number]) => carToTemplate(p, pt);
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
    path([proj(t.a), proj(t.b), proj(t.c)]);
    ctx.fill();
    ctx.stroke();
  }

  // 2. Faces back to front, each followed by its crease lines (hidden-line removal by overdraw).
  for (const { t } of visible) {
    const pts = [proj(t.a), proj(t.b), proj(t.c)];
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

  // 4. Number plate safe areas (the runtime plate covers the livery here).
  for (const quad of plateQuads(p)) {
    ctx.setLineDash([12, 7]);
    ctx.strokeStyle = C.plate;
    ctx.lineWidth = 3;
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
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('NUMBER', cx, cy - 16);
    ctx.fillText('PLATE', cx, cy);
    ctx.font = '12px Arial, sans-serif';
    ctx.fillText('added in game', cx, cy + 16);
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

function plateQuads(p: Panel): [number, number][][] {
  const quads: [number, number][][] = [];
  const corners = (c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, w: number, h: number) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sy]) => {
      const q = c.clone().addScaledVector(right, (sx * w) / 2).addScaledVector(up, (sy * h) / 2);
      return carToTemplate(p, [q.x, q.y, q.z]);
    });
  if (p.id === 'left' || p.id === 'right') {
    const b = template.baked.boards.find((x) => x.side === p.id);
    const sign = p.id === 'left' ? 1 : -1;
    const c = b ? b.center : new THREE.Vector3(sign * 0.856, DOOR_PLATE.centerY, DOOR_PLATE.centerZ);
    quads.push(corners(c, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), DOOR_PLATE.width, DOOR_PLATE.height));
  }
  if (p.id === 'top') {
    quads.push(
      corners(new THREE.Vector3(0, ROOF_PLATE.y, ROOF_PLATE.centerZ), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), ROOF_PLATE.width, ROOF_PLATE.height),
    );
  }
  return quads;
}

function dot(a: [number, number, number], b: readonly number[]) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function drawLegend(c: SKRSContext2D) {
  const x = 1035;
  const y = 912;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillStyle = C.text;
  c.font = 'bold 18px Arial, sans-serif';
  c.fillText('RALLY CAR 01 · LIVERY TEMPLATE 2048 × 1024', x, y);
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
  c.fillText('"Rally Car 01" by vinish.dev, CC BY 4.0', x, iy + 50);
}

for (const p of PANELS) drawPanel(p);
drawLegend(ctx);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, canvas.toBuffer('image/png'));
console.log(`wrote ${OUT}`);
