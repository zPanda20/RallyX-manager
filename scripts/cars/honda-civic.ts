import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Honda Civic: the low late-80s hatch with its big windows,
 * long roof and glass tail, wearing today's Type R face, tail lights and three
 * pipes in the middle, and the old car's small roof spoiler.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.76, 0.875],
  screenTop: [0.1, 1.335],
  roofTop: [-0.45, 1.375],
  roofEnd: [-1.48, 1.335],
  hatchFoot: [-1.89, 0.965],
  windows: [
    [[0.54, 0.925], [0.06, 1.29], [-0.4, 1.322], [-0.42, 0.945]],
    [[-0.475, 0.947], [-0.455, 1.322], [-1.23, 1.295], [-1.5, 1.04], [-1.46, 0.985]],
  ],
  width: 0.745,
  lean: 0.34,
  pillar: [[-1.31, 1.3416], [-1.58, 0.962]],
  hatchGlass: [0.92, 0.1, 0.9],
  hatchFrame: 'Trim',
};

export function hondaCivic(): CarNode {
  const body = new CarBody(
    {
      // A low nose, and a waistline that hardly climbs.
      shoulderY: [[1.92, 0.68], [1.32, 0.865], [0.72, 0.88], [0, 0.91], [-0.66, 0.935], [-1.23, 0.965], [-1.8, 0.965]],
      shoulderX: [[1.8, 0.79], [1.32, 0.865], [0.98, 0.86], [0.8, 0.785], [-0.66, 0.785], [-0.9, 0.905], [-1.58, 0.91], [-1.78, 0.84]],
      creaseY: [[1.9, 0.49], [1.0, 0.65], [0.72, 0.685], [-0.66, 0.7], [-1.8, 0.66]],
      creaseX: [[1.8, 0.86], [1.32, 0.94], [1.0, 0.935], [0.78, 0.845], [-0.66, 0.845], [-0.9, 0.955], [-1.58, 0.955], [-1.78, 0.88]],
      innerX: [[1.92, 0.56], [1.32, 0.65], [0.72, 0.725], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.92, 0.69], [1.32, 0.81], [0.86, 0.865], [0.72, 0.88], [0, 0.915], [-0.66, 0.94], [-1.8, 0.965]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.955, 1.045], [1.405, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.77, 0.17, 2.05], [0.78, 0.28, 2.05], [0.775, 0.48, 2.035], [0.735, 0.69, 1.945]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.97], [0.82, 0.42, -1.98], [0.82, 0.6, -1.98], [0.79, 0.965, -1.955]], [[0, 2], [2, 3]], -1, 0.12);
  const arches = [body.arch(FRONT_Z, 0.405, 0.95), body.arch(REAR_Z, 0.41, 0.965)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.865, 0.17, 1.85], [0.88, 0.28, 1.85], [0.875, 0.5, 1.84], [0.8, 0.715, 1.79], body.inner(1.74)],
    tailCorner: [[0.875, 0.32, -1.84], [0.89, 0.42, -1.845], [0.89, 0.62, -1.85], [0.84, 0.965, -1.84], [0.69, 0.965, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.885, 0.91],
  });

  // Lamps and grille in one slim band, as on the Type R: a line of light over each lamp that hooks down
  // at the outer end, two lenses under it, and a mesh between.
  front.pocket([[-0.752, 0.545], [-0.34, 0.535], [-0.28, 0.502], [0.28, 0.502], [0.34, 0.535], [0.752, 0.545], [0.735, 0.648], [0.34, 0.622], [-0.34, 0.622], [-0.735, 0.648]], 0.055);
  front.shape('Headlight', [[0.37, 0.604], [0.708, 0.624], [0.722, 0.553], [0.746, 0.554], [0.73, 0.643], [0.37, 0.62]], 0.008, 0.055);
  for (const x of [0.43, 0.575]) front.shape('Headlight', [[x, 0.555], [x + 0.105, 0.555], [x + 0.105, 0.598], [x + 0.02, 0.594]], -0.016, 0.03);
  for (const y of [0.522, 0.549, 0.576, 0.603]) front.shape('Trim', rect(-0.31, y, 0.31, y + 0.009), -0.012, 0.03);
  for (const x of [0.11, 0.17, 0.23, 0.29]) front.shape('Trim', rect(x, 0.51, x + 0.009, 0.618), -0.014, 0.03);
  // Something flat for the badge to sit on.
  front.shape('Dark', rect(-0.078, 0.507, 0.078, 0.618), 0, 0.05);
  // The wide mouth, and a blade-edged duct at each corner.
  const mouth: Pt[] = [[-0.55, 0.21], [0.55, 0.21], [0.47, 0.4], [-0.47, 0.4]];
  front.pocket(mouth, 0.065);
  front.outline('Trim', mouth, 0.014, 0.012, 0.03);
  for (const y of [0.245, 0.28, 0.315, 0.35]) front.shape('Trim', rect(-0.47, y, 0.47, y + 0.011), -0.014, 0.03);
  front.pocket([[0.62, 0.215], [0.765, 0.225], [0.765, 0.46], [0.7, 0.45]], 0.05);
  front.shape('Accent', [[0.612, 0.21], [0.622, 0.21], [0.702, 0.455], [0.692, 0.455]], 0.012, 0.03);
  body.splitter([[0, 2.13], [0.7, 2.09], [0.87, 1.96], [0.92, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.77, 0.14, 2.03], [0.77, 0.18, 2.03], [0, 0.18, 2.03]], { dir: [0, 0, 1] });
  // The Type R's vent across the bonnet.
  body.onBonnet('Dark', 0, 0.24, 1.36, 1.24, 0.034);

  // Tail lights: a red line right across, and a bright C at each end.
  tail.pocket([[-0.772, 0.77], [-0.46, 0.79], [-0.4, 0.84], [0.4, 0.84], [0.46, 0.79], [0.772, 0.77], [0.758, 0.925], [-0.758, 0.925]], 0.035);
  tail.shape('Taillight', rect(-0.75, 0.9, 0.75, 0.916), 0.008, 0.04);
  tail.shape('Taillight', [[0.52, 0.795], [0.762, 0.782], [0.752, 0.89], [0.728, 0.89], [0.735, 0.808], [0.52, 0.818]], 0.008, 0.04);
  tail.shape('Taillight', [[0.55, 0.838], [0.7, 0.832], [0.696, 0.872], [0.55, 0.872]], -0.01, 0.022);
  tail.shape('Dark', rect(-0.078, 0.845, 0.078, 0.921), 0.012, 0.04);
  // The black lower bumper, with the three pipes in the middle: the big one between two smaller ones.
  tail.pocket([[-0.76, 0.335], [0.76, 0.335], [0.775, 0.5], [0.6, 0.44], [0.4, 0.52], [-0.4, 0.52], [-0.6, 0.44], [-0.775, 0.5]], 0.045, 'Trim', 'Trim');
  body.pipe(body.whole, 0, 0.425, 0.07, -2.13);
  body.pipe(b, 0.142, 0.425, 0.056, -2.12);

  body.skirts(2.0);
  body.cabin(CABIN);
  body.roofScoop(-0.02, 1.395, 0.16);
  body.flares(arches, 'Paint', 0.024);
  body.doorLines(0.68, -0.46);
  body.mirrors(0.05, -0.035);
  // The small black roof spoiler, its ends turned down along the tail window.
  body.wing([[-1.4, 1.36, 0.02, 0.555], [-1.6, 1.352, 0.032, 0.6], [-1.77, 1.365, 0.016, 0.6]]);
  body.fin([[-1.5, 1.335], [-1.77, 1.367], [-1.785, 1.32], [-1.66, 1.17]], 0.595, 0.022);
  body.diffuser([0.24, 0.42, 0.58], -2.07, 0.64, 0.32);
  body.valance(0.64, 'Trim', -1.93);
  front.finish();
  tail.finish();
  // Rounder than the boxy cars: the corners round the wheels are one smooth curve.
  b.soft = { zone: ([x, y, z]) => Math.abs(x) > 0.55 && y > 0.4 && y < 1 && Math.abs(z) > 0.7, angle: 60 };
  const shape: Shape = {
    badges: { nose: [0.563, 0.14, 0.117], tail: [0.862, 0.14, 0.117] },
    nosePlan: [[0.16, 0], [0.4, 0.035], [0.6, 0.09], [0.9, 0.24]],
    noseSide: [[0.69, 0], [0.63, -0.01], [0.5, 0.02], [0.46, -0.03], [0.17, -0.035]],
    tailPlan: [[0.25, 0], [0.5, 0.025], [0.68, 0.07], [0.9, 0.18]],
    tailSide: [[0.965, -0.045], [0.93, -0.03], [0.765, 0.02], [0.66, 0.045], [0.59, -0.05], [0.45, -0.05], [0.34, -0.02]],
    ledgeFade: [0.68, 0.79],
    plainFrom: 0.725,
    dome: [0.24, 0.42, 0.028],
  };
  return body.build('HondaCivic', { kind: 'spokes', count: 10, width: 0.014, size: 0.275, flare: 0.9, mat: 'Rim' }, body.plates(CABIN), shape);
}
