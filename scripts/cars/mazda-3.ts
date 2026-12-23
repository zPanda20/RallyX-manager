import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * Modern retro Mazda 3: the round-shouldered hatch of 2004 with its roof
 * spoiler. From the RX-5 come the slim lights that run back over the wings and
 * the tail with a big pipe outside each half of the diffuser; from the RX-6 the
 * wide grille and the tail lights, a ring with streaks of light behind it.
 */
const CABIN: CabinSpec = {
  screenFoot: [0.84, 0.905],
  screenTop: [0.1, 1.385],
  roofTop: [-0.42, 1.42],
  roofEnd: [-1.38, 1.365],
  hatchFoot: [-1.85, 1.0],
  // Two doors, and a small pointed window behind them.
  windows: [
    [[0.61, 0.96], [0.065, 1.33], [-0.35, 1.358], [-0.37, 0.972]],
    [[-0.44, 0.974], [-0.42, 1.36], [-0.96, 1.332], [-1.05, 0.99]],
    [[-1.12, 0.994], [-1.03, 1.328], [-1.16, 1.32], [-1.4, 1.09], [-1.36, 1.01]],
  ],
  width: 0.745,
  lean: 0.33,
  pillar: [[-1.25, 1.3724], [-1.49, 0.985]],
  hatchGlass: [0.84, 0.2, 0.86],
  hatchFrame: 'Paint',
};

/** The outline of the left light: across, and up over the nose. */
const LAMP: Pt[] = [[0.36, 0.628], [0.45, 0.603], [0.72, 0.655], [0.782, 0.71], [0.785, 0.88], [0.735, 0.815], [0.62, 0.745]];

/** Half of the bright blade under the grille, and the whole of it. */
const HALF: Pt[] = [[0.352, 0.222], [0.478, 0.314], [0.572, 0.512], [0.552, 0.51], [0.462, 0.324], [0.346, 0.238]];
const BLADE: Pt[] = [...HALF, ...HALF.map(([x, y]): Pt => [-x, y]).reverse()];

/** A ring of `n` corners. */
const ring = (x: number, y: number, r: number, n = 10): Pt[] => Array.from({ length: n }, (_, k) => [x + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n)]);

