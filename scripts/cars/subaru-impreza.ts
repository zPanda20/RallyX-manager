import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Shape, type Pt } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The Subaru Impreza: the five-door hatch body with the new WRX's grille and
 * hooked lights, a bonnet scoop, gold wheels and a two-deck rally wing.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.8, 0.93],
  screenTop: [0.02, 1.42],
  roofTop: [-0.5, 1.45],
  roofEnd: [-1.42, 1.4],
  hatchFoot: [-1.86, 1.015],
  windows: [
    [[0.54, 0.995], [-0.01, 1.36], [-0.27, 1.38], [-0.29, 1.005]],
    [[-0.35, 1.007], [-0.33, 1.385], [-0.88, 1.37], [-0.93, 1.02]],
    [[-0.99, 1.025], [-0.94, 1.362], [-1.1, 1.345], [-1.36, 1.1], [-1.33, 1.045]],
  ],
  width: 0.75,
  lean: 0.32,
  pillar: [[-1.2, 1.412], [-1.49, 0.995]],
  hatchGlass: [0.88, 0.16, 0.86],
  hatchFrame: 'Paint',
};

export function subaruImpreza(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.93, 0.72], [1.32, 0.9], [0.72, 0.935], [0, 0.965], [-0.66, 0.99], [-1.23, 1.03], [-1.8, 1.02]],
      shoulderX: [[1.8, 0.79], [1.32, 0.865], [0.72, 0.8], [0, 0.79], [-0.66, 0.805], [-1.23, 0.895], [-1.78, 0.84]],
      creaseY: [[1.9, 0.5], [1.0, 0.65], [0.72, 0.7], [-0.66, 0.72], [-1.8, 0.66]],
      creaseX: [[1.8, 0.865], [1.32, 0.93], [0.72, 0.845], [-0.66, 0.845], [-1.23, 0.945], [-1.78, 0.875]],
      innerX: [[1.93, 0.56], [1.32, 0.66], [0.72, 0.725], [-0.66, 0.735], [-1.23, 0.72], [-1.78, 0.68]],
      innerY: [[1.93, 0.725], [1.32, 0.855], [0.9, 0.92], [0.72, 0.94], [0, 0.97], [-0.66, 0.995], [-1.78, 1.02]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.99, 1.045], [1.49, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.76, 0.17, 2.02], [0.77, 0.28, 2.01], [0.76, 0.5, 1.98], [0.72, 0.72, 1.94]], [[0, 3]], 1);
  const tail = body.end([[0.8, 0.32, -1.97], [0.81, 0.42, -1.98], [0.81, 0.62, -1.97], [0.76, 1.02, -1.92]], [[0, 3]], -1);
  const arches = [body.arch(FRONT_Z, 0.4, 0.94), body.arch(REAR_Z, 0.41, 0.955)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.86, 0.17, 1.84], [0.875, 0.28, 1.84], [0.87, 0.51, 1.84], [0.8, 0.75, 1.79], body.inner(1.75)],
    tailCorner: [[0.87, 0.32, -1.83], [0.885, 0.42, -1.84], [0.88, 0.64, -1.84], [0.825, 1.02, -1.82], [0.68, 1.02, -1.78]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.942, 0.95],
    // The WRX's black lips round the wheels.
    mat: (z, row) => (row === 0 && Math.abs(z) > 0.8 && z < 1.77 && z > -1.68 ? 'Trim' : 'Paint'),
  });

  // Six-sided grille with a bright frame and a bar through the badge.
  const grille: Pt[] = [[-0.22, 0.44], [0.22, 0.44], [0.375, 0.56], [0.32, 0.665], [-0.32, 0.665], [-0.375, 0.56]];
  front.pocket(grille, 0.055);
  front.outline('Steel', grille, 0.016, 0.01, 0.025);
  front.shape('Steel', [[-0.35, 0.55], [0.35, 0.55], [0.335, 0.58], [-0.335, 0.58]], -0.005, 0.03);
  for (const y of [0.485, 0.615]) front.shape('Trim', rect(-0.25, y, 0.25, y + 0.016), -0.015, 0.03);
  // Lights with a hook of light at the outer end.
  front.pocket([[0.43, 0.575], [0.73, 0.555], [0.715, 0.69], [0.46, 0.655]], 0.045);
  front.shape('Headlight', [[0.5, 0.572], [0.722, 0.565], [0.71, 0.68], [0.52, 0.655], [0.52, 0.635], [0.675, 0.652], [0.685, 0.592], [0.5, 0.594]], 0.004, 0.04);
  front.shape('Headlight', rect(0.56, 0.605, 0.63, 0.635), -0.01, 0.025);
  // Lower mouth, and a big black corner duct at each side.
  front.pocket([[-0.4, 0.21], [0.4, 0.21], [0.33, 0.35], [-0.33, 0.35]], 0.06);
  const duct: Pt[] = [[0.5, 0.22], [0.745, 0.24], [0.745, 0.5], [0.64, 0.5], [0.61, 0.4], [0.5, 0.31]];
  front.pocket(duct, 0.05);
  front.outline('Trim', duct, 0.02, 0.012, 0.03);
  // The bonnet scoop and vents.
  b.hexa('Paint2', [[0, 0.88, 1.16], [0.25, 0.87, 1.16], [0.22, 0.98, 1.12], [0, 0.98, 1.12], [0, 0.91, 0.9], [0.22, 0.91, 0.9], [0.2, 0.96, 0.9], [0, 0.96, 0.9]]);
  b.face('Dark', [[0, 0.898, 1.163], [0.215, 0.898, 1.163], [0.195, 0.965, 1.132], [0, 0.965, 1.132]], { dir: [0, 0, 1] });
  body.onBonnet('Dark', 0.44, 0.6, 1.2, 0.98, 0.007);

  // Tail lights: a C that opens to the middle.
  const lamp: Pt[] = [[0.46, 0.8], [0.755, 0.75], [0.74, 0.96], [0.56, 0.95]];
  tail.pocket(lamp, 0.03);
  tail.shape('Taillight', [[0.53, 0.803], [0.742, 0.768], [0.73, 0.945], [0.58, 0.937], [0.572, 0.905], [0.692, 0.91], [0.7, 0.815], [0.55, 0.838]], 0.006, 0.035);
  tail.shape('Taillight', rect(0.6, 0.86, 0.665, 0.88), -0.004, 0.02);
  // A tall black vent at each corner, and two pairs of pipes.
  const vent: Pt[] = [[0.67, 0.36], [0.785, 0.36], [0.785, 0.61], [0.735, 0.61]];
  tail.pocket(vent, 0.05);
  for (const x of [0.4, 0.53]) body.pipe(b, x, 0.43, 0.055, -2.1);

  body.splitter([[0, 2.12], [0.74, 2.1], [0.9, 1.95], [0.95, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.02], [0.76, 0.14, 2.02], [0.76, 0.18, 2.02], [0, 0.18, 2.02]], { dir: [0, 0, 1] });
  body.skirts(1.98);
  body.cabin(CABIN);
  body.roofScoop(-0.06, 1.462, 0.14);
  body.flares(arches, 'Trim');
  body.doorLines(0.68, -0.34);
  body.mirrors(0.08, 0.03);
  // Two decks joined by upright vanes.
  body.wing([[-1.4, 1.43, 0.03, 0.56], [-1.74, 1.45, 0.035, 0.7], [-2.02, 1.48, 0.02, 0.7]]);
  body.wing([[-1.76, 1.6, 0.02, 0.7], [-1.88, 1.61, 0.035, 0.7], [-2.08, 1.65, 0.02, 0.7]]);
  body.fin([[-1.66, 1.42], [-1.74, 1.62], [-2.1, 1.68], [-2.1, 1.38]], 0.7);
  for (const x of [0.22, 0.46]) body.fin([[-1.72, 1.44], [-1.82, 1.59], [-2.04, 1.63], [-2.0, 1.46]], x, 0.014);
  body.diffuser([0.0, 0.13, 0.26], -2.12, 0.28, 0.42);
  body.valance(0.28);
  front.finish();
  tail.finish();
  const shape: Shape = { badges: { nose: [0.565, 0.17, 0.1], tail: [0.955, 0.16, 0.094] }, nosePlan: [[0.3, 0], [0.55, 0.05], [0.8, 0.13]], tailPlan: [[0.4, 0], [0.8, 0.09]], tailSide: [[1.02, -0.03], [0.985, 0.015], [0.74, 0.03], [0.64, -0.035], [0.5, -0.02], [0.35, 0]], dome: [0.28, 0.37, 0.028] };
  return body.build('SubaruImpreza', { kind: 'spokes', count: 10, width: 0.011, mat: 'Gold' }, body.plates(CABIN), shape);
}
