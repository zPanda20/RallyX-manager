import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode, P } from '../lib/carBuilder';

/**
 * The modern retro Cupra Ibiza: the 90s Kit Car hatch on its big white
 * six-spokes, with the sharp nose and pointed lamps of today's Cupras and the
 * concept's rear: a wing between tall side plates, with the brake light and the
 * lit logo running through it.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.76, 0.9],
  screenTop: [0.06, 1.37],
  roofTop: [-0.48, 1.405],
  roofEnd: [-1.38, 1.36],
  hatchFoot: [-1.87, 0.99],
  windows: [
    [[0.53, 0.955], [0.03, 1.315], [-0.42, 1.345], [-0.43, 0.975]],
    [[-0.51, 0.977], [-0.5, 1.347], [-1.14, 1.32], [-1.38, 1.06], [-1.34, 1.005]],
  ],
  width: 0.745,
  lean: 0.33,
  pillar: [[-1.23, 1.3675], [-1.47, 0.98]],
  hatchGlass: [0.86, 0.17, 0.86],
  hatchFrame: 'Trim',
};

/** One half of the Cupra logo, traced from Luke's: [x, y] from its middle, for a logo one unit wide. */
const LOGO: Pt[] = [
  [0, 0.207], [0.498, 0.374], [0.324, 0.109], [0.248, 0.135], [0.291, 0.217], [0.135, 0.141],
  [0.252, 0.109], [0.276, 0.033], [0.026, -0.38], [0.017, -0.293], [0.107, 0.011], [0, 0.076],
];

