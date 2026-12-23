import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Shape, type Pt } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Ford RS200: a low nose, a cabin set well forward, twin roof
 * scoops and a long louvred back, with the Puma Rally1's lights and grille shape.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.92, 0.845],
  screenTop: [0.2, 1.345],
  roofTop: [-0.3, 1.37],
  roofEnd: [-0.95, 1.33],
  hatchFoot: [-1.74, 0.99],
  windows: [
    [[0.68, 0.915], [0.17, 1.285], [-0.3, 1.308], [-0.34, 0.93]],
    [[-0.41, 0.932], [-0.37, 1.306], [-0.6, 1.29], [-0.83, 0.95]],
  ],
  width: 0.735,
  lean: 0.4,
  pillar: [[-0.76, 1.3417], [-1.0, 0.93]],
  hatchGlass: [0.8, 0.52, 0.9],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.32, from: 1.06 },
};

export function fordRs200(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.86, 0.7], [1.6, 0.8], [1.32, 0.865], [0.9, 0.86], [0, 0.89], [-0.66, 0.93], [-1.23, 0.995], [-1.8, 0.995]],
      shoulderX: [[1.8, 0.79], [1.32, 0.86], [0.72, 0.795], [0, 0.785], [-0.66, 0.8], [-1.23, 0.9], [-1.78, 0.85]],
      creaseY: [[1.9, 0.48], [1.0, 0.63], [0.72, 0.68], [-0.66, 0.7], [-1.8, 0.64]],
      creaseX: [[1.8, 0.865], [1.32, 0.93], [0.72, 0.845], [-0.66, 0.845], [-1.23, 0.95], [-1.78, 0.88]],
      innerX: [[1.86, 0.5], [1.32, 0.6], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.72], [-1.78, 0.68]],
      innerY: [[1.86, 0.7], [1.32, 0.775], [0.95, 0.835], [0.72, 0.868], [0, 0.9], [-0.66, 0.935], [-1.23, 0.98], [-1.78, 0.995]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.935, 1.045], [1.4, 1.57]],
  );
  const { b, whole } = body;
  const front = body.end([[0.76, 0.17, 2.02], [0.77, 0.28, 2.02], [0.76, 0.46, 2.0], [0.7, 0.7, 1.86]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.8, 0.32, -1.97], [0.81, 0.42, -1.98], [0.81, 0.6, -1.97], [0.77, 0.995, -1.93]], [[0, 3]], -1);
  const arches = [body.arch(FRONT_Z, 0.4, 0.94), body.arch(REAR_Z, 0.41, 0.96)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.86, 0.17, 1.84], [0.875, 0.28, 1.84], [0.87, 0.47, 1.83], [0.79, 0.725, 1.785], body.inner(1.75)],
    tailCorner: [[0.87, 0.32, -1.83], [0.89, 0.42, -1.84], [0.885, 0.62, -1.84], [0.83, 0.995, -1.82], [0.68, 0.995, -1.78]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.862, 1.07],
  });

  // The Puma's upright teardrop lights: a hook of light round a lens.
  const eye: Pt[] = [[0.44, 0.545], [0.52, 0.49], [0.66, 0.485], [0.71, 0.55], [0.69, 0.655], [0.6, 0.675], [0.49, 0.62]];
  front.pocket(eye, 0.045);
  front.shape('Headlight', [[0.45, 0.545], [0.525, 0.497], [0.655, 0.493], [0.7, 0.55], [0.683, 0.648], [0.655, 0.64], [0.668, 0.56], [0.64, 0.52], [0.53, 0.522], [0.468, 0.562]], 0.004, 0.04);
  front.shape('Headlight', [[0.555, 0.555], [0.62, 0.555], [0.625, 0.615], [0.575, 0.61]], -0.012, 0.025);
  // The wide rounded grille with the oval badge's place above it.
  const grille: Pt[] = [[-0.33, 0.205], [0.33, 0.205], [0.42, 0.25], [0.45, 0.33], [0.41, 0.415], [0.33, 0.445], [-0.33, 0.445], [-0.41, 0.415], [-0.45, 0.33], [-0.42, 0.25]];
  front.pocket(grille, 0.06);
  for (const y of [0.25, 0.3, 0.35]) front.shape('Trim', rect(-0.4, y, 0.4, y + 0.014), -0.018, 0.025);
  for (let k = 0; k < 5; k++) front.shape('Trim', rect(0.045 + k * 0.075, 0.225, 0.057 + k * 0.075, 0.385), -0.02, 0.02);
  front.shape('Trim', rect(-0.36, 0.392, 0.36, 0.43), -0.005, 0.03);
  front.pocket([[0.53, 0.22], [0.73, 0.235], [0.73, 0.4], [0.57, 0.37]], 0.05);
  body.onBonnet('Dark', 0.42, 0.56, 1.34, 1.16, 0.007);

  // Rounded tail lights with a C of light.
  const lamp: Pt[] = [[0.42, 0.78], [0.52, 0.72], [0.7, 0.72], [0.765, 0.79], [0.74, 0.89], [0.62, 0.92], [0.48, 0.88]];
  tail.pocket(lamp, 0.03);
  tail.shape('Taillight', [[0.5, 0.755], [0.53, 0.735], [0.695, 0.735], [0.75, 0.795], [0.728, 0.878], [0.62, 0.905], [0.49, 0.868], [0.5, 0.838], [0.62, 0.868], [0.695, 0.848], [0.708, 0.8], [0.675, 0.77], [0.54, 0.77]], 0.006, 0.035);
  tail.shape('Taillight', rect(0.52, 0.795, 0.64, 0.825), -0.005, 0.02);
  tail.pocket([[-0.62, 0.36], [0.62, 0.36], [0.7, 0.46], [0.62, 0.58], [-0.62, 0.58], [-0.7, 0.46]], 0.06);
  for (const y of [0.4, 0.45, 0.5]) tail.shape('Trim', rect(-0.62, y, 0.62, y + 0.016), -0.01, 0.035);
  body.pipe(whole, 0, 0.44, 0.095, -2.12);

  body.splitter([[0, 2.12], [0.72, 2.1], [0.9, 1.96], [0.95, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.02], [0.76, 0.14, 2.02], [0.76, 0.18, 2.02], [0, 0.18, 2.02]], { dir: [0, 0, 1] });
  body.skirts(1.98);
  body.cabin(CABIN);
  // Louvres over the engine, behind the small tail window.
  for (let k = 0; k < 4; k++) {
    const t = 0.1 + k * 0.105;
    const z = -1.74 - 0.05 + t * 0.84;
    const y = 0.99 + t * 0.375;
    b.hexa('Trim', [[0, y, z], [0.5, y, z], [0.5, y + 0.035, z - 0.02], [0, y + 0.035, z - 0.02], [0, y + 0.02, z + 0.07], [0.5, y + 0.02, z + 0.07], [0.5, y + 0.035, z + 0.06], [0, y + 0.035, z + 0.06]]);
  }
  // Side intakes behind the doors.
  body.onSide('Dark', -0.68, -0.86, 0.3, 0.92, 0.01);
  // The RS200's pair of roof scoops.
  body.roofScoop(0.1, 1.385, 0.2, 0.16);
  body.flares(arches, 'Paint');
  body.doorLines(0.7, -0.42);
  body.mirrors(0.22, -0.04);
  // The RS200's whale tail: a painted wing growing out of both hips.
  body.wing([[-1.72, 1.2, 0.03, 0.8], [-1.86, 1.22, 0.055, 0.8], [-2.06, 1.29, 0.03, 0.8]], 'Paint2');
  body.wing([[-2.055, 1.293, 0.036, 0.802], [-2.085, 1.31, 0.036, 0.802]]);
  // Its feet take their paint from the very end of the side, clear of what is on the pillar beside them.
  const fit = body.aero.fit;
  body.aero.fit = (p) => fit([p[0], p[1], -1.9 + (p[2] + 1.45) * 0.3]);
  body.fin([[-1.45, 0.985], [-1.7, 1.2], [-2.06, 1.29], [-2.06, 1.24], [-1.9, 0.985]], 0.755, 0.045, 'Paint');
  body.aero.fit = fit;
  body.valance(0, 'Trim', -1.93);
  front.finish();
  tail.finish();
  const shape: Shape = { badges: { nose: [0.411, 0.18, 0.08], tail: [0.93, 0.17, 0.076] }, nosePlan: [[0.22, 0], [0.48, 0.05], [0.8, 0.17]], tailPlan: [[0.25, 0], [0.5, 0.035], [0.8, 0.14]], tailSide: [[0.995, 0.02], [0.68, 0.045], [0.6, -0.02], [0.4, 0.02]], dome: [0.2, 0.34, 0.024] };
  return body.build('FordRS200', { kind: 'spokes', count: 8, width: 0.016, mat: 'Rim' }, body.plates(CABIN, -0.62), shape);
}
