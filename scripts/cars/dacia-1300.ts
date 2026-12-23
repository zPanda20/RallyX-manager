import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode, P } from '../lib/carBuilder';

/**
 * The modern retro Dacia 1300: the old three-box saloon on the Sandero Rally1's
 * wide arches, big wheels and roof scoop, with today's Dacia face (a line of
 * light running into the grille) and arrow tail lights.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.66, 0.9],
  screenTop: [0.12, 1.36],
  roofTop: [-0.42, 1.395],
  roofEnd: [-1.04, 1.365],
  hatchFoot: [-1.5, 0.985],
  windows: [
    [[0.46, 0.955], [0.085, 1.305], [-0.28, 1.33], [-0.29, 0.965]],
    [[-0.35, 0.967], [-0.34, 1.332], [-0.86, 1.315], [-0.99, 0.985]],
  ],
  width: 0.74,
  lean: 0.33,
  pillar: [[-0.94, 1.37], [-1.09, 0.97]],
  hatchGlass: [0.86, 0.13, 0.88],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.3, from: 1.07 },
};

export function dacia1300(): CarNode {
  const body = new CarBody(
    {
      // The waistline runs level, then the boot falls away to the tail.
      shoulderY: [[1.95, 0.755], [1.32, 0.86], [0.72, 0.895], [0, 0.925], [-0.66, 0.945], [-1.23, 0.965], [-1.6, 0.94], [-1.8, 0.905]],
      shoulderX: [[1.8, 0.82], [1.32, 0.87], [1.02, 0.865], [0.8, 0.785], [-0.66, 0.785], [-0.9, 0.9], [-1.58, 0.905], [-1.78, 0.84]],
      creaseY: [[1.9, 0.56], [1.0, 0.68], [0.72, 0.7], [-0.66, 0.72], [-1.8, 0.66]],
      creaseX: [[1.8, 0.88], [1.32, 0.95], [1.0, 0.945], [0.78, 0.845], [-0.66, 0.845], [-0.9, 0.965], [-1.58, 0.965], [-1.78, 0.885]],
      innerX: [[1.95, 0.6], [1.32, 0.66], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.71], [-1.8, 0.68]],
      innerY: [[1.95, 0.76], [1.32, 0.83], [0.86, 0.885], [0.72, 0.9], [0, 0.93], [-0.66, 0.95], [-1.23, 0.985], [-1.5, 0.985], [-1.8, 0.925]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.96, 1.045], [1.42, 1.57]],
  );
  const { b } = body;
  // The nose leans forward at the top, as on the old car.
  const front = body.end([[0.78, 0.17, 2.0], [0.79, 0.28, 2.01], [0.795, 0.54, 2.01], [0.775, 0.75, 2.0]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.98], [0.82, 0.42, -1.99], [0.825, 0.6, -1.99], [0.79, 0.905, -1.97]], [[0, 2], [2, 3]], -1, 0.07);
  const arches = [body.arch(FRONT_Z, 0.41, 0.965), body.arch(REAR_Z, 0.415, 0.98)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.875, 0.17, 1.85], [0.89, 0.28, 1.85], [0.89, 0.55, 1.85], [0.835, 0.765, 1.83], body.inner(1.76)],
    tailCorner: [[0.88, 0.32, -1.85], [0.895, 0.42, -1.85], [0.895, 0.61, -1.855], [0.84, 0.91, -1.85], [0.68, 0.92, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.91, 0.8],
  });
  // The front half of the boot lid, up to the tail window.
  const [lid0, lid1] = [body.inner(-1.42), body.inner(-1.66)];
  const middle = (p: P): P => [0, p[1], p[2]];
  b.face('Paint', [lid0, lid1, middle(lid1), middle(lid0)], { dir: [0, 1, 0] });

  // The black band of the old grille, with a line of light from the arrow lamps to the logo.
  front.pocket([[-0.765, 0.565], [0.765, 0.565], [0.752, 0.72], [-0.752, 0.72]], 0.045);
  front.shape('Headlight', rect(0.36, 0.634, 0.605, 0.651), 0.004, 0.045);
  front.shape('Headlight', [[0.585, 0.634], [0.61, 0.634], [0.745, 0.578], [0.75, 0.604], [0.625, 0.6425], [0.742, 0.683], [0.735, 0.71], [0.61, 0.651], [0.585, 0.651]], 0.008, 0.05);
  for (const y of [0.612, 0.655]) for (const x of [0.15, 0.215, 0.28]) front.shape('Headlight', rect(x, y, x + 0.045, y + 0.018), -0.008, 0.03);
  for (const y of [0.585, 0.69]) front.shape('Trim', rect(-0.56, y, 0.56, y + 0.012), -0.012, 0.03);
  // The bumper: a wide mouth with bars, and a red fog lamp in each corner, as on the rally car.
  const mouth: Pt[] = [[-0.56, 0.245], [0.56, 0.245], [0.47, 0.44], [-0.47, 0.44]];
  front.pocket(mouth, 0.06);
  front.outline('Trim', mouth, 0.013, 0.01, 0.03);
  for (const y of [0.28, 0.325, 0.37]) front.shape('Trim', rect(-0.49, y, 0.49, y + 0.018), -0.018, 0.03);
  for (const x of [0.12, 0.26, 0.4]) front.shape('Trim', rect(x, 0.26, x + 0.014, 0.425), -0.022, 0.03);
  front.shape('Trim', rect(-0.21, 0.415, 0.21, 0.5), 0.016, 0.05);
  front.pocket([[0.62, 0.26], [0.765, 0.27], [0.77, 0.47], [0.545, 0.47]], 0.05);
  front.shape('Accent', [[0.615, 0.375], [0.655, 0.35], [0.755, 0.35], [0.755, 0.4], [0.655, 0.4]], -0.012, 0.03);
  body.splitter([[0, 2.12], [0.74, 2.1], [0.92, 1.97], [0.97, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 1.99], [0.78, 0.14, 1.99], [0.78, 0.18, 1.99], [0, 0.18, 1.99]], { dir: [0, 0, 1] });
  body.fin([[2.06, 0.13], [1.97, 0.3], [1.76, 0.34], [1.74, 0.13]], 0.935, 0.018, 'Accent');
  for (const y of [0.33, 0.44]) b.hexa('Trim', [[0.8, y, 1.93], [0.96, y - 0.03, 1.89], [0.96, y - 0.012, 1.89], [0.8, y + 0.02, 1.93], [0.86, y + 0.05, 1.77], [0.965, y + 0.035, 1.77], [0.965, y + 0.053, 1.77], [0.86, y + 0.07, 1.77]]);
  body.onBonnet('Dark', 0.24, 0.42, 1.36, 1.2, 0.008);

  // Arrow tail lights: a dark point towards the middle, a line and two chevrons of light.
  tail.pocket([[0.385, 0.755], [0.5, 0.675], [0.79, 0.675], [0.775, 0.845], [0.5, 0.845]], 0.035);
  tail.shape('Taillight', rect(0.42, 0.749, 0.765, 0.765), 0.0, 0.03);
  for (const x of [0.485, 0.6]) tail.shape('Taillight', [[x, 0.757], [x + 0.105, 0.69], [x + 0.145, 0.69], [x + 0.042, 0.757], [x + 0.135, 0.83], [x + 0.095, 0.83]], 0.01, 0.045);
  // A black bumper over a slatted opening with the plate in it.
  tail.pocket([[-0.66, 0.36], [0.66, 0.36], [0.6, 0.5], [-0.6, 0.5]], 0.05);
  for (const y of [0.4, 0.45]) tail.shape('Trim', rect(-0.61, y, 0.61, y + 0.014), -0.01, 0.03);
  tail.shape('Trim', rect(-0.8, 0.525, 0.8, 0.565), 0.03, 0.06);
  tail.shape('Trim', rect(-0.19, 0.38, 0.19, 0.485), 0.012, 0.05);
  body.pipe(body.whole, 0.4, 0.43, 0.07, -2.12);

  body.skirts(1.98);
  body.cabin(CABIN);
  // The slots in the pillar behind the rear doors.
  const side = (z: number, y: number, out: number): P => [CABIN.width - CABIN.lean * (y - CABIN.screenFoot[1]) + out, y, z];
  for (const dz of [0, 0.045]) {
    const at = (y: number, w: number, out: number) => side(-1.035 - dz - w + (y - 1.04) * 0.36, y, out);
    b.hexa('Dark', [at(1.04, 0, -0.01), at(1.04, 0.022, -0.01), at(1.04, 0.022, 0.006), at(1.04, 0, 0.006), at(1.28, 0, -0.01), at(1.28, 0.022, -0.01), at(1.28, 0.022, 0.006), at(1.28, 0, 0.006)]);
  }
  body.roofScoop(-0.02, 1.415, 0.2, 0, 'Trim');
  body.flares(arches, 'Paint', 0.032);
  // Slots that feed air to the rear brakes.
  for (const t of [0.06, 0.32]) body.onSide('Dark', -0.71, -0.88, t, t + 0.16, 0.012);
  body.doorLines(0.67, -0.32);
  body.mirrors(-0.03, -0.01);
  // A saloon gets a boot spoiler, not a wing: a painted lip that kicks up, with a black edge.
  body.wing([[-1.74, 0.94, 0.03, 0.72], [-1.9, 0.955, 0.07, 0.74], [-2.06, 1.035, 0.035, 0.74]], 'Paint');
  body.wing([[-2.05, 1.05, 0.05, 0.74], [-2.075, 1.065, 0.065, 0.74]]);
  for (const x of [0.725]) body.fin([[-1.72, 0.93], [-1.9, 0.99], [-2.08, 1.075], [-2.08, 0.97], [-1.95, 0.88]], x, 0.022);
  body.diffuser([0.16, 0.36, 0.56], -2.08, 0.62, 0.32);
  body.valance(0.62, 'Paint', -1.94);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.6425, 0.2, 0.071], tail: [0.866, 0.165, 0.0585] },
    nosePlan: [[0.3, 0], [0.6, 0.03], [0.8, 0.1]],
    noseSide: [[0.74, -0.02], [0.72, 0.0], [0.56, 0.02], [0.52, -0.035], [0.44, -0.03], [0.3, -0.02], [0.17, -0.03]],
    tailPlan: [[0.35, 0], [0.6, 0.025], [0.82, 0.09]],
    tailSide: [[0.905, 0.0], [0.86, 0.03], [0.66, 0.035], [0.59, 0.01], [0.56, -0.045], [0.5, -0.05], [0.34, -0.02]],
    dome: [0.2, 0.3, 0.026],
  };
  return body.build('Dacia1300', { kind: 'spokes', count: 12, width: 0.014, size: 0.275, stripe: true, mat: 'Steel' }, body.plates(CABIN, -0.72), shape);
}
