import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Citroën Visa: the upright 80s rally hatch on the BX's wide
 * arches and with its low wing, the C3's light strip through the chevrons and
 * its tail, today's big lower grille, and the Visa's white wheels.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.72, 0.9],
  screenTop: [0.08, 1.385],
  roofTop: [-0.5, 1.415],
  roofEnd: [-1.24, 1.385],
  hatchFoot: [-1.89, 0.985],
  windows: [
    [[0.5, 0.955], [0.045, 1.33], [-0.35, 1.355], [-0.36, 0.965]],
    [[-0.43, 0.967], [-0.42, 1.357], [-1.02, 1.338], [-1.2, 1.18], [-1.2, 1.03], [-1.13, 0.985]],
  ],
  width: 0.75,
  lean: 0.3,
  pillar: [[-1.12, 1.39], [-1.32, 0.965]],
  hatchGlass: [0.9, 0.2, 0.9],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.06, from: 1.07 },
};

export function citroenVisa(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.92, 0.76], [1.32, 0.87], [0.72, 0.9], [0, 0.925], [-0.66, 0.945], [-1.23, 0.975], [-1.8, 0.985]],
      shoulderX: [[1.8, 0.82], [1.32, 0.885], [1.0, 0.885], [0.8, 0.785], [-0.66, 0.785], [-0.88, 0.93], [-1.58, 0.935], [-1.78, 0.86]],
      creaseY: [[1.9, 0.54], [1.0, 0.66], [0.72, 0.68], [-0.66, 0.7], [-1.8, 0.66]],
      creaseX: [[1.8, 0.88], [1.32, 0.95], [1.0, 0.945], [0.78, 0.845], [-0.66, 0.845], [-0.88, 0.97], [-1.58, 0.97], [-1.78, 0.895]],
      innerX: [[1.92, 0.6], [1.32, 0.67], [0.72, 0.73], [-0.66, 0.735], [-1.23, 0.73], [-1.8, 0.7]],
      innerY: [[1.92, 0.765], [1.32, 0.84], [0.86, 0.89], [0.72, 0.905], [0, 0.93], [-0.66, 0.95], [-1.8, 0.985]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.97, 1.045], [1.44, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.78, 0.17, 2.02], [0.79, 0.28, 2.02], [0.785, 0.63, 1.99], [0.765, 0.755, 1.96]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.82, 0.32, -1.97], [0.83, 0.42, -1.975], [0.835, 0.67, -1.97], [0.8, 0.985, -1.93]], [[0, 2], [2, 3]], -1, 0.06);
  const arches = [body.arch(FRONT_Z, 0.4, 0.955), body.arch(REAR_Z, 0.41, 0.97)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.875, 0.17, 1.85], [0.89, 0.28, 1.85], [0.885, 0.64, 1.835], [0.83, 0.77, 1.81], body.inner(1.75)],
    tailCorner: [[0.88, 0.32, -1.84], [0.9, 0.42, -1.84], [0.9, 0.68, -1.845], [0.85, 0.985, -1.83], [0.7, 0.985, -1.79]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.91, 0.87],
  });

  // The C3's light strip: two bright lines run from lamp to lamp and fold into the chevrons in the middle.
  front.pocket([[-0.755, 0.645], [0.755, 0.645], [0.748, 0.728], [-0.748, 0.728]], 0.04);
  for (const y of [0.653, 0.693]) {
    const fold: Pt[] = [[-0.425, y], [-0.088, y], [0, y + 0.041], [0.088, y], [0.425, y], [0.425, y + 0.013], [0.096, y + 0.013], [0, y + 0.06], [-0.096, y + 0.013], [-0.425, y + 0.013]];
    front.shape('Rim', fold, y > 0.67 ? 0.012 : 0.024, 0.035);
  }
  front.outline('Headlight', [[0.435, 0.655], [0.745, 0.655], [0.738, 0.722], [0.455, 0.712]], 0.009, 0.01, 0.045);
  for (const x of [0.47, 0.535, 0.6, 0.665]) front.shape('Headlight', [[x, 0.672], [x + 0.042, 0.672], [x + 0.052, 0.704], [x + 0.01, 0.7]], 0.0, 0.03);
  // Under it a thin slot, then lamps in a dark corner that runs down into an intake.
  front.pocket([[-0.36, 0.575], [0.36, 0.575], [0.385, 0.612], [-0.385, 0.612]], 0.04);
  front.pocket([[0.665, 0.27], [0.765, 0.27], [0.765, 0.615], [0.47, 0.615], [0.625, 0.44]], 0.055);
  front.shape('Headlight', [[0.545, 0.565], [0.63, 0.47], [0.642, 0.478], [0.562, 0.568]], -0.004, 0.045);
  front.shape('Headlight', rect(0.675, 0.535, 0.75, 0.595), -0.014, 0.035);
  front.shape('Headlight', [[0.6, 0.545], [0.66, 0.535], [0.66, 0.595], [0.585, 0.595]], -0.014, 0.035);
  front.shape('Headlight', rect(0.68, 0.468, 0.75, 0.522), -0.02, 0.03);
  for (const y of [0.31, 0.36, 0.41]) front.shape('Trim', rect(0.672, y, 0.758, y + 0.018), -0.012, 0.03);
  // The big grille: a net of small angled bars, with the plate across its top edge.
  const grille: Pt[] = [[-0.59, 0.25], [0.59, 0.25], [0.6, 0.31], [0.44, 0.5], [-0.44, 0.5], [-0.6, 0.31]];
  front.pocket(grille, 0.065);
  front.outline('Trim', grille, 0.014, 0.012, 0.03);
  for (let r = 0; r < 4; r++) {
    const y = 0.275 + r * 0.05;
    const n = 7 - r;
    for (let k = 0; k < n; k++) {
      const x = 0.012 + k * 0.078;
      const rise = k % 2 ? 0.022 : -0.022;
      front.shape('Trim', [[x, y + 0.011 - rise / 2], [x + 0.07, y + 0.011 + rise / 2], [x + 0.07, y + 0.023 + rise / 2], [x, y + 0.023 - rise / 2]], -0.02, 0.03);
    }
  }
  front.shape('Trim', rect(-0.21, 0.455, 0.21, 0.545), 0.018, 0.05);
  body.splitter([[0, 2.12], [0.72, 2.1], [0.92, 1.97], [0.97, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.0], [0.78, 0.14, 2.0], [0.78, 0.18, 2.0], [0, 0.18, 2.0]], { dir: [0, 0, 1] });
  body.fin([[2.05, 0.13], [1.97, 0.27], [1.76, 0.33], [1.74, 0.13]], 0.93, 0.018);
  // The C3 WRC's outlets at the back of the bonnet.
  body.onBonnet('Dark', 0.36, 0.58, 1.22, 0.98, 0.008);
  body.onBonnet('Trim', 0.35, 0.59, 1.245, 1.215, 0.026);

  // The C3's tail lights: a bright frame round a bar, over a dark strip with the white lamp.
  tail.pocket([[0.475, 0.72], [0.79, 0.72], [0.806, 0.75], [0.795, 0.9], [0.765, 0.925], [0.5, 0.925], [0.465, 0.89], [0.455, 0.75]], 0.035);
  tail.outline('Taillight', [[0.475, 0.8], [0.505, 0.782], [0.765, 0.782], [0.79, 0.8], [0.78, 0.888], [0.755, 0.91], [0.51, 0.91], [0.482, 0.888]], 0.021, 0.014, 0.05);
  tail.shape('Taillight', rect(0.535, 0.834, 0.73, 0.858), 0.004, 0.04);
  for (const x of [0.49, 0.55, 0.61]) tail.shape('Taillight', rect(x, 0.733, x + 0.048, 0.764), -0.004, 0.03);
  tail.shape('Headlight', rect(0.675, 0.733, 0.76, 0.764), -0.004, 0.03);
  // Its bumper: a plate in a bright frame, and two square exhausts in the corners of the black part.
  tail.pocket(rect(-0.2, 0.545, 0.2, 0.635), 0.03, 'Steel', 'Trim');
  tail.pocket([[-0.72, 0.345], [0.72, 0.345], [0.705, 0.505], [0.45, 0.505], [0.38, 0.475], [-0.38, 0.475], [-0.45, 0.505], [-0.705, 0.505]], 0.04, 'Trim', 'Trim');
  const pipe: Pt[] = [[0.485, 0.375], [0.66, 0.375], [0.675, 0.475], [0.5, 0.475]];
  tail.outline('Steel', pipe, 0.018, 0.035, 0.08);
  tail.shape('Dark', pipe, -0.012, 0.02);
  for (const x of [0.1, 0.29]) tail.shape('Trim', rect(x, 0.35, x + 0.016, 0.468), 0.03, 0.07);

  body.skirts(1.98);
  body.cabin(CABIN);
  body.flares(arches, 'Paint', 0.028);
  body.doorLines(0.67, -0.39);
  body.mirrors(0.02, 0.0);
  // The C3's wing, set low like the BX's: a painted blade that rolls down into its end plates,
  // a black blade under it, and two stays on the tailgate.
  body.band([
    { edge: [[0.8, 1.02, -1.86], [0.8, 1.0, -1.98], [0.8, 1.03, -2.1]], inner: [-0.03, 0, 0] },
    { edge: [[0.845, 1.13, -1.82], [0.845, 1.12, -1.96], [0.845, 1.15, -2.14]], inner: [-0.035, 0, 0] },
    { edge: [[0.82, 1.2, -1.8], [0.82, 1.19, -1.95], [0.82, 1.235, -2.16]], inner: [-0.03, -0.028, 0] },
    { edge: [[0.72, 1.232, -1.79], [0.72, 1.222, -1.95], [0.72, 1.272, -2.17]], inner: [0, -0.042, 0] },
    { edge: [[0, 1.245, -1.78], [0, 1.235, -1.95], [0, 1.285, -2.17]], inner: [0, -0.042, 0] },
  ]);
  body.wing([[-1.86, 1.052, 0.018, 0.79], [-1.97, 1.052, 0.03, 0.79], [-2.09, 1.085, 0.016, 0.79]]);
  body.fin([[-1.72, 1.06], [-1.8, 1.215], [-2.02, 1.225], [-2.0, 1.1], [-1.89, 0.975], [-1.8, 0.965]], 0.3, 0.03);
  body.diffuser([0.1, 0.29, 0.48], -2.06, 0.66, 0.32);
  body.valance(0.66, 'Trim', -1.93);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { tail: [0.885, 0.115, 0.14] },
    nosePlan: [[0.2, 0], [0.45, 0.03], [0.62, 0.075], [0.8, 0.15]],
    noseSide: [[0.74, 0.01], [0.64, 0.005], [0.6, 0.035], [0.5, 0.025], [0.3, -0.03], [0.17, -0.035]],
    tailPlan: [[0.3, 0], [0.55, 0.03], [0.82, 0.11]],
    tailSide: [[0.985, -0.03], [0.95, 0.02], [0.7, 0.04], [0.65, 0.02], [0.61, -0.045], [0.48, -0.055], [0.34, -0.02]],
    dome: [0.26, 0.35, 0.03],
  };
  return body.build('CitroenVisa', { kind: 'spokes', count: 5, width: 0.03, flare: 2.3, mat: 'Rim' }, body.plates(CABIN), shape);
}
