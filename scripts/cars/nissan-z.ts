import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type WheelStyle } from '../lib/carBody';
import type { CarNode, P } from '../lib/carBuilder';

/**
 * Modern retro Datsun 240Z: the endless bonnet, the small cabin pushed right
 * back, and the roof that falls in one line to a chopped tail. From today's Z:
 * teardrop lights with two arcs of light, the square mouth full of dashes, and
 * lined tail lights in a black band.
 */
const CABIN: CabinSpec = {
  screenFoot: [0.5, 0.866],
  screenTop: [-0.14, 1.276],
  roofTop: [-0.5, 1.305],
  roofEnd: [-1.08, 1.258],
  hatchFoot: [-1.86, 0.93],
  // The small rear window is swept up to a point.
  windows: [
    [[0.29, 0.915], [-0.175, 1.228], [-0.5, 1.252], [-0.57, 0.94]],
    [[-0.63, 0.944], [-0.56, 1.252], [-0.86, 1.228], [-1.1, 1.105], [-0.98, 1.0]],
  ],
  width: 0.735,
  lean: 0.38,
  pillar: [[-1.0, 1.2645], [-1.3, 0.933]],
  hatchGlass: [0.86, 0.1, 0.92],
  hatchFrame: 'Trim',
};

const WHEEL: WheelStyle = { kind: 'spokes', count: 5, width: 0.02, twin: 0.05, size: 0.28, mat: 'Rim' };

/** The Z of the tail and the pillars, one unit wide, read from left to right. */
const Z: Pt[] = [
  [0.04, 0.307], [0.17, 0.4], [0.8, 0.406], [0.89, 0.418], [1, 0.385], [0.636, 0.197], [0.748, 0.168], [0.676, 0.137], [0.568, 0.163], [0.4, 0.073], [0.782, 0.074],
  [0.842, 0.112], [0.968, 0.112], [0.848, 0.018], [0.112, 0], [0, 0.035], [0.37, 0.223], [0.26, 0.25], [0.34, 0.281], [0.437, 0.256], [0.604, 0.347], [0.238, 0.347], [0.167, 0.307],
];

/** The outline of the left light: across, and up over the nose. */
const LAMP: Pt[] = [[0.475, 0.612], [0.565, 0.566], [0.7, 0.563], [0.765, 0.596], [0.787, 0.7], [0.782, 0.86], [0.725, 0.772], [0.65, 0.715], [0.545, 0.668]];