export function cupraIbiza(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.92, 0.7], [1.32, 0.88], [0.72, 0.9], [0, 0.935], [-0.66, 0.96], [-1.23, 0.99], [-1.8, 0.99]],
      shoulderX: [[1.8, 0.79], [1.32, 0.865], [0.98, 0.86], [0.8, 0.785], [-0.66, 0.785], [-0.9, 0.91], [-1.58, 0.915], [-1.78, 0.84]],
      creaseY: [[1.9, 0.5], [1.0, 0.65], [0.72, 0.69], [-0.66, 0.72], [-1.8, 0.66]],
      creaseX: [[1.8, 0.86], [1.32, 0.945], [1.0, 0.94], [0.78, 0.845], [-0.66, 0.845], [-0.9, 0.96], [-1.58, 0.96], [-1.78, 0.88]],
      innerX: [[1.92, 0.56], [1.32, 0.65], [0.72, 0.725], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.92, 0.715], [1.32, 0.835], [0.86, 0.89], [0.72, 0.905], [0, 0.94], [-0.66, 0.965], [-1.8, 0.99]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.98, 1.045], [1.43, 1.57]],
  );
  const { b } = body;
  // A low, pointed nose that leans back.
  const front = body.end([[0.77, 0.17, 2.05], [0.78, 0.28, 2.05], [0.775, 0.55, 2.02], [0.73, 0.715, 1.93]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.96], [0.82, 0.42, -1.965], [0.825, 0.62, -1.965], [0.79, 0.99, -1.93]], [[0, 2], [2, 3]], -1, 0.11);
  const arches = [body.arch(FRONT_Z, 0.41, 0.95), body.arch(REAR_Z, 0.415, 0.965)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.865, 0.17, 1.85], [0.88, 0.28, 1.85], [0.875, 0.56, 1.84], [0.8, 0.745, 1.79], body.inner(1.74)],
    tailCorner: [[0.875, 0.32, -1.83], [0.89, 0.42, -1.835], [0.89, 0.63, -1.84], [0.84, 0.99, -1.825], [0.69, 0.99, -1.785]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.915, 0.91],
  });

  // Pointed lamps: a line of light sweeps out from the tip and closes into a bright triangle.
  front.pocket([[0.36, 0.575], [0.4, 0.562], [0.75, 0.562], [0.725, 0.69], [0.68, 0.682]], 0.05);
  front.shape('Headlight', [[0.385, 0.583], [0.4, 0.577], [0.7, 0.672], [0.695, 0.684]], 0.006, 0.05);
  front.outline('Headlight', [[0.525, 0.6], [0.735, 0.572], [0.715, 0.684]], 0.012, 0.01, 0.05);
  front.shape('Headlight', [[0.61, 0.6], [0.705, 0.588], [0.695, 0.64]], -0.022, 0.025);
  // The wide six-cornered grille with upright bars; the bumper folds in under it.
  const grille: Pt[] = [[-0.4, 0.3], [0.4, 0.3], [0.56, 0.385], [0.34, 0.53], [-0.34, 0.53], [-0.56, 0.385]];
  front.pocket(grille, 0.065);
  front.outline('Trim', grille, 0.016, 0.014, 0.03);
  for (const x of [0.035, 0.105, 0.175, 0.245, 0.315]) front.shape('Trim', [[x, 0.31], [x + 0.022, 0.31], [x + 0.022, 0.52], [x, 0.52]], -0.012, 0.05);
  front.pocket([[0.46, 0.215], [0.6, 0.215], [0.615, 0.37]], 0.045);
  front.pocket([[-0.38, 0.205], [0.38, 0.205], [0.4, 0.262], [-0.4, 0.262]], 0.05);
  front.pocket([[0.7, 0.235], [0.765, 0.25], [0.765, 0.53], [0.66, 0.5]], 0.05);
  body.splitter([[0, 2.13], [0.7, 2.08], [0.86, 1.95], [0.9, 1.76], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.77, 0.14, 2.03], [0.77, 0.18, 2.03], [0, 0.18, 2.03]], { dir: [0, 0, 1] });
  // The vent in the middle of the bonnet, with creases running down from it to the nose.
  body.onBonnet('Dark', 0, 0.2, 1.3, 1.16, 0.036);
  body.onBonnet('Paint', 0, 0.22, 1.19, 1.12, 0.058);

  // The brake light runs right across the tail and swells at both ends.
  tail.pocket([[-0.77, 0.845], [0.77, 0.845], [0.762, 0.95], [-0.762, 0.95]], 0.035);
  tail.shape('Taillight', [[0.085, 0.892], [0.52, 0.892], [0.6, 0.86], [0.75, 0.86], [0.744, 0.936], [0.64, 0.936], [0.57, 0.908], [0.085, 0.908]], 0.008, 0.04);
  tail.shape('Trim', [[0.62, 0.89], [0.725, 0.89], [0.722, 0.906], [0.635, 0.906]], 0.012, 0.02);
  tail.shape('Taillight', LOGO.map(([x, y]): Pt => [x * 0.142 + 0.0012, y * 0.142 + 0.898]), 0.004, 0.014);
  // A chunky black bumper with a tow hook, and two pipes a side.
  tail.pocket([[-0.7, 0.35], [0.7, 0.35], [0.74, 0.47], [0.56, 0.565], [-0.56, 0.565], [-0.74, 0.47]], 0.045, 'Trim', 'Trim');
  tail.shape('Trim', [[-0.36, 0.36], [0.36, 0.36], [0.31, 0.53], [-0.31, 0.53]], 0.012, 0.06);
  tail.shape('Dark', rect(-0.24, 0.42, 0.24, 0.5), 0.016, 0.01);
  tail.outline('Gold', [[-0.035, 0.36], [0.035, 0.36], [0.035, 0.415], [-0.035, 0.415]], 0.014, 0.05, 0.05);
  body.pipe(b, 0.45, 0.42, 0.052, -2.07);
  body.pipe(b, 0.575, 0.42, 0.052, -2.05);

  body.skirts(2.0);
  body.cabin(CABIN);
  body.roofScoop(-0.02, 1.425, 0.17, 0, 'Paint2');
  body.flares(arches, 'Paint', 0.022);
  body.doorLines(0.68, -0.46);
  body.mirrors(0.05, -0.005);
  // The concept's wing, kept below the roof: slim plates on the tailgate's corners with the blade
  // between them, slats behind their front edge, and the brake light carried up their back edge.
  const plate: Pt[] = [[-1.62, 1.2], [-1.74, 1.275], [-2.02, 1.32], [-2.035, 1.275], [-1.97, 0.97], [-1.82, 0.97]];
  body.fin(plate, 0.735, 0.024, 'Paint');
  for (const k of [0, 1, 2]) {
    const y = 1.035 + k * 0.045;
    const z = -1.81 + k * 0.045;
    body.fin([[z, y], [z - 0.1, y], [z - 0.1, y + 0.018], [z + 0.016, y + 0.018]], 0.728, 0.038, 'Dark');
  }
  const edge = (y: number): number => -2.035 + ((1.275 - y) / 0.305) * 0.065;
  const glow = (y: number, z: number): P[] => [[0.729, y, z + 0.004], [0.765, y, z + 0.004], [0.765, y, z - 0.008], [0.729, y, z - 0.008]];
  body.aero.hexa('Taillight', [...glow(0.985, edge(0.985)), ...glow(1.275, edge(1.275))]);
  body.wing([[-1.78, 1.25, 0.016, 0.74], [-1.87, 1.262, 0.032, 0.74], [-2.01, 1.295, 0.016, 0.74]]);
  body.diffuser([0.14, 0.34, 0.54], -2.06, 0.62, 0.32);
  body.valance(0.62, 'Trim', -1.92);
  front.finish();
  tail.finish();
  // The corners round the wheels are one smooth curve instead of facets.
  b.soft = { zone: ([x, y, z]) => Math.abs(x) > 0.55 && y > 0.4 && y < 1 && Math.abs(z) > 0.7, angle: 60 };
  const shape: Shape = {
    badges: { nose: [0.632, 0.145, 0.115] },
    nosePlan: [[0.14, 0], [0.36, 0.035], [0.56, 0.1], [0.9, 0.26]],
    noseSide: [[0.7, 0], [0.56, -0.01], [0.53, 0.035], [0.385, 0.0], [0.3, 0.03], [0.265, -0.02], [0.17, -0.03]],
    // A lip over the light band, a tailgate that tucks in, and a bumper that stands well out.
    tailPlan: [[0.25, 0], [0.5, 0.03], [0.68, 0.085], [0.9, 0.21]],
    tailSide: [[0.99, -0.07], [0.962, -0.075], [0.945, -0.015], [0.845, 0.02], [0.815, -0.01], [0.66, 0.085], [0.6, -0.06], [0.565, -0.085], [0.45, -0.085], [0.34, -0.02]],
    ledgeFade: [0.68, 0.79],
    plainFrom: 0.725,
    dome: [0.2, 0.37, 0.036],
  };
  return body.build('CupraIbiza', { kind: 'spokes', count: 6, width: 0.027, size: 0.275, flare: 1.1, mat: 'Rim' }, body.plates(CABIN), shape);
}
