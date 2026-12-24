import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Alfa Romeo Giulietta: the round-hipped hatch of 2010 with
 * its fastback roofline, wearing the Tonale's face, the shield between two
 * slim lamps with three hooks of light each, and its tail light, one line
 * right across that ends in the same three hooks.
 */
const CABIN: CabinSpec = {
  screenFoot: [0.88, 0.915],
  screenTop: [0.12, 1.375],
  roofTop: [-0.4, 1.41],
  roofEnd: [-1.36, 1.34],
  hatchFoot: [-1.86, 1.01],
  // The waistline climbs, so the second window ends in a point.
  windows: [
    [[0.64, 0.97], [0.09, 1.322], [-0.34, 1.35], [-0.36, 0.995]],
    [[-0.42, 1.0], [-0.41, 1.352], [-0.98, 1.318], [-1.3, 1.15], [-1.02, 1.03]],
  ],
  width: 0.745,
  lean: 0.34,
  pillar: [[-1.2, 1.3517], [-1.42, 0.985]],
  hatchGlass: [0.82, 0.22, 0.86],
  hatchFrame: 'Paint',
};

/** The shield, from its broad top down to its point. */
const SHIELD: Pt[] = [[-0.055, 0.262], [0.055, 0.262], [0.13, 0.36], [0.205, 0.525], [0.198, 0.585], [0.15, 0.605], [-0.15, 0.605], [-0.198, 0.585], [-0.205, 0.525], [-0.13, 0.36]];

/** One hook of light, `w` wide, open at the top, with its foot leaning outwards. */
const hook = (x: number, y: number, w: number, h: number, t = 0.017): Pt[] => [[x, y + h], [x + 0.02, y], [x + w, y + 0.012], [x + w + 0.012, y + h], [x + w - 0.002, y + h], [x + w - 0.012, y + 0.012 + t], [x + 0.03, y + t], [x + t, y + h]];

