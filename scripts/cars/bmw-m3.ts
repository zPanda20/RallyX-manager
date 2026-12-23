import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro BMW M3: the E30's upright saloon with its box arches and
 * raised boot wing, wearing today's tall double kidney, slim lamps with bent
 * bars of light, and L-shaped tail lights.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.68, 0.9],
  screenTop: [0.12, 1.36],
  roofTop: [-0.42, 1.395],
  roofEnd: [-1.1, 1.36],
  hatchFoot: [-1.55, 0.985],
  // The last window kinks forward at its foot.
  windows: [
    [[0.47, 0.95], [0.085, 1.31], [-0.4, 1.337], [-0.41, 0.962]],
    [[-0.47, 0.964], [-0.46, 1.338], [-0.91, 1.32], [-1.115, 1.06], [-1.03, 0.985]],
  ],
  width: 0.74,
  lean: 0.33,
  pillar: [[-0.98, 1.366], [-1.19, 0.97]],
  hatchGlass: [0.87, 0.12, 0.9],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.26, from: 1.07 },
};

/** One kidney: tall, with cut corners. */
const KIDNEY: Pt[] = [[0.075, 0.425], [0.2, 0.425], [0.272, 0.52], [0.272, 0.64], [0.235, 0.7], [0.045, 0.7], [0.018, 0.67], [0.018, 0.49]];

