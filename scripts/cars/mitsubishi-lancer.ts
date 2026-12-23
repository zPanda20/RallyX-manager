import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Mitsubishi Lancer Evolution: the late-90s rally saloon with
 * its box arches, vented bonnet and tall boot wing, wearing the new Lancer's
 * line of light and grille, and the new 3000GT's tail lights.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.78, 0.915],
  screenTop: [0.13, 1.375],
  roofTop: [-0.4, 1.415],
  roofEnd: [-1.06, 1.375],
  hatchFoot: [-1.55, 1.02],
  // Four doors.
  windows: [
    [[0.55, 0.965], [0.1, 1.325], [-0.25, 1.352], [-0.27, 0.982]],
    [[-0.33, 0.985], [-0.31, 1.355], [-0.85, 1.335], [-1.13, 1.08], [-1.08, 1.01]],
  ],
  width: 0.75,
  lean: 0.34,
  pillar: [[-0.93, 1.383], [-1.2, 0.995]],
  hatchGlass: [0.87, 0.1, 0.9],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.26, from: 1.1 },
};

export function mitsubishiLancer(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.93, 0.735], [1.32, 0.885], [0.72, 0.91], [0, 0.935], [-0.66, 0.96], [-1.23, 1.0], [-1.8, 0.985]],
      shoulderX: [[1.8, 0.805], [1.32, 0.88], [0.98, 0.875], [0.8, 0.79], [-0.66, 0.79], [-0.86, 0.905], [-1.6, 0.915], [-1.78, 0.845]],
      creaseY: [[1.9, 0.55], [1.0, 0.68], [0.72, 0.705], [-0.66, 0.725], [-1.8, 0.7]],
      creaseX: [[1.8, 0.87], [1.32, 0.955], [1.0, 0.95], [0.78, 0.85], [-0.66, 0.85], [-0.86, 0.965], [-1.6, 0.965], [-1.78, 0.89]],
      innerX: [[1.93, 0.58], [1.32, 0.66], [0.72, 0.73], [-0.66, 0.735], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.93, 0.745], [1.32, 0.855], [0.86, 0.9], [0.72, 0.915], [0, 0.94], [-0.66, 0.965], [-1.23, 1.012], [-1.8, 0.995]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.98, 1.045], [1.44, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.79, 0.17, 2.05], [0.8, 0.28, 2.05], [0.795, 0.4, 2.04], [0.765, 0.735, 1.97]], [[0, 2], [2, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.98], [0.82, 0.42, -1.99], [0.825, 0.62, -1.99], [0.795, 0.985, -1.965]], [[0, 2], [2, 3]], -1, 0.2);
  const arches = [body.arch(FRONT_Z, 0.41, 0.965), body.arch(REAR_Z, 0.415, 0.98)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.875, 0.17, 1.85], [0.89, 0.28, 1.85], [0.885, 0.5, 1.85], [0.82, 0.76, 1.81], body.inner(1.76)],
    tailCorner: [[0.88, 0.32, -1.85], [0.895, 0.42, -1.85], [0.895, 0.64, -1.855], [0.845, 0.985, -1.85], [0.69, 0.99, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.927, 0.92],
  });
  // The front half of the boot lid, up to the tail window.
  const lid0 = body.inner(-1.44);
  const lid1 = arches[1][arches[1].length - 1][4];
  b.face('Paint', [lid0, lid1, [0, lid1[1], lid1[2]], [0, lid0[1], lid0[2]]], { dir: [0, 1, 0] });

  // The new Lancer's face: lamps, a dark band and the deep grille are one shape.
  front.pocket([[-0.775, 0.475], [-0.655, 0.475], [-0.6, 0.575], [-0.47, 0.575], [-0.38, 0.425], [0.38, 0.425], [0.47, 0.575], [0.6, 0.575], [0.655, 0.475], [0.775, 0.475], [0.757, 0.692], [-0.757, 0.692]], 0.055);
  // A line of light from the badge out to the corner, where it drops down in front of a stack of bars.
  front.shape('Headlight', [[0.095, 0.662], [0.6, 0.662], [0.625, 0.632], [0.752, 0.632], [0.746, 0.682], [0.095, 0.678]], 0.008, 0.055);
  for (const y of [0.488, 0.523, 0.558, 0.593]) front.shape('Headlight', [[0.668, y], [0.762, y], [0.76, y + 0.021], [0.668, y + 0.021]], 0.002, 0.045);
  // The grille's mesh, in a black frame.
  for (const y of [0.455, 0.49, 0.525, 0.56, 0.595, 0.63]) front.shape('Trim', rect(y < 0.5 ? -0.36 : -0.44, y, y < 0.5 ? 0.36 : 0.44, y + 0.009), -0.016, 0.03);
  for (const x of [0.12, 0.2, 0.28, 0.36]) front.shape('Trim', rect(x, 0.44, x + 0.009, 0.65), -0.018, 0.03);
  front.shape('Dark', rect(-0.085, 0.535, 0.085, 0.684), 0, 0.05);
  // The old car's bumper: an intercooler behind the wide mouth, and a tall duct beside it.
  const mouth: Pt[] = [[-0.47, 0.205], [0.47, 0.205], [0.43, 0.372], [-0.43, 0.372]];
  front.pocket(mouth, 0.07);
  for (const y of [0.225, 0.255, 0.285, 0.315, 0.345]) front.shape('Steel', rect(-0.36, y, 0.36, y + 0.017), -0.04, 0.02);
  const duct: Pt[] = [[0.56, 0.21], [0.765, 0.21], [0.77, 0.375], [0.6, 0.375]];
  front.pocket(duct, 0.05);
  front.shape('Trim', [[0.545, 0.2], [0.565, 0.2], [0.61, 0.383], [0.59, 0.383]], 0.014, 0.04);
  front.shape('Trim', rect(0.59, 0.285, 0.765, 0.298), -0.01, 0.03);
  body.splitter([[0, 2.13], [0.72, 2.1], [0.9, 1.97], [0.96, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.78, 0.14, 2.03], [0.78, 0.18, 2.03], [0, 0.18, 2.03]], { dir: [0, 0, 1] });
  // The Evo's bonnet: two big vents side by side, and a slim one nearer the windscreen on each side.
  body.onBonnet('Dark', 0.05, 0.27, 1.5, 1.29, 0.007);
  for (const z of [1.45, 1.38]) body.onBonnet('Trim', 0.05, 0.27, z, z - 0.03, 0.02);
  body.onBonnet('Dark', 0.42, 0.56, 1.2, 1.02, 0.01);

  // The 3000GT's tail: a black panel right across, with a long loop of light at each end and slanted marks in it.
  tail.pocket([[-0.79, 0.705], [0.79, 0.705], [0.785, 0.8], [0.765, 0.905], [-0.765, 0.905], [-0.785, 0.8]], 0.035);
  const loop: Pt[] = [[0.27, 0.735], [0.772, 0.725], [0.768, 0.8], [0.752, 0.887], [0.3, 0.887]];
  tail.outline('Taillight', loop, 0.019, 0.01, 0.045);
  for (const x of [0.39, 0.475, 0.56, 0.645]) tail.shape('Taillight', [[x, 0.775], [x + 0.055, 0.775], [x + 0.07, 0.845], [x + 0.015, 0.845]], -0.012, 0.022);
  tail.shape('Dark', rect(-0.09, 0.715, 0.09, 0.9), 0.004, 0.035);
  // Black lower bumper with two round pipes each side.
  tail.pocket([[-0.76, 0.335], [0.76, 0.335], [0.78, 0.43], [0.72, 0.52], [0.36, 0.52], [0.28, 0.45], [-0.28, 0.45], [-0.36, 0.52], [-0.72, 0.52], [-0.78, 0.43]], 0.045, 'Trim', 'Trim');
  for (const x of [0.46, 0.6]) body.pipe(b, x, 0.43, 0.06, -2.1);

  body.skirts(2.0);
  body.cabin(CABIN);
  body.roofScoop(-0.02, 1.44, 0.15);
  body.flares(arches, 'Paint', 0.032);
  body.doorLines(0.68, -0.3);
  body.onSide('Trim', -0.62, -0.74, 0.5, 0.68, 0.018);
  body.mirrors(0.07, 0);
  // The tall Evo wing: broad painted feet that sweep up from the corners of the boot, and a thin black blade between them.
  body.fin([[-1.55, 0.975], [-1.77, 1.21], [-1.8, 1.3], [-2.13, 1.345], [-2.12, 1.22], [-1.99, 0.965]], 0.7, 0.05, 'Paint');
  body.wing([[-1.81, 1.285, 0.022, 0.702], [-1.91, 1.308, 0.05, 0.702], [-2.13, 1.348, 0.034, 0.702]]);
  // The blade under it, on the edge of the boot lid.
  body.wing([[-1.86, 1.0, 0.03, 0.7], [-1.99, 1.035, 0.03, 0.7]], 'Paint');
  body.diffuser([0.1, 0.24, 0.38], -2.08, 0.62, 0.32);
  body.valance(0.62, 'Trim', -1.94);
  body.mudFlaps('Accent');
  front.finish();
  tail.finish();
  const shape: Shape = {
    badges: { nose: [0.612, 0.15, 0.13], tail: [0.808, 0.15, 0.13] },
    nosePlan: [[0.2, 0], [0.48, 0.04], [0.66, 0.085], [0.9, 0.2]],
    noseSide: [[0.735, -0.005], [0.7, -0.01], [0.45, 0.02], [0.4, -0.02], [0.17, -0.035]],
    tailPlan: [[0.3, 0], [0.6, 0.03], [0.82, 0.095]],
    tailSide: [[0.985, -0.025], [0.93, 0.0], [0.69, 0.03], [0.62, -0.035], [0.55, -0.045], [0.34, -0.02]],
    dome: [0.32, 0.46, 0.028],
  };
  return body.build('MitsubishiLancer', { kind: 'spokes', count: 6, width: 0.012, twin: 0.02, size: 0.275, flare: 1.1, mat: 'Rim' }, body.plates(CABIN, -0.7), shape);
}
