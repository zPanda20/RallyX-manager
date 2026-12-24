import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro BYD Flyer: the little upright five-door of 2001 with its
 * short bonnet and tall glass, wearing the front of BYD's big new flagship, a
 * line of light over a black face between two tall framed lamps, and its
 * brake light right across the tail.
 */
const CABIN: CabinSpec = {
  screenFoot: [0.96, 0.93],
  screenTop: [0.36, 1.43],
  roofTop: [-0.3, 1.47],
  roofEnd: [-1.5, 1.42],
  hatchFoot: [-1.84, 1.02],
  // Tall, nearly square windows.
  windows: [
    [[0.74, 0.97], [0.3, 1.365], [-0.24, 1.402], [-0.25, 0.98]],
    [[-0.32, 0.982], [-0.31, 1.404], [-1.1, 1.37], [-1.2, 1.3], [-1.24, 1.0]],
  ],
  width: 0.745,
  lean: 0.24,
  pillar: [[-1.31, 1.4279], [-1.4, 0.985]],
  hatchGlass: [0.86, 0.12, 0.86],
  hatchFrame: 'Paint',
  crown: 0.03,
};

/** The tall lamp at each corner: a broad arrowhead that points in at the foot. */
const LAMP: Pt[] = [[0.47, 0.32], [0.7, 0.245], [0.735, 0.275], [0.735, 0.575], [0.7, 0.605], [0.635, 0.605]];