export function alfaGiulietta(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.68], [1.6, 0.83], [1.32, 0.895], [0.72, 0.915], [0, 0.945], [-0.66, 0.975], [-1.23, 1.015], [-1.8, 1.01]],
      shoulderX: [[1.8, 0.78], [1.32, 0.87], [0.98, 0.865], [0.8, 0.785], [-0.66, 0.785], [-0.88, 0.91], [-1.58, 0.915], [-1.78, 0.835]],
      creaseY: [[1.9, 0.52], [1.0, 0.67], [0.72, 0.68], [-0.66, 0.73], [-1.8, 0.72]],
      creaseX: [[1.8, 0.855], [1.32, 0.95], [1.0, 0.945], [0.78, 0.845], [-0.66, 0.845], [-0.88, 0.968], [-1.58, 0.968], [-1.78, 0.88]],
      innerX: [[1.95, 0.54], [1.32, 0.645], [0.88, 0.725], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.68]],
      innerY: [[1.95, 0.69], [1.32, 0.85], [0.9, 0.905], [0.72, 0.92], [0, 0.95], [-0.66, 0.98], [-1.23, 1.02], [-1.8, 1.01]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.985, 1.045], [1.43, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.77, 0.17, 2.06], [0.78, 0.28, 2.06], [0.775, 0.48, 2.045], [0.765, 0.625, 2.02]], [[0, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.96], [0.82, 0.42, -1.97], [0.825, 0.62, -1.975], [0.785, 1.01, -1.93]], [[0, 2], [2, 3]], -1, 0.13);
  const arches = [body.arch(FRONT_Z, 0.41, 0.96), body.arch(REAR_Z, 0.415, 0.98)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.865, 0.17, 1.85], [0.88, 0.28, 1.85], [0.875, 0.53, 1.845], [0.795, 0.76, 1.81], [0.585, 0.745, 1.79]],
    tailCorner: [[0.88, 0.32, -1.84], [0.895, 0.42, -1.845], [0.895, 0.66, -1.85], [0.84, 1.01, -1.825], [0.68, 1.01, -1.785]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.93, 1.03],
  });

  // The shield in its bright frame, with a mesh of slanted bars.
  front.pocket(SHIELD, 0.06);
  front.outline('Steel', SHIELD, 0.015, 0.03, 0.06);
  for (const [y, w] of [[0.34, 0.09], [0.385, 0.115], [0.43, 0.135], [0.475, 0.155]]) front.shape('Trim', [[-w, y + 0.012], [0, y], [w, y + 0.012], [w, y + 0.024], [0, y + 0.012], [-w, y + 0.024]], -0.014, 0.03);
  front.shape('Dark', [[-0.1, 0.5], [0.1, 0.5], [0.115, 0.59], [-0.115, 0.59]], 0.012, 0.06);
  // Slim lamps beside it that run back over the wings: a dark blade with a black strip in to the shield, and three hooks of light.
  body.onBentNose('Dark', [[0.215, 0.572], [0.32, 0.566], [0.76, 0.585], [0.785, 0.64], [0.785, 0.84], [0.74, 0.775], [0.66, 0.705], [0.32, 0.625], [0.215, 0.598]], 0.004);
  body.onBentNose('Headlight', hook(0.36, 0.585, 0.095, 0.042), 0.01);
  body.onBentNose('Headlight', hook(0.49, 0.592, 0.1, 0.062), 0.01);
  body.onBentNose('Headlight', hook(0.625, 0.6, 0.11, 0.085), 0.01);
  // The wide lower intakes sweep up at the corners and meet the shield's point.
  const intake: Pt[] = [[0.1, 0.215], [0.6, 0.215], [0.71, 0.27], [0.755, 0.4], [0.7, 0.405], [0.6, 0.345], [0.165, 0.3]];
  front.pocket(intake, 0.06);
  for (const y of [0.245, 0.28]) front.shape('Trim', rect(0.13, y, 0.63, y + 0.012), -0.014, 0.03);
  for (const x of [0.22, 0.34, 0.46, 0.58]) front.shape('Trim', rect(x, 0.222, x + 0.012, 0.312), -0.018, 0.03);
  body.splitter([[0, 2.14], [0.72, 2.09], [0.9, 1.96], [0.95, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.04], [0.77, 0.14, 2.04], [0.77, 0.18, 2.04], [0, 0.18, 2.04]], { dir: [0, 0, 1] });

  // The tail light: a slim line across the car, and three hooks at each end.
  tail.pocket([[-0.79, 0.79], [-0.37, 0.8], [-0.31, 0.845], [0.31, 0.845], [0.37, 0.8], [0.79, 0.79], [0.775, 0.905], [-0.775, 0.905]], 0.035);
  tail.shape('Taillight', [[-0.335, 0.87], [0.335, 0.87], [0.335, 0.886], [-0.335, 0.886]], 0.008, 0.04);
  for (const x of [0.37, 0.5, 0.63]) tail.shape('Taillight', hook(x, 0.808, 0.105, 0.08, 0.018), 0.008, 0.04);
  // The black lower half: a round pipe at each end and a red mark over it.
  tail.pocket([[-0.79, 0.36], [0.79, 0.36], [0.795, 0.48], [0.74, 0.56], [0.44, 0.56], [0.36, 0.49], [-0.36, 0.49], [-0.44, 0.56], [-0.74, 0.56], [-0.795, 0.48]], 0.05, 'Trim', 'Trim');
  tail.shape('Taillight', [[0.5, 0.53], [0.725, 0.53], [0.715, 0.546], [0.51, 0.546]], 0.004, 0.05);
  body.pipe(b, 0.62, 0.44, 0.075, -2.07);

  body.skirts(2.0);
  body.cabin(CABIN);
  body.flares(arches, 'Paint', 0.03);
  body.doorLines(0.72, -0.39);
  body.mirrors(0.14, 0.01);
  // A roof spoiler over the tail window.
  body.wing([[-1.3, 1.372, 0.03, 0.56], [-1.5, 1.385, 0.045, 0.6], [-1.75, 1.38, 0.02, 0.6]], 'Paint2');
  body.fin([[-1.42, 1.32], [-1.46, 1.37], [-1.74, 1.37], [-1.67, 1.19], [-1.6, 1.19]], 0.575, 0.025, 'Paint2');
  body.diffuser([0.1, 0.2, 0.3], -2.08, 0.46, 0.34);
  body.valance(0.66, 'Trim', -1.93);
  front.finish();
  tail.finish();
  b.soft = { zone: ([x, y, z]) => Math.abs(x) > 0.55 && y > 0.4 && y < 1.02 && Math.abs(z) > 0.7, angle: 50 };
  const shape: Shape = {
    badges: { nose: [0.548, 0.115, 0.115], tail: [0.952, 0.1, 0.1] },
    nosePlan: [[0.16, 0], [0.4, 0.045], [0.6, 0.1], [0.9, 0.27]],
    noseSide: [[0.625, 0], [0.56, -0.015], [0.4, 0], [0.17, -0.03]],
    tailPlan: [[0.25, 0], [0.5, 0.025], [0.7, 0.075], [0.9, 0.2]],
    tailSide: [[1.01, -0.03], [0.93, -0.02], [0.76, 0.03], [0.62, -0.045], [0.5, -0.05], [0.34, -0.02]],
    dome: [0.16, 0.34, 0.035],
  };
  return body.build('AlfaGiulietta', { kind: 'spokes', count: 5, width: 0.026, size: 0.28, flare: 2.2, mat: 'Rim' }, body.plates(CABIN), shape);
}
