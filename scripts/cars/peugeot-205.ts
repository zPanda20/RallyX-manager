import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Peugeot 205 T16: the Group B hatch with its slatted grille,
 * bumper winglets and intakes behind the doors, the 206 WRC's wing, and today's
 * Peugeot lights: three claws at every corner and a long fang down the bumper.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.68, 0.905],
  screenTop: [0.02, 1.385],
  roofTop: [-0.55, 1.41],
  roofEnd: [-1.36, 1.38],
  hatchFoot: [-1.86, 0.985],
  windows: [
    [[0.47, 0.965], [-0.01, 1.328], [-0.45, 1.348], [-0.46, 0.98]],
    [[-0.53, 0.982], [-0.52, 1.35], [-0.98, 1.335], [-1.28, 1.02]],
  ],
  width: 0.74,
  lean: 0.32,
  pillar: [[-1.09, 1.39], [-1.39, 0.968]],
  hatchGlass: [0.88, 0.16, 0.86],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.08, from: 1.07 },
};

export function peugeot205(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.92, 0.74], [1.32, 0.875], [0.72, 0.905], [0, 0.935], [-0.66, 0.96], [-1.23, 0.99], [-1.8, 0.985]],
      shoulderX: [[1.8, 0.8], [1.32, 0.87], [1.0, 0.872], [0.8, 0.785], [-0.66, 0.785], [-0.9, 0.925], [-1.58, 0.93], [-1.78, 0.845]],
      creaseY: [[1.9, 0.52], [1.0, 0.65], [0.72, 0.69], [-0.66, 0.7], [-1.8, 0.64]],
      creaseX: [[1.8, 0.865], [1.32, 0.94], [1.0, 0.935], [0.78, 0.845], [-0.66, 0.845], [-0.9, 0.965], [-1.58, 0.965], [-1.78, 0.88]],
      innerX: [[1.92, 0.58], [1.32, 0.66], [0.72, 0.72], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.68]],
      innerY: [[1.92, 0.745], [1.32, 0.845], [0.86, 0.895], [0.72, 0.91], [0, 0.94], [-0.66, 0.965], [-1.8, 0.985]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.97, 1.045], [1.44, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.77, 0.17, 2.03], [0.78, 0.28, 2.03], [0.77, 0.5, 2.0], [0.73, 0.735, 1.94]], [[0, 3]], 1);
  // The black light band fills the top of the tail, so the livery's tail logo goes below it.
  const tail = body.end([[0.81, 0.32, -1.97], [0.81, 0.42, -1.975], [0.81, 0.6, -1.965], [0.77, 0.985, -1.92]], [[0, 3]], -1, 0.15);
  const arches = [body.arch(FRONT_Z, 0.4, 0.94), body.arch(REAR_Z, 0.41, 0.96)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.865, 0.17, 1.85], [0.88, 0.28, 1.85], [0.875, 0.51, 1.84], [0.81, 0.755, 1.8], body.inner(1.75)],
    tailCorner: [[0.875, 0.32, -1.83], [0.89, 0.42, -1.84], [0.885, 0.62, -1.84], [0.835, 0.985, -1.82], [0.68, 0.985, -1.78]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.915, 0.83],
  });

  // Today's wide grille, with the 205's painted slats across the top.
  const grille: Pt[] = [[-0.42, 0.25], [0.42, 0.25], [0.52, 0.38], [0.37, 0.7], [-0.37, 0.7], [-0.52, 0.38]];
  front.pocket(grille, 0.06);
  for (const [y, half] of [[0.665, 0.375], [0.615, 0.4], [0.565, 0.42]]) front.shape('Paint', rect(-half, y, half, y + 0.02), -0.006, 0.03);
  front.outline('Trim', grille, 0.016, 0.014, 0.03);
  // Short dashes that thin out towards the bottom.
  for (let r = 0; r < 5; r++)
    for (let k = 0; k < 5; k++) {
      const x = 0.03 + k * 0.088 + (r % 2) * 0.03;
      front.shape('Trim', rect(x, 0.285 + r * 0.05, x + 0.052, 0.293 + r * 0.054), -0.018, 0.03);
    }
  // A narrow wedge: a slanted lens at its sharp end, then three pointed claws of light.
  front.pocket([[0.425, 0.628], [0.6, 0.585], [0.735, 0.6], [0.722, 0.718], [0.388, 0.688]], 0.05);
  front.shape('Headlight', [[0.442, 0.642], [0.52, 0.622], [0.538, 0.69], [0.412, 0.679]], -0.016, 0.025);
  for (const x of [0.555, 0.61, 0.665]) front.shape('Headlight', [[x, 0.6], [x + 0.01, 0.6], [x + 0.049, 0.709], [x + 0.014, 0.706]], 0.006, 0.05);
  // The fang, down to a point.
  front.shape('Trim', [[0.594, 0.23], [0.602, 0.23], [0.738, 0.588], [0.652, 0.576]], 0.006, 0.02);
  front.shape('Headlight', [[0.61, 0.275], [0.615, 0.275], [0.722, 0.588], [0.678, 0.582]], 0.014, 0.02);
  body.onBonnet('Dark', 0.45, 0.6, 1.3, 1.08, 0.007);
  // The T16's winglets at the corners of the bumper.
  b.hexa('Paint', [[0.8, 0.27, 1.93], [0.98, 0.2, 1.9], [0.98, 0.222, 1.9], [0.8, 0.295, 1.93], [0.86, 0.32, 1.76], [0.98, 0.27, 1.76], [0.98, 0.292, 1.76], [0.86, 0.345, 1.76]]);

  // Tail lights: three claws at each end of a black band.
  tail.pocket([[-0.765, 0.79], [0.765, 0.79], [0.75, 0.935], [-0.75, 0.935]], 0.035);
  for (const x of [0.52, 0.6, 0.68]) tail.shape('Taillight', [[x, 0.8], [x + 0.022, 0.8], [x + 0.068, 0.925], [x + 0.02, 0.925]], 0.006, 0.04);
  for (const y of [0.822, 0.858, 0.894]) tail.shape('Trim', rect(-0.49, y, 0.49, y + 0.014), -0.006, 0.025);
  tail.pocket([[-0.6, 0.36], [0.6, 0.36], [0.54, 0.5], [-0.54, 0.5]], 0.05);
  for (const y of [0.4, 0.45]) tail.shape('Trim', rect(-0.56, y, 0.56, y + 0.014), -0.01, 0.03);
  body.pipe(body.whole, -0.36, 0.43, 0.075, -2.1);

  // The intakes behind the doors, with painted slats.
  body.onSide('Dark', -0.7, -0.9, 0.05, 0.92, 0.01);
  for (const t of [0.24, 0.5, 0.76]) body.onSide('Paint', -0.69, -0.91, t, t + 0.07, 0.026);

  body.splitter([[0, 2.11], [0.74, 2.09], [0.9, 1.95], [0.95, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.01], [0.77, 0.14, 2.01], [0.77, 0.18, 2.01], [0, 0.18, 2.01]], { dir: [0, 0, 1] });
  body.skirts(1.98);
  body.cabin(CABIN);
  body.roofScoop(0.0, 1.43, 0.15);
  body.flares(arches, 'Paint', 0.026);
  body.doorLines(0.66, -0.56);
  body.mirrors(-0.01, 0.0);
  // The 206 WRC's wing: two broad arms stand on the tailgate's pillars, clear of the roof,
  // sweep up and back, and roll over at the top into a blade that kicks up behind.
  body.band([
    { edge: [[0.655, 1.215, -1.54], [0.655, 1.14, -1.64], [0.655, 1.06, -1.745]], inner: [-0.06, 0, 0] },
    { edge: [[0.675, 1.315, -1.665], [0.675, 1.235, -1.775], [0.675, 1.17, -1.885]], inner: [-0.055, 0, 0] },
    { edge: [[0.675, 1.41, -1.785], [0.675, 1.35, -1.905], [0.675, 1.335, -2.03]], inner: [-0.05, -0.012, 0] },
    { edge: [[0.635, 1.465, -1.845], [0.635, 1.43, -1.965], [0.635, 1.455, -2.105]], inner: [-0.035, -0.04, 0] },
    { edge: [[0.54, 1.49, -1.87], [0.54, 1.46, -1.99], [0.54, 1.51, -2.14]], inner: [0, -0.05, 0] },
    { edge: [[0, 1.495, -1.88], [0, 1.465, -2.0], [0, 1.515, -2.15]], inner: [0, -0.05, 0] },
  ]);
  // The small lip the roof ends in.
  body.wing([[-1.33, 1.392, 0.015, 0.6], [-1.45, 1.372, 0.02, 0.58]], 'Paint');
  body.diffuser([0.16, 0.42], -2.05, 0.44, 0.32);
  body.valance(0.44, 'Paint', -1.94);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.585, 0.17, 0.186], tail: [0.863, 0.125, 0.137] },
    nosePlan: [[0.16, 0], [0.4, 0.03], [0.6, 0.085], [0.8, 0.16]],
    noseSide: [[0.69, 0], [0.6, 0.035], [0.42, 0.02], [0.27, -0.03], [0.17, -0.03]],
    tailPlan: [[0.25, 0], [0.5, 0.03], [0.8, 0.11]],
    tailSide: [[0.985, -0.045], [0.95, 0.03], [0.78, 0.04], [0.61, 0.03], [0.54, -0.05], [0.35, -0.03]],
    dome: [0.24, 0.34, 0.034],
  };
  return body.build('Peugeot205', { kind: 'spokes', count: 14, width: 0.009, mat: 'Rim' }, body.plates(CABIN), shape);
}