export function bydFlyer(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.73], [1.6, 0.85], [1.32, 0.9], [0.72, 0.92], [0, 0.94], [-0.66, 0.96], [-1.23, 0.995], [-1.8, 1.02]],
      shoulderX: [[1.8, 0.79], [1.32, 0.87], [0.98, 0.865], [0.8, 0.785], [-0.66, 0.785], [-0.88, 0.9], [-1.58, 0.905], [-1.78, 0.84]],
      creaseY: [[1.9, 0.55], [1.0, 0.68], [0.72, 0.7], [-0.66, 0.72], [-1.8, 0.72]],
      creaseX: [[1.8, 0.86], [1.32, 0.95], [1.0, 0.945], [0.78, 0.845], [-0.66, 0.845], [-0.88, 0.96], [-1.58, 0.96], [-1.78, 0.885]],
      innerX: [[1.95, 0.56], [1.32, 0.66], [0.96, 0.73], [-0.66, 0.735], [-1.23, 0.725], [-1.8, 0.69]],
      innerY: [[1.95, 0.74], [1.32, 0.875], [0.96, 0.915], [0.72, 0.925], [0, 0.945], [-0.66, 0.965], [-1.23, 1.0], [-1.8, 1.02]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.98, 1.045], [1.48, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.79, 0.17, 2.03], [0.8, 0.28, 2.04], [0.795, 0.48, 2.035], [0.78, 0.68, 2.01]], [[0, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.93], [0.82, 0.42, -1.94], [0.825, 0.62, -1.945], [0.795, 1.02, -1.91]], [[0, 2], [2, 3]], -1, 0.13);
  const arches = [body.arch(FRONT_Z, 0.41, 0.96), body.arch(REAR_Z, 0.415, 0.97)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.875, 0.17, 1.85], [0.89, 0.28, 1.85], [0.885, 0.53, 1.85], [0.81, 0.79, 1.81], [0.6, 0.78, 1.79]],
    tailCorner: [[0.88, 0.32, -1.83], [0.89, 0.42, -1.835], [0.89, 0.66, -1.84], [0.845, 1.02, -1.82], [0.69, 1.02, -1.78]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.942, 1.1],
  });

  // The black face with the name on it.
  front.pocket([[-0.44, 0.335], [0.44, 0.335], [0.6, 0.618], [-0.6, 0.618]], 0.02, 'Trim', 'Dark');
  // A thin line of light across the edge of the bonnet, wider and brighter where it sweeps back over the wings.
  body.onNose('Dark', [[0, 0.63], [0.72, 0.63], [0.785, 0.68], [0.785, 0.87], [0.72, 0.8], [0.6, 0.7], [0, 0.672]], 0.004);
  for (const x of [0.03, 0.17, 0.31]) body.onNose('Headlight', rect(x, 0.645, x + 0.115, 0.659), 0.012);
  body.onNose('Headlight', [[0.45, 0.643], [0.7, 0.643], [0.765, 0.7], [0.77, 0.835], [0.735, 0.795], [0.655, 0.695], [0.45, 0.661]], 0.012);
  // The tall lamps: a bright frame round red bars.
  front.pocket(LAMP, 0.045);
  front.outline('Steel', LAMP, 0.02, 0.026, 0.06);
  for (let y = 0.305; y < 0.57; y += 0.034) {
    const x0 = 0.545 + (y - 0.305) * 0.36;
    front.shape('Accent', rect(x0, y, 0.7, y + 0.02), -0.008, 0.03);
  }
  // A mouth with a bright blade under it.
  front.pocket([[-0.42, 0.215], [0.42, 0.215], [0.4, 0.305], [-0.4, 0.305]], 0.055);
  for (const y of [0.24, 0.272]) front.shape('Trim', rect(-0.38, y, 0.38, y + 0.012), -0.014, 0.03);
  front.shape('Steel', [[-0.7, 0.212], [-0.48, 0.186], [0.48, 0.186], [0.7, 0.212], [0.7, 0.228], [0.48, 0.206], [-0.48, 0.206], [-0.7, 0.228]], 0.02, 0.04);
  body.splitter([[0, 2.12], [0.74, 2.09], [0.92, 1.96], [0.96, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.01], [0.79, 0.14, 2.01], [0.79, 0.18, 2.01], [0, 0.18, 2.01]], { dir: [0, 0, 1] });

  // The brake bar: thin across the middle, deeper at the ends and cut into blocks there.
  tail.pocket([[-0.795, 0.83], [-0.5, 0.835], [-0.36, 0.875], [0.36, 0.875], [0.5, 0.835], [0.795, 0.83], [0.782, 0.945], [-0.782, 0.945]], 0.035);
  tail.shape('Taillight', [[-0.77, 0.914], [0.77, 0.914], [0.768, 0.93], [-0.768, 0.93]], 0.012, 0.045);
  for (const [x, w] of [[0.5, 0.045], [0.56, 0.055], [0.63, 0.055], [0.7, 0.07]]) tail.shape('Taillight', rect(x, 0.848, x + w, 0.9), 0.004, 0.036);
  // Black panel for the name, and the black bumper with a slim reflector and a flat pipe each side.
  tail.pocket([[-0.795, 0.345], [0.795, 0.345], [0.8, 0.47], [0.74, 0.55], [0.42, 0.55], [0.35, 0.485], [-0.35, 0.485], [-0.42, 0.55], [-0.74, 0.55], [-0.8, 0.47]], 0.045, 'Trim', 'Trim');
  tail.shape('Taillight', rect(0.48, 0.515, 0.72, 0.531), 0.004, 0.04);
  const pipe: Pt[] = [[0.47, 0.385], [0.7, 0.385], [0.72, 0.42], [0.7, 0.47], [0.47, 0.47], [0.45, 0.43]];
  tail.shape('Dark', pipe, 0.01, 0.05);
  tail.outline('Steel', pipe, 0.015, 0.045, 0.085);

  body.skirts(1.98);
  body.cabin(CABIN);
  body.roofScoop(0.16, 1.475, 0.16);
  body.flares(arches, 'Paint', 0.032);
  body.doorLines(0.78, -0.28);
  body.onSide('Trim', -0.62, -0.74, 0.5, 0.68, 0.018);
  body.mirrors(0.26, 0.02);
  // A tall roof spoiler: flat, and level with the roof.
  body.wing([[-1.44, 1.46, 0.03, 0.6], [-1.6, 1.475, 0.045, 0.64], [-1.86, 1.485, 0.025, 0.64]], 'Paint2');
  body.fin([[-1.5, 1.4], [-1.53, 1.465], [-1.85, 1.47], [-1.76, 1.24], [-1.66, 1.24]], 0.615, 0.025, 'Paint2');
  body.diffuser([0.1, 0.22, 0.34], -2.06, 0.62, 0.33);
  body.valance(0.62, 'Trim', -1.91);
  body.mudFlaps();
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.485, 0.42, 0.115], tail: [0.8, 0.27, 0.074] },
    nosePlan: [[0.3, 0], [0.55, 0.03], [0.7, 0.07], [0.9, 0.18]],
    noseSide: [[0.68, 0], [0.6, 0], [0.45, 0.01], [0.3, -0.01], [0.17, -0.03]],
    tailPlan: [[0.3, 0], [0.6, 0.03], [0.82, 0.095]],
    tailSide: [[1.02, -0.02], [0.95, -0.015], [0.82, 0.02], [0.62, -0.03], [0.55, -0.04], [0.34, -0.02]],
    dome: [0.26, 0.4, 0.02],
  };
  return body.build('BydFlyer', { kind: 'spokes', count: 5, width: 0.014, twin: 0.026, size: 0.28, flare: 1.4, mat: 'Rim' }, body.plates(CABIN, -0.8), shape);
}
