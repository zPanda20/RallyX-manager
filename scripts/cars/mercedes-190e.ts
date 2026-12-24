import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Mercedes 190 E Evo II: the square saloon of 1990 with its
 * box arches and huge boot wing, wearing the new saloon's framed grille and
 * star headlights, and an AMG's slim tail lights and paired square tailpipes.
 */
const CABIN: CabinSpec = {
  screenFoot: [0.7, 0.905],
  screenTop: [0.13, 1.365],
  roofTop: [-0.4, 1.4],
  roofEnd: [-1.05, 1.365],
  hatchFoot: [-1.5, 0.995],
  // Four doors, and a thick pillar behind them.
  windows: [
    [[0.49, 0.955], [0.1, 1.315], [-0.33, 1.34], [-0.34, 0.966]],
    [[-0.4, 0.968], [-0.39, 1.342], [-0.84, 1.326], [-1.0, 1.08], [-0.98, 0.985]],
  ],
  width: 0.745,
  lean: 0.33,
  pillar: [[-0.92, 1.372], [-1.12, 0.975]],
  hatchGlass: [0.87, 0.12, 0.9],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.26, from: 1.07 },
};

/** The grille: widest above its middle, narrow at the foot, with cut corners. */
const GRILLE: Pt[] = [[-0.29, 0.3], [0.29, 0.3], [0.36, 0.335], [0.49, 0.555], [0.475, 0.635], [0.41, 0.668], [-0.41, 0.668], [-0.475, 0.635], [-0.49, 0.555], [-0.36, 0.335]];

/** A three-pointed star with a point up, or turned by `a`. */
const star = (x: number, y: number, r: number, thin = 0.2, a = 0): Pt[] =>
  Array.from({ length: 6 }, (_, k) => {
    const l = k % 2 ? r * thin : r;
    const t = a + Math.PI / 2 + (k * Math.PI) / 3;
    return [x + l * Math.cos(t), y + l * Math.sin(t)];
  });

/** A ring of `n` corners. */
const ring = (x: number, y: number, r: number, n = 12): Pt[] => Array.from({ length: n }, (_, k) => [x + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n)]);

