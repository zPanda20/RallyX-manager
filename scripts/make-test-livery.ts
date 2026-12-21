/**
 * npm run test-livery
 * Writes liveries/test-arrows.png: each panel a different colour, with its
 * name, an arrow to the front, and L / R marks, painted over the template.
 * Used to check that every panel lands on the right side and nothing is mirrored.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCanvas, loadImage, type SKRSContext2D } from '@napi-rs/canvas';
import { PANELS, PX_PER_M, TEMPLATE_HEIGHT, TEMPLATE_WIDTH, carToTemplate, panelById, panelPixelSize, type PanelId } from '../src/livery/layout';

const TEMPLATE = resolve(import.meta.dirname, '../liveries/template/livery-template.png');
const OUT = resolve(import.meta.dirname, '../liveries/test-arrows.png');
if (!existsSync(TEMPLATE)) throw new Error('Run npm run template first.');

const COLOURS: Record<PanelId, string> = {
  left: '#e3262c', // red
  right: '#1f63e6', // blue
  top: '#18a548', // green
  front: '#f2c200', // yellow
  rear: '#8a2be2', // purple
};

const canvas = createCanvas(TEMPLATE_WIDTH, TEMPLATE_HEIGHT);
const ctx = canvas.getContext('2d');
ctx.clearRect(0, 0, TEMPLATE_WIDTH, TEMPLATE_HEIGHT);

for (const p of PANELS) {
  const { w, h } = panelPixelSize(p);
  ctx.fillStyle = COLOURS[p.id];
  ctx.fillRect(p.x, p.y, w, h);
}
// Keep the car's lines visible, like a painter working over the template.
ctx.globalCompositeOperation = 'multiply';
ctx.globalAlpha = 0.35;
ctx.drawImage(await loadImage(TEMPLATE), 0, 0);
ctx.globalAlpha = 1;
ctx.globalCompositeOperation = 'source-over';

type P3 = [number, number, number];
const at = (id: PanelId, pt: P3) => carToTemplate(panelById(id), pt);

function label(text: string, [x, y]: [number, number], sizeM: number, colour = '#ffffff') {
  const px = sizeM * PX_PER_M;
  ctx.font = `900 ${px}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.16;
  ctx.strokeStyle = '#111111';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

/** A fat arrow from a to b (template pixels). */
function arrow(c: SKRSContext2D, a: [number, number], b: [number, number], widthPx: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const head = widthPx * 1.6;
  const shaftEnd: [number, number] = [b[0] - ux * head, b[1] - uy * head];
  const pts: [number, number][] = [
    [a[0] + nx * widthPx * 0.5, a[1] + ny * widthPx * 0.5],
    [shaftEnd[0] + nx * widthPx * 0.5, shaftEnd[1] + ny * widthPx * 0.5],
    [shaftEnd[0] + nx * widthPx * 1.2, shaftEnd[1] + ny * widthPx * 1.2],
    b,
    [shaftEnd[0] - nx * widthPx * 1.2, shaftEnd[1] - ny * widthPx * 1.2],
    [shaftEnd[0] - nx * widthPx * 0.5, shaftEnd[1] - ny * widthPx * 0.5],
    [a[0] - nx * widthPx * 0.5, a[1] - ny * widthPx * 0.5],
  ];
  c.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 10;
  c.strokeStyle = '#111111';
  c.stroke();
  c.fillStyle = '#ffffff';
  c.fill();
}

// Sides: name on the rear door/quarter, arrow along the front wing pointing forward.
for (const id of ['left', 'right'] as const) {
  label(id === 'left' ? 'LEFT' : 'RIGHT', at(id, [0, 0.78, -1.35]), 0.34);
  arrow(ctx, at(id, [0, 0.62, 0.35]), at(id, [0, 0.62, 1.95]), 0.17 * PX_PER_M);
  label('FRONT', at(id, [0, 0.62, 1.05]), 0.11, '#111111');
}

// Top: name on the bonnet, arrow on the roof beside the plate, L/R on the bonnet corners.
label('TOP', at('top', [0, 0, 1.25]), 0.42);
arrow(ctx, at('top', [0.47, 0, -1.45]), at('top', [0.47, 0, -0.1]), 0.14 * PX_PER_M);
arrow(ctx, at('top', [-0.47, 0, -1.45]), at('top', [-0.47, 0, -0.1]), 0.14 * PX_PER_M);
label('L', at('top', [0.62, 0, 1.75]), 0.26);
label('R', at('top', [-0.62, 0, 1.75]), 0.26);

// Front: name on the lower valance, L / R on the wings, arrow up.
label('FRONT', at('front', [0, 0.27, 0]), 0.13);
label('L', at('front', [0.62, 0.5, 0]), 0.13);
label('R', at('front', [-0.62, 0.5, 0]), 0.13);
arrow(ctx, at('front', [0, 0.9, 0]), at('front', [0, 1.5, 0]), 0.1 * PX_PER_M);

// Rear: name across the tailgate, L / R near the corners, arrow up.
label('REAR', at('rear', [0, 0.86, 0]), 0.3);
label('L', at('rear', [0.55, 0.6, 0]), 0.15);
label('R', at('rear', [-0.55, 0.6, 0]), 0.15);
arrow(ctx, at('rear', [0, 1.1, 0]), at('rear', [0, 1.5, 0]), 0.08 * PX_PER_M);

writeFileSync(OUT, canvas.toBuffer('image/png'));
console.log(`wrote ${OUT}`);