export function nissanZ(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.66], [1.6, 0.775], [1.32, 0.83], [0.72, 0.858], [0, 0.88], [-0.66, 0.91], [-1.23, 0.94], [-1.8, 0.93]],
      shoulderX: [[1.8, 0.78], [1.32, 0.865], [0.98, 0.86], [0.8, 0.785], [-0.66, 0.78], [-0.88, 0.9], [-1.58, 0.905], [-1.78, 0.83]],
      creaseY: [[1.9, 0.5], [1.0, 0.64], [0.72, 0.665], [-0.66, 0.68], [-1.8, 0.66]],
      creaseX: [[1.8, 0.85], [1.32, 0.945], [1.0, 0.94], [0.78, 0.845], [-0.66, 0.842], [-0.88, 0.96], [-1.58, 0.96], [-1.78, 0.88]],
      innerX: [[1.95, 0.52], [1.32, 0.62], [0.72, 0.7], [0.5, 0.72], [-0.66, 0.715], [-1.23, 0.7], [-1.8, 0.67]],
      innerY: [[1.95, 0.67], [1.32, 0.792], [0.72, 0.853], [0.5, 0.868], [-1.3, 0.935], [-1.8, 0.93]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.92, 1.045], [1.34, 1.57]],
  );
  const { b, whole } = body;
  const front = body.end([[0.78, 0.17, 2.05], [0.78, 0.28, 2.055], [0.77, 0.48, 2.04], [0.765, 0.56, 2.02]], [[0, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.96], [0.82, 0.42, -1.97], [0.82, 0.62, -1.99], [0.78, 0.93, -1.95]], [[0, 2], [2, 3]], -1, 0.16);
  const arches = [body.arch(FRONT_Z, 0.405, 0.955), body.arch(REAR_Z, 0.41, 0.97)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.86, 0.17, 1.85], [0.875, 0.28, 1.85], [0.87, 0.5, 1.845], [0.795, 0.715, 1.83], [0.56, 0.708, 1.81]],
    tailCorner: [[0.875, 0.32, -1.84], [0.89, 0.42, -1.845], [0.89, 0.63, -1.85], [0.835, 0.93, -1.84], [0.67, 0.93, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    doors: [0.46, 0, -0.66],
    cowl: [0, 0.878, 0.65],
  });

  // Teardrop lights, laid over the sloping edge of the bonnet: they start low beside the
  // mouth and run back along the wing, with an arc of light at each edge.
  body.onNose('Dark', LAMP, 0.004);
  body.onNose('Headlight', [[0.5, 0.608], [0.572, 0.577], [0.69, 0.573], [0.756, 0.602], [0.738, 0.63], [0.684, 0.603], [0.585, 0.607]], 0.012);
  body.onNose('Headlight', [[0.57, 0.67], [0.655, 0.705], [0.727, 0.765], [0.772, 0.835], [0.776, 0.7], [0.752, 0.695], [0.747, 0.755], [0.722, 0.72], [0.66, 0.672], [0.585, 0.645]], 0.012);

  // The square mouth: three rows of dashes over a plain black opening.
  front.pocket([[-0.47, 0.215], [0.47, 0.215], [0.475, 0.485], [0.46, 0.5], [-0.46, 0.5], [-0.475, 0.485]], 0.07);
  front.shape('Trim', rect(-0.462, 0.335, 0.462, 0.352), 0.004, 0.06);
  for (const y of [0.367, 0.411, 0.455]) for (let k = 0; k < 5; k++) front.shape('Trim', rect(-0.448 + k * 0.181, y, -0.448 + k * 0.181 + 0.162, y + 0.022), -0.004, 0.04);
  // A blade of paint stands out over each corner duct.
  front.pocket([[0.545, 0.215], [0.74, 0.215], [0.745, 0.29], [0.56, 0.315]], 0.045);

  // Tail lights: stacked lines of light in a black band, the maker's name between them.
  tail.pocket([[-0.785, 0.7], [0.785, 0.7], [0.775, 0.855], [-0.775, 0.855]], 0.035);
  for (const y of [0.722, 0.764, 0.806]) {
    tail.shape('Taillight', rect(0.5, y, 0.765, y + 0.026), 0.006, 0.04);
    tail.shape('Taillight', rect(0.36, y, 0.475, y + 0.026), -0.006, 0.028);
  }
  tail.shape('Steel', Z.map(([u, v]): Pt => [-0.175 - u * 0.13, 0.75 + v * 0.13]), -0.02, 0.01);
  tail.pocket([[-0.74, 0.335], [0.74, 0.335], [0.77, 0.42], [0.7, 0.485], [0.3, 0.485], [0.24, 0.44], [-0.24, 0.44], [-0.3, 0.485], [-0.7, 0.485], [-0.77, 0.42]], 0.045, 'Trim', 'Trim');
  for (const x of [0.2, 0.62]) tail.shape('Trim', rect(x, 0.345, x + 0.02, 0.43), 0, 0.04);
  body.pipe(b, 0.42, 0.41, 0.066, -2.08);

  body.splitter([[0, 2.13], [0.7, 2.09], [0.87, 1.95], [0.93, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.77, 0.14, 2.03], [0.77, 0.18, 2.03], [0, 0.18, 2.03]], { dir: [0, 0, 1] });
  body.skirts(2.0);
  body.cabin(CABIN);
  // The badge on the pillar: a Z that reads the right way round on both sides.
  for (const side of [1, -1]) {
    const at = (u: number, v: number): P => {
      const y = 1.02 + v * 0.14;
      return [side * (CABIN.width - CABIN.lean * (y - CABIN.screenFoot[1]) + 0.006), y, -1.3 + side * (0.07 - u * 0.14)];
    };
    whole.sheet('Steel', Z, [], at, [side, 0.3, 0]);
  }
  body.roofScoop(-0.22, 1.323, 0.15);
  body.flares(arches, 'Paint', 0.03);
  body.doorLines(0.42, -0.6);
  body.mirrors(-0.19, -0.05);
  // A ducktail on the edge of the boot.
  body.wing([[-1.84, 0.945, 0.03, 0.74], [-1.96, 0.985, 0.035, 0.76], [-2.07, 1.05, 0.015, 0.76]]);
  body.diffuser([0.14, 0.32, 0.54], -2.06, 0.62, 0.32);
  body.valance(0.62, 'Trim', -1.93);
  front.finish();
  tail.finish();
  return body.build('NissanZ', WHEEL, body.plates(CABIN), {
    badges: { nose: [0.587, 0.17, 0.142], tail: [0.777, 0.155, 0.13] },
    nosePlan: [[0.16, 0], [0.42, 0.025], [0.6, 0.08], [0.9, 0.25]],
    noseSide: [[0.56, 0], [0.54, -0.01], [0.5, -0.015], [0.4, 0], [0.17, -0.03]],
    tailPlan: [[0.25, 0], [0.5, 0.02], [0.7, 0.06], [0.9, 0.16]],
    tailSide: [[0.93, -0.035], [0.88, -0.02], [0.66, 0.02], [0.6, -0.04], [0.45, -0.045], [0.34, -0.02]],
    dome: [0.22, 0.32, 0.03],
  });
}
