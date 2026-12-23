import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Hyundai Pony: Giugiaro's sharp 70s fastback with the
 * Ioniq 5 N's pixel lights, closed nose, bright lower lip and flat wing.
 * It is electric, so it has no exhaust and no bonnet vents.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.66, 0.87],
  screenTop: [0.0, 1.325],
  roofTop: [-0.5, 1.35],
  roofEnd: [-1.06, 1.318],
  hatchFoot: [-1.89, 0.975],
  windows: [
    [[0.43, 0.935], [-0.03, 1.265], [-0.36, 1.285], [-0.37, 0.945]],
    [[-0.44, 0.948], [-0.43, 1.288], [-0.86, 1.268], [-1.13, 0.975]],
  ],
  width: 0.735,
  lean: 0.36,
  pillar: [[-0.98, 1.3226], [-1.25, 0.945]],
  hatchGlass: [0.82, 0.22, 0.9],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.16, from: 1.05 },
};

export function hyundaiPony(): CarNode {
  const body = new CarBody(
    {
      // One straight rising line from nose to tail.
      shoulderY: [[1.95, 0.74], [1.32, 0.845], [0.72, 0.878], [0, 0.908], [-0.66, 0.935], [-1.23, 0.965], [-1.8, 0.975]],
      shoulderX: [[1.8, 0.81], [1.32, 0.875], [0.96, 0.875], [0.78, 0.785], [-0.66, 0.785], [-0.9, 0.915], [-1.58, 0.92], [-1.78, 0.85]],
      creaseY: [[1.9, 0.52], [1.0, 0.63], [0.72, 0.67], [-0.66, 0.69], [-1.8, 0.65]],
      creaseX: [[1.8, 0.875], [1.32, 0.94], [0.96, 0.935], [0.78, 0.845], [-0.66, 0.845], [-0.9, 0.96], [-1.58, 0.96], [-1.78, 0.885]],
      innerX: [[1.95, 0.6], [1.32, 0.67], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.95, 0.745], [1.32, 0.815], [0.86, 0.865], [0.72, 0.882], [0, 0.912], [-0.66, 0.94], [-1.8, 0.975]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.94, 1.045], [1.38, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.78, 0.17, 2.0], [0.79, 0.28, 2.0], [0.78, 0.5, 1.99], [0.75, 0.74, 1.98]], [[0, 3]], 1);
  // The pixel band fills the top of the tail, so the livery's tail logo goes below it.
  const tail = body.end([[0.82, 0.32, -1.97], [0.82, 0.42, -1.975], [0.82, 0.6, -1.97], [0.79, 0.975, -1.95]], [[0, 3]], -1, 0.17);
  const arches = [body.arch(FRONT_Z, 0.4, 0.95), body.arch(REAR_Z, 0.41, 0.965)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.875, 0.17, 1.85], [0.885, 0.28, 1.85], [0.88, 0.51, 1.845], [0.825, 0.755, 1.81], body.inner(1.75)],
    tailCorner: [[0.88, 0.32, -1.84], [0.89, 0.42, -1.84], [0.885, 0.62, -1.845], [0.84, 0.975, -1.835], [0.69, 0.975, -1.79]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.888, 0.81],
  });

  /** Lights made of square pixels. */
  const pixels = (panel: typeof front, mat: string, x0: number, y0: number, cols: number, rows: number, pitch: number, size: number, out = 0.004) => {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) panel.shape(mat, rect(x0 + c * pitch, y0 + r * pitch, x0 + c * pitch + size, y0 + r * pitch + size), out, 0.03);
  };

  // A black band across the nose: two square lamps a side, as on the Pony, each of four pixels.
  front.pocket([[-0.745, 0.57], [0.745, 0.57], [0.725, 0.71], [-0.725, 0.71]], 0.045);
  for (const x of [0.455, 0.6]) {
    front.outline('Headlight', rect(x, 0.58, x + 0.122, 0.702), 0.01, 0.006, 0.04);
    pixels(front, 'Headlight', x + 0.02, 0.6, 2, 2, 0.044, 0.038, -0.004);
  }
  // A row of small ones between them.
  pixels(front, 'Headlight', 0.15, 0.631, 7, 1, 0.041, 0.02, -0.012);
  // The mouth is shut: flaps low down, over a bright lip that turns up at the ends.
  const mouth: Pt[] = [[-0.56, 0.255], [0.56, 0.255], [0.47, 0.45], [-0.47, 0.45]];
  front.pocket(mouth, 0.06);
  for (const y of [0.285, 0.34, 0.395]) front.shape('Trim', rect(-0.47, y, 0.47, y + 0.034), -0.018, 0.03);
  front.pocket([[0.62, 0.255], [0.765, 0.27], [0.755, 0.5], [0.7, 0.5]], 0.05);
  front.shape('Accent', rect(-0.6, 0.198, 0.6, 0.23), 0.014, 0.03);
  front.shape('Accent', [[0.61, 0.198], [0.765, 0.222], [0.765, 0.254], [0.61, 0.23]], 0.014, 0.03);

  // The tail: two rows of pixels from side to side, leaving the badge its place.
  tail.pocket([[-0.775, 0.755], [0.775, 0.755], [0.765, 0.905], [-0.765, 0.905]], 0.035);
  pixels(tail, 'Taillight', 0.145, 0.774, 10, 2, 0.061, 0.044);
  tail.pocket([[-0.6, 0.35], [0.6, 0.35], [0.52, 0.48], [-0.52, 0.48]], 0.05);
  for (const y of [0.385, 0.43]) tail.shape('Trim', rect(-0.54, y, 0.54, y + 0.018), -0.01, 0.03);
  tail.shape('Accent', rect(-0.78, 0.33, 0.78, 0.346), 0.008, 0.02);

  body.splitter([[0, 2.12], [0.78, 2.1], [0.92, 1.96], [0.96, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.0], [0.78, 0.14, 2.0], [0.78, 0.18, 2.0], [0, 0.18, 2.0]], { dir: [0, 0, 1] });
  body.fin([[2.07, 0.13], [1.99, 0.32], [1.76, 0.37], [1.74, 0.13]], 0.93, 0.018, 'Accent');
  body.skirts(1.97);
  body.cabin(CABIN);
  // Slats over the tail window, as on 70s fastbacks.
  for (let k = 0; k < 5; k++) {
    const t = 0.27 + k * 0.125;
    const z = -1.94 + t * 0.87;
    const y = 0.975 + t * 0.36;
    b.hexa('Trim', [[0, y, z], [0.52, y, z], [0.5, y + 0.04, z - 0.02], [0, y + 0.04, z - 0.02], [0, y + 0.025, z + 0.075], [0.5, y + 0.025, z + 0.075], [0.5, y + 0.04, z + 0.065], [0, y + 0.04, z + 0.065]]);
  }
  body.flares(arches, 'Trim', 0.024);
  body.doorLines(0.66, -0.42);
  body.mirrors(-0.03, -0.03);
  // The Ioniq 5 N's wing: flat and wide, hung from two swan necks off the tailgate.
  body.wing([[-1.76, 1.3, 0.018, 0.84], [-1.88, 1.31, 0.035, 0.84], [-2.1, 1.35, 0.02, 0.84]]);
  body.fin([[-1.72, 1.34], [-2.13, 1.4], [-2.13, 1.22], [-1.8, 1.22]], 0.84, 0.018, 'Accent');
  body.fin([[-1.5, 1.09], [-1.72, 1.36], [-1.9, 1.38], [-1.92, 1.32], [-1.78, 1.31], [-1.68, 1.02]], 0.36);
  body.diffuser([0.0, 0.18, 0.36, 0.54], -2.1, 0.56, 0.31);
  body.valance(0.56);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.64, 0.2, 0.1125], tail: [0.83, 0.2, 0.1125] },
    nosePlan: [[0.3, 0], [0.55, 0.035], [0.8, 0.12]],
    noseSide: [[0.74, 0], [0.56, 0.0], [0.51, 0.045], [0.34, 0.03], [0.26, -0.03], [0.17, -0.03]],
    tailPlan: [[0.35, 0], [0.6, 0.03], [0.82, 0.1]],
    tailSide: [[0.975, -0.05], [0.945, -0.035], [0.915, 0.04], [0.73, 0.04], [0.6, 0], [0.52, -0.045], [0.35, -0.03]],
    dome: [0.3, 0.37, 0.026],
  };
  return body.build('HyundaiPony', { kind: 'spokes', count: 5, width: 0.03, mat: 'Rim' }, body.plates(CABIN, -0.72), shape);
}