export function bmwM3(): CarNode {
  const body = new CarBody(
    {
      // A flat bonnet and a level waistline.
      shoulderY: [[1.95, 0.775], [1.32, 0.865], [0.72, 0.895], [0, 0.92], [-0.66, 0.94], [-1.23, 0.965], [-1.8, 0.94]],
      shoulderX: [[1.8, 0.81], [1.32, 0.88], [0.98, 0.875], [0.8, 0.785], [-0.66, 0.785], [-0.86, 0.905], [-1.6, 0.91], [-1.78, 0.84]],
      creaseY: [[1.9, 0.6], [1.0, 0.7], [0.72, 0.7], [-0.66, 0.72], [-1.8, 0.7]],
      creaseX: [[1.8, 0.87], [1.32, 0.955], [1.0, 0.95], [0.78, 0.845], [-0.66, 0.845], [-0.86, 0.965], [-1.6, 0.965], [-1.78, 0.885]],
      innerX: [[1.95, 0.6], [1.32, 0.66], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.71], [-1.8, 0.68]],
      innerY: [[1.95, 0.785], [1.32, 0.845], [0.86, 0.885], [0.72, 0.9], [0, 0.925], [-0.66, 0.945], [-1.23, 0.985], [-1.8, 0.955]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.96, 1.045], [1.42, 1.57]],
  );
  const { b } = body;
  // The shark nose: its top edge leans out over the bumper.
  const front = body.end([[0.79, 0.17, 1.98], [0.8, 0.28, 1.99], [0.8, 0.405, 2.0], [0.775, 0.775, 2.03]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.98], [0.82, 0.42, -1.99], [0.825, 0.6, -1.99], [0.79, 0.935, -1.97]], [[0, 2], [2, 3]], -1, 0.13);
  const arches = [body.arch(FRONT_Z, 0.41, 0.965), body.arch(REAR_Z, 0.415, 0.98)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.88, 0.17, 1.85], [0.895, 0.28, 1.85], [0.895, 0.5, 1.85], [0.83, 0.785, 1.83], body.inner(1.77)],
    tailCorner: [[0.88, 0.32, -1.85], [0.895, 0.42, -1.85], [0.895, 0.62, -1.855], [0.84, 0.94, -1.85], [0.68, 0.952, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.91, 0.82],
  });
  // The front half of the boot lid, up to the tail window.
  const lid0 = body.inner(-1.44);
  const lid1 = arches[1][arches[1].length - 1][4];
  b.face('Paint', [lid0, lid1, [0, 0.952, lid1[2]], [0, lid0[1], lid0[2]]], { dir: [0, 1, 0] });

  // The double kidney: a bright frame round upright bars.
  front.pocket(KIDNEY, 0.06);
  front.outline('Steel', KIDNEY, 0.014, 0.022, 0.05);
  for (const [x, y0, y1] of [[0.066, 0.45, 0.68], [0.114, 0.435, 0.69], [0.162, 0.435, 0.69], [0.21, 0.46, 0.69]]) front.shape('Steel', rect(x, y0, x + 0.011, y1), -0.022, 0.012);
  // Slim lamps, each with two bent bars of light, under the same dark brow as the old car's four round ones.
  front.pocket([[0.305, 0.575], [0.62, 0.56], [0.765, 0.585], [0.758, 0.705], [0.305, 0.69]], 0.045);
  for (const [x, w] of [[0.385, 0.165], [0.57, 0.175]]) {
    front.shape('Headlight', [[x, 0.592], [x + w - 0.03, 0.584], [x + w + 0.008, 0.678], [x + w - 0.014, 0.678], [x + w - 0.044, 0.605], [x + 0.01, 0.611]], 0.008, 0.05);
    front.shape('Headlight', [[x + 0.03, 0.64], [x + w - 0.07, 0.638], [x + w - 0.06, 0.664], [x + 0.03, 0.664]], -0.02, 0.022);
  }
  // A wide lower intake, and a tall blade-edged duct at each corner.
  const mouth: Pt[] = [[-0.52, 0.215], [0.52, 0.215], [0.42, 0.365], [-0.42, 0.365]];
  front.pocket(mouth, 0.06);
  for (const y of [0.255, 0.305]) front.shape('Trim', rect(-0.45, y, 0.45, y + 0.016), -0.015, 0.03);
  front.shape('Trim', rect(-0.09, 0.225, 0.09, 0.355), 0.006, 0.05);
  front.pocket([[0.6, 0.215], [0.77, 0.215], [0.775, 0.385], [0.7, 0.385]], 0.05);
  front.shape('Trim', [[0.585, 0.205], [0.61, 0.205], [0.705, 0.392], [0.68, 0.392]], 0.022, 0.05);
  body.splitter([[0, 2.12], [0.74, 2.1], [0.92, 1.97], [0.97, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 1.96], [0.79, 0.14, 1.96], [0.79, 0.18, 1.96], [0, 0.18, 1.96]], { dir: [0, 0, 1] });
  // Two creases run back from the kidneys, with a vent beside each.
  body.onBonnet('Dark', 0.3, 0.46, 1.34, 1.2, 0.008);

  // L-shaped tail lights: a bright foot reaching for the middle, and a second L inside.
  tail.pocket([[0.36, 0.7], [0.795, 0.68], [0.782, 0.855], [0.56, 0.845], [0.36, 0.755]], 0.04);
  tail.shape('Taillight', [[0.385, 0.712], [0.775, 0.697], [0.77, 0.835], [0.715, 0.835], [0.7, 0.742], [0.385, 0.738]], 0.012, 0.05);
  tail.shape('Taillight', [[0.545, 0.76], [0.675, 0.763], [0.688, 0.828], [0.652, 0.828], [0.642, 0.785], [0.575, 0.783]], 0.002, 0.04);
  // Black lower bumper with a cut-cornered tailpipe each side, and an upright reflector above it.
  tail.pocket([[-0.72, 0.335], [0.72, 0.335], [0.76, 0.43], [0.7, 0.525], [0.4, 0.525], [0.34, 0.46], [-0.34, 0.46], [-0.4, 0.525], [-0.7, 0.525], [-0.76, 0.43]], 0.045, 'Trim', 'Trim');
  const pipe: Pt[] = [[0.44, 0.365], [0.68, 0.365], [0.715, 0.425], [0.68, 0.485], [0.41, 0.485]];
  tail.shape('Dark', pipe, -0.012, 0.03);
  tail.outline('Steel', pipe, 0.016, 0.03, 0.07);
  tail.shape('Taillight', rect(0.44, 0.538, 0.7, 0.556), 0.006, 0.02);

  body.skirts(1.96);
  body.cabin(CABIN);
  body.flares(arches, 'Paint', 0.036);
  body.doorLines(0.68, -0.44);
  body.mirrors(0, -0.01);
  // The boot wing: a painted blade on the edge of the boot lid, its ends turned down to the wings, with a black lip.
  body.wing([[-1.76, 1.055, 0.02, 0.76], [-1.86, 1.082, 0.04, 0.78], [-2.07, 1.108, 0.03, 0.78]], 'Paint');
  body.wing([[-2.045, 1.135, 0.055, 0.78], [-2.085, 1.155, 0.065, 0.78]]);
  body.fin([[-1.74, 0.945], [-1.76, 1.06], [-1.86, 1.09], [-2.09, 1.16], [-2.09, 1.06], [-1.96, 0.93]], 0.775, 0.026, 'Paint');
  body.fin([[-1.8, 0.94], [-1.84, 1.05], [-2.0, 1.075], [-1.95, 0.93]], 0.3, 0.022, 'Trim');
  body.diffuser([0.1, 0.22, 0.34], -2.08, 0.62, 0.32);
  body.valance(0.62, 'Trim', -1.94);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.739, 0.062, 0.062], tail: [0.882, 0.088, 0.088] },
    nosePlan: [[0.28, 0], [0.55, 0.045], [0.8, 0.125]],
    noseSide: [[0.775, 0.0], [0.71, -0.01], [0.55, 0.015], [0.41, 0.03], [0.385, -0.025], [0.3, -0.02], [0.17, -0.03]],
    tailPlan: [[0.35, 0], [0.6, 0.025], [0.82, 0.09]],
    tailSide: [[0.935, -0.02], [0.87, 0.025], [0.67, 0.035], [0.6, 0.0], [0.57, -0.045], [0.5, -0.05], [0.34, -0.02]],
    dome: [0.2, 0.3, 0.028],
  };
  return body.build('BmwM3', { kind: 'spokes', count: 5, width: 0.034, size: 0.275, flare: 1.35, mat: 'Gold' }, body.plates(CABIN, -0.72), shape);
}