export function mazda3(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.69], [1.6, 0.83], [1.32, 0.885], [0.72, 0.91], [0, 0.935], [-0.66, 0.96], [-1.23, 0.995], [-1.8, 1.0]],
      shoulderX: [[1.8, 0.79], [1.32, 0.87], [0.98, 0.865], [0.8, 0.79], [-0.66, 0.79], [-0.88, 0.905], [-1.58, 0.91], [-1.78, 0.84]],
      creaseY: [[1.9, 0.52], [1.0, 0.67], [0.72, 0.69], [-0.66, 0.72], [-1.8, 0.7]],
      creaseX: [[1.8, 0.86], [1.32, 0.95], [1.0, 0.945], [0.78, 0.848], [-0.66, 0.848], [-0.88, 0.965], [-1.58, 0.965], [-1.78, 0.885]],
      innerX: [[1.95, 0.55], [1.32, 0.65], [0.84, 0.725], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.95, 0.7], [1.32, 0.845], [0.86, 0.898], [0.72, 0.913], [0, 0.94], [-0.66, 0.965], [-1.23, 1.0], [-1.8, 1.0]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.98, 1.045], [1.44, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.78, 0.17, 2.05], [0.79, 0.28, 2.05], [0.785, 0.48, 2.035], [0.77, 0.6, 2.01]], [[0, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.96], [0.82, 0.42, -1.97], [0.825, 0.64, -1.97], [0.79, 1.0, -1.93]], [[0, 2], [2, 3]], -1, 0.13);
  const arches = [body.arch(FRONT_Z, 0.41, 0.96), body.arch(REAR_Z, 0.415, 0.975)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.87, 0.17, 1.85], [0.885, 0.28, 1.85], [0.88, 0.53, 1.845], [0.8, 0.765, 1.81], [0.59, 0.75, 1.79]],
    tailCorner: [[0.88, 0.32, -1.84], [0.895, 0.42, -1.845], [0.895, 0.65, -1.85], [0.845, 1.0, -1.83], [0.69, 1.0, -1.785]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.922, 0.99],
  });

  // Slim lights: a dark blade over the edge of the bonnet with one line of light along it.
  body.onNose('Dark', LAMP, 0.004);
  body.onNose('Headlight', [[0.385, 0.632], [0.45, 0.615], [0.71, 0.667], [0.762, 0.715], [0.77, 0.84], [0.745, 0.8], [0.735, 0.735], [0.695, 0.695], [0.455, 0.642]], 0.012);
  // The dark opening under each light, and the big grille with its ends turned up.
  front.pocket([[0.64, 0.485], [0.76, 0.5], [0.752, 0.29], [0.71, 0.31]], 0.05);
  const mouth: Pt[] = [[-0.36, 0.215], [0.36, 0.215], [0.49, 0.31], [0.585, 0.515], [0.55, 0.535], [0.4, 0.49], [0.3, 0.56], [-0.3, 0.56], [-0.4, 0.49], [-0.55, 0.535], [-0.585, 0.515], [-0.49, 0.31]];
  front.pocket(mouth, 0.07);
  for (const y of [0.262, 0.308, 0.354]) front.shape('Trim', rect(-0.4, y, 0.4, y + 0.012), -0.012, 0.04);
  for (const x of [0.06, 0.16, 0.26, 0.36]) front.shape('Trim', rect(x, 0.245, x + 0.012, 0.4), -0.016, 0.04);
  // A bright blade runs under the grille and up to the lights.
  front.shape('Steel', BLADE, 0.006, 0.03);
  front.shape('Trim', rect(-0.115, 0.418, 0.115, 0.552), 0.004, 0.06);

  // Tail lights: a ring at the outside, and two streaks that narrow towards the middle.
  tail.pocket([[0.32, 0.862], [0.55, 0.79], [0.75, 0.782], [0.768, 0.83], [0.755, 0.925], [0.6, 0.938], [0.5, 0.905]], 0.035);
  tail.outline('Taillight', ring(0.682, 0.86, 0.066), 0.02, 0.008, 0.04);
  tail.shape('Taillight', ring(0.682, 0.86, 0.018, 8), -0.005, 0.025);
  tail.shape('Taillight', [[0.37, 0.861], [0.59, 0.812], [0.585, 0.836], [0.39, 0.868]], 0.004, 0.035);
  tail.shape('Taillight', [[0.45, 0.878], [0.585, 0.866], [0.585, 0.89], [0.49, 0.892]], 0.004, 0.035);
  // The black lower half: a big pipe at each end, a red line over it, and the diffuser in two halves.
  tail.pocket([[-0.79, 0.36], [-0.1, 0.36], [0.1, 0.36], [0.79, 0.36], [0.795, 0.5], [0.74, 0.575], [0.46, 0.575], [0.38, 0.5], [-0.38, 0.5], [-0.46, 0.575], [-0.74, 0.575], [-0.795, 0.5]], 0.05, 'Trim', 'Trim');
  tail.shape('Taillight', [[0.5, 0.542], [0.725, 0.542], [0.715, 0.558], [0.51, 0.558]], 0.004, 0.05);
  tail.shape('Dark', rect(0.1, 0.37, 0.4, 0.47), -0.03, 0.012);
  body.pipe(b, 0.625, 0.445, 0.078, -2.07);

  body.splitter([[0, 2.13], [0.72, 2.09], [0.9, 1.96], [0.95, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.78, 0.14, 2.03], [0.78, 0.18, 2.03], [0, 0.18, 2.03]], { dir: [0, 0, 1] });
  body.skirts(2.0);
  body.cabin(CABIN);
  body.roofScoop(-0.02, 1.44, 0.16);
  body.flares(arches, 'Paint', 0.03);
  body.doorLines(0.72, -0.4);
  body.mirrors(0.12, 0);
  // The roof spoiler of the hot one.
  body.wing([[-1.33, 1.395, 0.03, 0.56], [-1.5, 1.405, 0.045, 0.6], [-1.73, 1.4, 0.02, 0.6]], 'Paint2');
  body.fin([[-1.42, 1.34], [-1.46, 1.39], [-1.72, 1.39], [-1.66, 1.2], [-1.58, 1.2]], 0.575, 0.025, 'Paint2');
  body.diffuser([0.13, 0.22, 0.31, 0.4], -2.08, 0.47, 0.34);
  body.valance(0.66, 'Trim', -1.93);
  front.finish();
  tail.finish();
  b.soft = { zone: ([x, y, z]) => Math.abs(x) > 0.55 && y > 0.4 && y < 1 && Math.abs(z) > 0.7, angle: 50 };
  const shape: Shape = {
    badges: { nose: [0.485, 0.15, 0.122], tail: [0.86, 0.165, 0.13] },
    nosePlan: [[0.2, 0], [0.42, 0.03], [0.6, 0.085], [0.9, 0.26]],
    noseSide: [[0.6, 0], [0.56, -0.012], [0.4, 0], [0.17, -0.03]],
    tailPlan: [[0.25, 0], [0.5, 0.025], [0.7, 0.075], [0.9, 0.19]],
    tailSide: [[1.0, -0.03], [0.95, -0.03], [0.76, 0.03], [0.64, -0.045], [0.5, -0.05], [0.34, -0.02]],
    dome: [0.24, 0.36, 0.025],
  };
  return body.build('Mazda3', { kind: 'spokes', count: 5, width: 0.03, twin: 0.045, size: 0.28, mat: 'Rim' }, body.plates(CABIN), shape);
}