export function mercedes190e(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.755], [1.6, 0.835], [1.32, 0.87], [0.72, 0.9], [0, 0.925], [-0.66, 0.945], [-1.23, 0.98], [-1.8, 0.965]],
      shoulderX: [[1.8, 0.81], [1.32, 0.885], [0.98, 0.88], [0.8, 0.79], [-0.66, 0.79], [-0.86, 0.91], [-1.6, 0.915], [-1.78, 0.845]],
      creaseY: [[1.9, 0.58], [1.0, 0.69], [0.72, 0.7], [-0.66, 0.72], [-1.8, 0.7]],
      creaseX: [[1.8, 0.87], [1.32, 0.96], [1.0, 0.955], [0.78, 0.848], [-0.66, 0.848], [-0.86, 0.968], [-1.6, 0.968], [-1.78, 0.888]],
      innerX: [[1.95, 0.6], [1.32, 0.66], [0.72, 0.725], [-0.66, 0.73], [-1.23, 0.715], [-1.8, 0.685]],
      innerY: [[1.95, 0.765], [1.32, 0.85], [0.86, 0.89], [0.72, 0.905], [0, 0.93], [-0.66, 0.95], [-1.23, 0.995], [-1.8, 0.978]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.97, 1.045], [1.425, 1.57]],
  );
  const { b } = body;
  // An upright nose; the lamps run over its top edge into the bonnet.
  const front = body.end([[0.79, 0.17, 2.03], [0.8, 0.28, 2.04], [0.795, 0.48, 2.035], [0.78, 0.69, 2.02]], [[0, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.98], [0.82, 0.42, -1.99], [0.825, 0.62, -1.99], [0.79, 0.965, -1.97]], [[0, 2], [2, 3]], -1, 0.13);
  const arches = [body.arch(FRONT_Z, 0.41, 0.97), body.arch(REAR_Z, 0.415, 0.98)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.88, 0.17, 1.85], [0.895, 0.28, 1.85], [0.89, 0.5, 1.85], [0.825, 0.79, 1.82], body.inner(1.78)],
    tailCorner: [[0.88, 0.32, -1.85], [0.895, 0.42, -1.85], [0.895, 0.63, -1.855], [0.845, 0.965, -1.85], [0.685, 0.975, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.917, 0.84],
  });
  // The front half of the boot lid, up to the tail window.
  const lid0 = body.inner(-1.4);
  const lid1 = arches[1][arches[1].length - 1][4];
  b.face('Paint', [lid0, lid1, [0, lid1[1], lid1[2]], [0, lid0[1], lid0[2]]], { dir: [0, 1, 0] });

  // The big grille in its bright frame: a blade each side of the star, and rows of small marks.
  front.pocket(GRILLE, 0.06);
  front.outline('Steel', GRILLE, 0.02, 0.018, 0.05);
  front.shape('Steel', [[0.14, 0.505], [0.44, 0.512], [0.44, 0.524], [0.14, 0.524]], -0.006, 0.03);
  for (const [y, n] of [[0.36, 3], [0.42, 4], [0.565, 5], [0.612, 5]]) for (let k = 0; k < n; k++) front.shape('Steel', [[0.05 + k * 0.085, y - 0.014], [0.064 + k * 0.085, y], [0.05 + k * 0.085, y + 0.014], [0.036 + k * 0.085, y]], -0.03, 0.004);
  front.shape('Dark', ring(0, 0.5, 0.13), 0.004, 0.05);
  // Star headlights under a bright brow.
  body.onNose('Dark', [[0.53, 0.575], [0.765, 0.565], [0.785, 0.62], [0.785, 0.79], [0.7, 0.765], [0.515, 0.672]], 0.004);
  body.onNose('Headlight', [[0.53, 0.658], [0.712, 0.742], [0.772, 0.758], [0.772, 0.774], [0.704, 0.756], [0.526, 0.67]], 0.012);
  body.onNose('Headlight', star(0.685, 0.64, 0.062, 0.3), 0.012);
  body.onNose('Headlight', rect(0.567, 0.6, 0.612, 0.638), 0.012);
  // A bright ring round the duct at each corner, and a slim mouth between them.
  const duct: Pt[] = [[0.5, 0.35], [0.61, 0.23], [0.755, 0.225], [0.77, 0.27], [0.768, 0.42], [0.72, 0.452], [0.6, 0.44]];
  front.pocket(duct, 0.05);
  front.outline('Steel', duct, 0.013, 0.014, 0.04);
  for (const y of [0.29, 0.335, 0.38]) front.shape('Trim', rect(0.585, y, 0.75, y + 0.014), -0.014, 0.03);
  front.pocket([[-0.44, 0.205], [0.44, 0.205], [0.4, 0.268], [-0.4, 0.268]], 0.05);
  for (const x of [0.08, 0.2, 0.32]) front.shape('Trim', rect(x, 0.208, x + 0.012, 0.264), -0.012, 0.03);
  // The Evo II's deep, wide splitter.
  body.splitter([[0, 2.15], [0.76, 2.13], [0.93, 1.99], [0.98, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.01], [0.79, 0.14, 2.01], [0.79, 0.18, 2.01], [0, 0.18, 2.01]], { dir: [0, 0, 1] });

  // Slim tail lights that taper towards the badge, with a bright line inside.
  tail.pocket([[0.2, 0.786], [0.48, 0.744], [0.79, 0.742], [0.782, 0.832], [0.6, 0.84], [0.23, 0.812]], 0.035);
  tail.outline('Taillight', [[0.24, 0.788], [0.485, 0.753], [0.776, 0.751], [0.77, 0.822], [0.6, 0.829], [0.25, 0.805]], 0.014, 0.008, 0.04);
  for (const x of [0.52, 0.58, 0.64, 0.7]) tail.shape('Taillight', rect(x, 0.778, x + 0.036, 0.8), -0.012, 0.02);
  // Black lower bumper, and a pair of square tailpipes in one dark frame each side.
  tail.pocket([[-0.78, 0.335], [0.78, 0.335], [0.79, 0.43], [0.74, 0.525], [0.36, 0.525], [0.29, 0.46], [-0.29, 0.46], [-0.36, 0.525], [-0.74, 0.525], [-0.79, 0.43]], 0.045, 'Trim', 'Trim');
  for (const x of [0.4, 0.565]) {
    const pipe: Pt[] = [[x + 0.012, 0.37], [x + 0.13, 0.37], [x + 0.145, 0.39], [x + 0.138, 0.475], [x + 0.122, 0.49], [x + 0.02, 0.49], [x, 0.47], [x, 0.385]];
    tail.shape('Dark', pipe, 0.02, 0.06);
    tail.outline('Steel', pipe, 0.015, 0.06, 0.1);
  }

  body.skirts(1.98);
  body.cabin(CABIN);
  body.flares(arches, 'Paint', 0.038);
  body.doorLines(0.68, -0.37);
  body.onSide('Trim', -0.62, -0.74, 0.5, 0.68, 0.018);
  body.mirrors(0.02, -0.01);
  // The Evo II's wing: broad painted ends that rise from the corners of the boot, a wide blade, and a lip that stands up behind it.
  body.fin([[-1.64, 0.955], [-1.8, 1.22], [-1.77, 1.29], [-2.13, 1.335], [-2.13, 1.23], [-2.02, 1.12], [-1.96, 0.95]], 0.735, 0.045, 'Paint');
  body.wing([[-1.76, 1.265, 0.018, 0.737], [-1.88, 1.288, 0.045, 0.737], [-2.1, 1.3, 0.03, 0.737]], 'Paint2');
  body.wing([[-2.07, 1.32, 0.03, 0.737], [-2.13, 1.375, 0.03, 0.737]]);
  body.wing([[-1.84, 0.985, 0.03, 0.72], [-1.99, 1.025, 0.03, 0.72]], 'Paint');
  body.diffuser([0.09, 0.2], -2.08, 0.36, 0.32);
  body.valance(0.36, 'Trim', -1.94);
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.5, 0.215, 0.215], tail: [0.885, 0.125, 0.125] },
    nosePlan: [[0.3, 0], [0.56, 0.035], [0.7, 0.08], [0.9, 0.18]],
    noseSide: [[0.69, 0], [0.62, 0.0], [0.45, 0.01], [0.3, -0.01], [0.17, -0.03]],
    tailPlan: [[0.35, 0], [0.6, 0.025], [0.82, 0.09]],
    tailSide: [[0.965, -0.02], [0.9, 0.02], [0.68, 0.035], [0.62, -0.02], [0.57, -0.045], [0.34, -0.02]],
    dome: [0.24, 0.36, 0.022],
  };
  return body.build('Mercedes190E', { kind: 'spokes', count: 6, width: 0.036, size: 0.28, flare: 1.15, mat: 'Rim' }, body.plates(CABIN, -0.7), shape);
}
