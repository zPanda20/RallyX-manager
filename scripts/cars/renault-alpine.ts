import { CarBody, FRONT_Z, inset, REAR_Z, rect, type CabinSpec, type Shape, type Pt } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * Two sisters on one short, tall hatchback body, with a rallycross wing.
 * Renault: the 5 Turbo's black bumpers, square twin lights and side vents.
 * Alpine: the A290's X lights, painted nose and slashed tail lights.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.78, 0.925],
  screenTop: [0.1, 1.42],
  roofTop: [-0.55, 1.445],
  roofEnd: [-1.5, 1.41],
  hatchFoot: [-1.84, 0.98],
  windows: [
    [[0.55, 0.99], [0.05, 1.365], [-0.42, 1.385], [-0.43, 1.0]],
    [[-0.5, 1.0], [-0.49, 1.385], [-1.0, 1.37], [-1.22, 1.03]],
  ],
  width: 0.745,
  lean: 0.3,
  pillar: [[-1.1, 1.4247], [-1.34, 0.972]],
  hatchGlass: [0.86, 0.2, 0.86],
  hatchFrame: 'Paint',
};

function sister(alpine: boolean): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.9, 0.76], [1.32, 0.9], [0.72, 0.93], [0, 0.955], [-0.66, 0.975], [-1.23, 1.0], [-1.8, 0.985]],
      shoulderX: [[1.8, 0.79], [1.32, 0.87], [0.8, 0.8], [-0.7, 0.8], [-0.95, 0.89], [-1.4, 0.9], [-1.78, 0.84]],
      creaseY: [[1.9, 0.54], [1.0, 0.66], [0.72, 0.7], [-0.66, 0.71], [-1.8, 0.66]],
      creaseX: [[1.8, 0.86], [1.32, 0.925], [0.72, 0.845], [-0.66, 0.845], [-0.95, 0.94], [-1.4, 0.945], [-1.78, 0.875]],
      innerX: [[1.9, 0.6], [1.32, 0.66], [0.72, 0.72], [-0.66, 0.735], [-1.23, 0.72], [-1.8, 0.68]],
      innerY: [[1.9, 0.77], [1.32, 0.865], [0.9, 0.915], [0.72, 0.935], [0, 0.96], [-0.66, 0.98], [-1.8, 0.985]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.98, 1.045], [1.48, 1.57]],
  );
  const { b } = body;

  const front = alpine
    ? body.end([[0.76, 0.17, 1.99], [0.77, 0.28, 1.99], [0.76, 0.52, 1.96], [0.71, 0.76, 1.9]], [[0, 3]], 1)
    : body.end([[0.76, 0.17, 2.02], [0.77, 0.3, 2.02], [0.76, 0.52, 2.02], [0.72, 0.76, 1.93]], [[0, 2], [2, 3]], 1);
  const tail = alpine
    ? body.end([[0.79, 0.32, -1.95], [0.79, 0.42, -1.96], [0.79, 0.6, -1.95], [0.75, 0.985, -1.9]], [[0, 3]], -1)
    : body.end([[0.8, 0.32, -1.99], [0.8, 0.42, -1.99], [0.8, 0.58, -1.99], [0.75, 0.985, -1.9]], [[0, 2], [2, 3]], -1);
  // The Renault's bumpers are bare black plastic; the Alpine has black lips round its wheel arches.
  const black = (z: number, row: number) => (alpine ? row === 0 && Math.abs(z) > 0.75 && z < 1.77 && z > -1.68 : row < 2 && (z > 1.74 || z < -1.66));
  const arches = [body.arch(FRONT_Z, 0.4, 0.94), body.arch(REAR_Z, 0.41, 0.955)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.86, 0.17, 1.84], [0.875, 0.28, 1.84], [0.87, 0.53, 1.84], [0.8, 0.775, 1.79], body.inner(1.75)],
    tailCorner: [[0.87, 0.32, -1.82], [0.885, 0.4, -1.82], [0.88, 0.62, -1.83], [0.83, 0.985, -1.81], [0.68, 0.985, -1.77]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.937, 0.93],
    mat: (z, row) => (black(z, row) ? 'Trim' : 'Paint'),
  });

  if (alpine) {
    // Slim lights in the corners, and an X in a square beside the badge.
    front.pocket([[0.47, 0.655], [0.71, 0.63], [0.7, 0.715], [0.52, 0.73]], 0.04);
    front.shape('Headlight', [[0.56, 0.68], [0.7, 0.665], [0.695, 0.7], [0.56, 0.715]], -0.015, 0.02);
    const box = rect(0.31, 0.525, 0.47, 0.645);
    front.pocket(box, 0.035);
    front.outline('Headlight', box, 0.014, 0.004);
    const x: Pt[] = [[0.335, 0.54], [0.355, 0.54], [0.445, 0.63], [0.425, 0.63]];
    front.shape('Headlight', x, 0, 0.03);
    front.shape('Headlight', x.map(([u, v]): Pt => [0.78 - u, v]), 0, 0.03);
    // The mouth and the slashed cheeks.
    front.pocket([[-0.5, 0.24], [0.5, 0.24], [0.44, 0.44], [-0.44, 0.44]], 0.06);
    for (const y of [0.3, 0.36]) front.shape('Trim', rect(-0.45, y, 0.45, y + 0.018), -0.02, 0.03);
    front.pocket([[0.6, 0.24], [0.735, 0.26], [0.73, 0.5], [0.56, 0.44]], 0.04);
    front.shape('Accent', [[0.575, 0.415], [0.725, 0.47], [0.725, 0.49], [0.57, 0.435]], 0.0, 0.03);

    const lamp: Pt[] = [[0.5, 0.68], [0.7, 0.64], [0.71, 0.93], [0.6, 0.93]];
    tail.pocket(lamp, 0.03);
    for (const [y, x0] of [[0.695, 0.55], [0.755, 0.565], [0.815, 0.585], [0.875, 0.605]]) tail.shape('Taillight', [[x0, y], [0.7, y - 0.02], [0.7, y + 0.02], [x0 + 0.012, y + 0.035]], 0.004, 0.03);
    // A thin line of light between them, and two pipes in the middle.
    tail.shape('Taillight', rect(-0.5, 0.885, 0.5, 0.905), 0.004, 0.02);
    body.pipe(b, 0.075, 0.46, 0.06, -2.1);
  } else {
    // A black strip with two square lights each side.
    front.pocket(rect(-0.68, 0.55, 0.68, 0.735), 0.045);
    for (const x of [0.375, 0.53]) {
      const lens = rect(x, 0.57, x + 0.135, 0.715);
      front.outline('Headlight', lens, 0.017, 0.008, 0.05);
      front.shape('Headlight', inset(lens, 0.045), -0.01, 0.03);
    }
    for (const y of [0.585, 0.635, 0.685]) front.shape('Trim', rect(-0.33, y, 0.33, y + 0.018), -0.005, 0.03);
    // The bumper: a mouth, and a light bar each side.
    front.pocket(rect(-0.4, 0.23, 0.4, 0.36), 0.05);
    front.pocket(rect(0.47, 0.41, 0.72, 0.465), 0.03);
    front.shape('Headlight', rect(0.485, 0.422, 0.705, 0.453), -0.012, 0.015);
    front.shape('Accent', rect(-0.74, 0.185, 0.74, 0.2), 0.006, 0.02);

    const lamp = rect(0.53, 0.64, 0.725, 0.93);
    tail.pocket(lamp, 0.03);
    tail.outline('Taillight', inset(lamp, 0.014), 0.03, 0.004, 0.03);
    tail.shape('Taillight', rect(0.6, 0.72, 0.655, 0.85), -0.005, 0.02);
    // The bumper's three openings, and one fat pipe out of the left one.
    tail.pocket(rect(-0.2, 0.36, 0.2, 0.52), 0.05);
    tail.pocket(rect(0.3, 0.36, 0.72, 0.52), 0.05);
    for (const y of [0.4, 0.45]) tail.shape('Steel', rect(-0.2, y, 0.2, y + 0.012), -0.02, 0.02);
    body.pipe(body.whole, 0.5, 0.44, 0.068, -2.12);
    // The vent ahead of the rear wheel, with its slats.
    body.onSide('Dark', -0.69, -0.86, 0.12, 0.9, 0.01);
    for (const t of [0.2, 0.42, 0.64]) body.onSide('Trim', -0.68, -0.87, t, t + 0.1, 0.024);
  }
  // Bonnet vents.
  body.onBonnet('Dark', 0.46, 0.6, 1.3, 1.08, 0.006);

  body.splitter([[0, 2.11], [0.74, 2.09], [0.9, 1.95], [0.95, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.0], [0.76, 0.14, 2.0], [0.76, 0.18, 2.0], [0, 0.18, 2.0]], { dir: [0, 0, 1] });
  body.skirts(1.95);
  body.cabin(CABIN);
  body.roofScoop(0.0, 1.462);
  body.flares(arches, alpine ? 'Trim' : 'Paint');
  body.doorLines(0.68, -0.56);
  body.mirrors(0.06, 0.03);
  if (alpine) {
    // The rallycross wing: a big blade held from above by two swan necks.
    body.wing([[-1.72, 1.565, 0.02, 0.72], [-1.86, 1.575, 0.04, 0.72], [-2.06, 1.62, 0.025, 0.72]]);
    body.fin([[-1.68, 1.58], [-2.08, 1.65], [-2.08, 1.42], [-1.84, 1.4]], 0.72, 0.018, 'Paint');
    body.fin([[-1.4, 1.41], [-1.72, 1.66], [-1.9, 1.67], [-1.9, 1.57], [-1.74, 1.57], [-1.56, 1.41]], 0.3);
    body.diffuser([0.0, 0.2, 0.38], -2.06, 0.4, 0.38);
    body.valance(0.4, 'Paint', -1.93);
  } else {
    // The 5 Turbo's painted roof spoiler, a black bumper down to the road and mud flaps.
    body.wing([[-1.4, 1.425, 0.03, 0.62], [-1.74, 1.44, 0.05, 0.66], [-1.96, 1.5, 0.03, 0.66]], 'Paint2');
    body.wing([[-1.955, 1.503, 0.036, 0.662], [-1.985, 1.513, 0.036, 0.662]]);
    body.valance(0, 'Trim', -1.98, 0.2);
    body.mudFlaps();
  }

  front.finish((band) => (!alpine && band === 0 ? 'Trim' : 'Paint'));
  tail.finish((band) => (!alpine && band === 0 ? 'Trim' : 'Paint'));
  const badges: Shape['badges'] = { nose: alpine ? [0.62, 0.17, 0.1] : [0.642, 0.12, 0.158], tail: alpine ? [0.945, 0.13, 0.076] : [0.915, 0.08, 0.105] };
  const shape: Shape = alpine
    ? { badges, nosePlan: [[0.25, 0], [0.55, 0.05], [0.8, 0.14]], tailPlan: [[0.3, 0], [0.55, 0.035], [0.8, 0.12]], tailSide: [[0.985, -0.03], [0.945, 0.02], [0.62, 0.03], [0.55, -0.03], [0.4, 0]], dome: [0.26, 0.36, 0.028] }
    : { badges, nosePlan: [[0.35, 0], [0.75, 0.05]], tailPlan: [[0.4, 0], [0.76, 0.04]], tailSide: [[0.985, 0.0], [0.62, 0.05], [0.57, -0.03], [0.4, -0.03]], dome: [0.3, 0.33, 0.018] };
  return body.build(alpine ? 'AlpineA290' : 'Renault5Turbo', { kind: 'spokes', count: alpine ? 12 : 8, width: alpine ? 0.008 : 0.015, mat: alpine ? 'Rim' : 'Gold' }, body.plates(CABIN), shape);
}

export const renault5 = () => sister(false);
export const alpineA290 = () => sister(true);
