import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Volkswagen Golf: the Mk2 Rallye with its box arches, thick
 * rear pillar and slatted grille with round lamps, under today's light bar. At
 * the back, today's tail lights and a small wing on the roof.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.7, 0.905],
  screenTop: [0.1, 1.38],
  roofTop: [-0.45, 1.415],
  roofEnd: [-1.36, 1.385],
  hatchFoot: [-1.84, 0.985],
  windows: [
    [[0.49, 0.96], [0.06, 1.33], [-0.42, 1.358], [-0.43, 0.975]],
    [[-0.5, 0.977], [-0.49, 1.358], [-0.98, 1.342], [-1.2, 1.05], [-1.15, 0.99]],
  ],
  width: 0.745,
  lean: 0.32,
  pillar: [[-1.06, 1.395], [-1.3, 0.97]],
  hatchGlass: [0.86, 0.17, 0.86],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.14, from: 1.07 },
};

const circle = (cx: number, cy: number, r: number, n = 12): Pt[] =>
  Array.from({ length: n }, (_, k) => [cx + r * Math.cos((2 * Math.PI * k) / n), cy + r * Math.sin((2 * Math.PI * k) / n)]);

export function vwGolf(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.77], [1.32, 0.875], [0.72, 0.905], [0, 0.935], [-0.66, 0.955], [-1.23, 0.985], [-1.8, 0.985]],
      shoulderX: [[1.8, 0.81], [1.32, 0.885], [0.98, 0.88], [0.82, 0.785], [-0.66, 0.785], [-0.84, 0.91], [-1.6, 0.915], [-1.78, 0.845]],
      creaseY: [[1.9, 0.6], [1.0, 0.71], [0.72, 0.71], [-0.66, 0.73], [-1.8, 0.7]],
      creaseX: [[1.8, 0.875], [1.32, 0.955], [1.0, 0.95], [0.8, 0.845], [-0.66, 0.845], [-0.84, 0.965], [-1.6, 0.965], [-1.78, 0.89]],
      innerX: [[1.95, 0.6], [1.32, 0.67], [0.72, 0.725], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.95, 0.78], [1.32, 0.855], [0.86, 0.895], [0.72, 0.91], [0, 0.94], [-0.66, 0.96], [-1.8, 0.985]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.975, 1.045], [1.44, 1.57]],
  );
  const { b } = body;
  // An upright nose over a bumper that stands out.
  const front = body.end([[0.79, 0.17, 2.01], [0.8, 0.28, 2.02], [0.8, 0.455, 2.02], [0.775, 0.775, 1.985]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.98], [0.82, 0.42, -1.985], [0.825, 0.62, -1.98], [0.79, 0.985, -1.94]], [[0, 2], [2, 3]], -1, 0.13);
  const arches = [body.arch(FRONT_Z, 0.41, 0.965), body.arch(REAR_Z, 0.415, 0.98)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.88, 0.17, 1.85], [0.895, 0.28, 1.85], [0.895, 0.48, 1.85], [0.83, 0.785, 1.82], body.inner(1.77)],
    tailCorner: [[0.88, 0.32, -1.85], [0.895, 0.42, -1.85], [0.895, 0.64, -1.85], [0.845, 0.985, -1.835], [0.69, 0.985, -1.795]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.915, 0.85],
  });

  // Today's light bar: a thin line from the badge out to a lamp at each corner.
  front.pocket([[-0.765, 0.652], [-0.46, 0.682], [0.46, 0.682], [0.765, 0.652], [0.755, 0.755], [0.46, 0.742], [-0.46, 0.742], [-0.755, 0.755]], 0.05);
  front.shape('Headlight', [[0.09, 0.712], [0.45, 0.712], [0.45, 0.726], [0.09, 0.726]], 0.006, 0.05);
  front.shape('Headlight', [[0.45, 0.712], [0.735, 0.735], [0.748, 0.668], [0.762, 0.668], [0.75, 0.75], [0.45, 0.726]], 0.006, 0.05);
  for (const x of [0.51, 0.625]) front.shape('Headlight', [[x, 0.675 - (x - 0.51) * 0.08], [x + 0.095, 0.666 - (x - 0.51) * 0.08], [x + 0.095, 0.71], [x, 0.703]], -0.016, 0.03);
  // The Mk2's slatted grille with its red line, and a round lamp at each end.
  const grille = rect(-0.735, 0.478, 0.735, 0.634);
  front.pocket(grille, 0.06);
  front.outline('Accent', grille, 0.011, 0.01, 0.03);
  for (const y of [0.507, 0.533, 0.559, 0.585]) front.shape('Trim', rect(-0.39, y, 0.39, y + 0.012), -0.026, 0.03);
  front.shape('Headlight', circle(0.645, 0.556, 0.064), 0.004, 0.06);
  front.outline('Trim', circle(0.645, 0.556, 0.07), 0.012, 0.012, 0.06);
  front.shape('Headlight', circle(0.47, 0.556, 0.05, 10), 0.004, 0.06);
  // The badge covers where the two meet.
  front.shape('Trim', circle(0, 0.674, 0.07), 0.016, 0.03);
  // The bumper: a black strip with a red line on top that runs round the corners, over a wide mouth.
  const strip = (mat: string, y0: number, y1: number, out: number) => {
    front.shape(mat, rect(-0.8, y0, 0.8, y1), out, 0.03);
    b.hexa(mat, [[0.8, y0, 2.02 + out], [0.8, y1, 2.02 + out], [0.78, y1, 1.99], [0.78, y0, 1.99], [0.897 + out, y0, 1.855], [0.897 + out, y1, 1.855], [0.86, y1, 1.84], [0.86, y0, 1.84]]);
  };
  strip('Trim', 0.385, 0.433, 0.02);
  strip('Accent', 0.433, 0.444, 0.022);
  front.pocket([[-0.5, 0.215], [0.5, 0.215], [0.46, 0.352], [-0.46, 0.352]], 0.06);
  for (const y of [0.25, 0.285, 0.32]) front.shape('Trim', rect(-0.465, y, 0.465, y + 0.012), -0.014, 0.03);
  front.pocket([[0.585, 0.225], [0.76, 0.225], [0.76, 0.35], [0.55, 0.35]], 0.05);
  front.shape('Trim', [[0.63, 0.23], [0.655, 0.23], [0.63, 0.345], [0.605, 0.345]], 0, 0.04);
  body.splitter([[0, 2.12], [0.74, 2.1], [0.92, 1.97], [0.97, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 1.99], [0.79, 0.14, 1.99], [0.79, 0.18, 1.99], [0, 0.18, 1.99]], { dir: [0, 0, 1] });
  body.onBonnet('Dark', 0.3, 0.5, 1.36, 1.2, 0.008);

  // Today's tail lights: a dark band that grows towards the corners, each end with a bright hook round three bars.
  tail.pocket([[-0.78, 0.792], [-0.5, 0.815], [-0.36, 0.865], [0.36, 0.865], [0.5, 0.815], [0.78, 0.792], [0.768, 0.945], [-0.768, 0.945]], 0.035);
  tail.shape('Taillight', [[0.1, 0.918], [0.745, 0.918], [0.752, 0.808], [0.77, 0.806], [0.76, 0.936], [0.1, 0.93]], 0.008, 0.04);
  for (const x of [0.5, 0.58, 0.66]) tail.shape('Taillight', [[x, 0.83], [x + 0.055, 0.826], [x + 0.03, 0.897], [x - 0.02, 0.897]], -0.004, 0.028);
  // A black lower bumper with two pipes a side, and a thin red reflector over them.
  tail.pocket([[-0.74, 0.335], [0.74, 0.335], [0.77, 0.43], [0.72, 0.5], [0.36, 0.5], [0.3, 0.45], [-0.3, 0.45], [-0.36, 0.5], [-0.72, 0.5], [-0.77, 0.43]], 0.045, 'Trim', 'Trim');
  body.pipe(b, 0.46, 0.415, 0.056, -2.08);
  body.pipe(b, 0.6, 0.415, 0.056, -2.06);
  tail.shape('Taillight', [[0.5, 0.548], [0.75, 0.556], [0.75, 0.574], [0.52, 0.566]], 0.006, 0.02);

  body.skirts(1.97);
  body.cabin(CABIN);
  body.roofScoop(0.0, 1.435, 0.16);
  body.flares(arches, 'Paint', 0.036);
  body.doorLines(0.68, -0.48);
  body.mirrors(0, -0.005);
  // The small roof wing: a blade that carries the roof on, a second one under it, and cheeks down the tail window.
  body.wing([[-1.3, 1.402, 0.02, 0.56], [-1.47, 1.397, 0.03, 0.59], [-1.64, 1.41, 0.016, 0.59]]);
  body.wing([[-1.52, 1.318, 0.018, 0.585], [-1.61, 1.326, 0.014, 0.585]]);
  body.fin([[-1.36, 1.38], [-1.64, 1.412], [-1.66, 1.36], [-1.64, 1.27], [-1.58, 1.2]], 0.588, 0.018);
  body.diffuser([0.12, 0.3, 0.48], -2.07, 0.62, 0.32);
  body.valance(0.62, 'Trim', -1.94);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.674, 0.15, 0.15], tail: [0.885, 0.135, 0.135] },
    nosePlan: [[0.25, 0], [0.55, 0.025], [0.9, 0.11]],
    noseSide: [[0.77, 0.01], [0.65, 0], [0.47, 0.01], [0.452, -0.045], [0.37, -0.045], [0.18, -0.02]],
    tailPlan: [[0.25, 0], [0.55, 0.025], [0.9, 0.12]],
    tailSide: [[0.985, -0.01], [0.95, 0.015], [0.79, 0.02], [0.66, 0.03], [0.62, -0.05], [0.5, -0.06], [0.34, -0.03]],
    dome: [0.26, 0.4, 0.022],
  };
  return body.build('VWGolf', { kind: 'spokes', count: 5, width: 0.034, size: 0.282, flare: 0.75, mat: 'Rim' }, body.plates(CABIN), shape);
}
