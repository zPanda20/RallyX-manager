import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Shape, type Pt } from '../lib/carBody';
import type { CarNode, P } from '../lib/carBuilder';

/**
 * The modern retro Toyota Celica: a low liftback coupe with pop-up LED lights,
 * a light bar under each, a wide dark grille and one light bar across the tail.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.68, 0.865],
  screenTop: [-0.06, 1.325],
  roofTop: [-0.55, 1.345],
  roofEnd: [-1.08, 1.308],
  hatchFoot: [-1.82, 0.965],
  windows: [
    [[0.43, 0.935], [-0.1, 1.265], [-0.5, 1.285], [-0.52, 0.948]],
    [[-0.58, 0.95], [-0.565, 1.285], [-0.8, 1.27], [-1.14, 0.975]],
  ],
  width: 0.735,
  lean: 0.4,
  pillar: [[-0.95, 1.317], [-1.27, 0.945]],
  hatchGlass: [0.86, 0.14, 0.88],
  pillarShift: { back: 0.18, from: 1.06 },
};

export function toyotaCelica(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.66], [1.32, 0.855], [0.72, 0.878], [0, 0.905], [-0.66, 0.935], [-1.23, 0.98], [-1.8, 0.97]],
      shoulderX: [[1.8, 0.79], [1.32, 0.865], [0.72, 0.795], [0, 0.785], [-0.66, 0.795], [-1.23, 0.895], [-1.78, 0.845]],
      creaseY: [[1.9, 0.47], [1.0, 0.63], [0.72, 0.68], [-0.66, 0.69], [-1.8, 0.62]],
      creaseX: [[1.8, 0.865], [1.32, 0.93], [0.72, 0.845], [-0.66, 0.845], [-1.23, 0.945], [-1.78, 0.88]],
      innerX: [[1.95, 0.56], [1.32, 0.66], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.72], [-1.78, 0.68]],
      innerY: [[1.95, 0.665], [1.32, 0.785], [0.86, 0.86], [0.72, 0.882], [0, 0.91], [-0.66, 0.94], [-1.78, 0.97]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.94, 1.045], [1.39, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.77, 0.17, 2.05], [0.78, 0.28, 2.04], [0.77, 0.47, 2.0], [0.73, 0.66, 1.965]], [[0, 3]], 1);
  // The light bar fills the top of the tail, so the livery's tail logo goes below it.
  const tail = body.end([[0.81, 0.32, -1.98], [0.81, 0.42, -1.985], [0.81, 0.6, -1.98], [0.78, 0.97, -1.94]], [[0, 3]], -1, 0.2);
  const arches = [body.arch(FRONT_Z, 0.4, 0.94), body.arch(REAR_Z, 0.41, 0.955)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.865, 0.17, 1.85], [0.88, 0.28, 1.85], [0.875, 0.48, 1.84], [0.8, 0.7, 1.8], body.inner(1.75)],
    tailCorner: [[0.875, 0.32, -1.84], [0.89, 0.42, -1.84], [0.885, 0.62, -1.84], [0.835, 0.97, -1.82], [0.68, 0.97, -1.78]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.882, 0.83],
  });

  // One dark slot across the nose, with a light bar at each end.
  front.pocket(rect(-0.73, 0.545, 0.73, 0.61), 0.035);
  front.shape('Headlight', rect(0.42, 0.56, 0.715, 0.595), 0.004, 0.035);
  // The wide lower grille and a tall blade at each corner.
  front.pocket([[-0.5, 0.2], [0.5, 0.2], [0.46, 0.36], [0.36, 0.45], [-0.36, 0.45], [-0.46, 0.36]], 0.06);
  for (const y of [0.245, 0.295, 0.345]) front.shape('Trim', rect(-0.455, y, 0.455, y + 0.014), -0.015, 0.03);
  front.pocket([[0.6, 0.21], [0.745, 0.23], [0.74, 0.49], [0.66, 0.42]], 0.045);
  // The pop-ups, open: a painted lid over a black box with two square LEDs.
  const lid = (x0: number, x1: number, y: number, lift: number, z: number): P[] => [[x0, y, z], [x1, y, z], [x1, y + lift, z], [x0, y + lift, z]];
  b.hexa('Paint', [...lid(0.36, 0.67, 0.66, 0.145, 1.88), ...lid(0.36, 0.67, 0.7, 0.075, 1.56)]);
  b.face('Dark', lid(0.375, 0.655, 0.675, 0.115, 1.884), { dir: [0, 0, 1] });
  for (const x of [0.39, 0.52]) b.hexa('Headlight', [...lid(x, x + 0.12, 0.695, 0.078, 1.87), ...lid(x, x + 0.12, 0.695, 0.078, 1.894)]);
  // Bonnet scoop and vents.
  b.hexa('Paint2', [[0, 0.83, 1.06], [0.2, 0.83, 1.06], [0.18, 0.912, 1.03], [0, 0.912, 1.03], [0, 0.86, 0.84], [0.18, 0.86, 0.84], [0.16, 0.893, 0.84], [0, 0.893, 0.84]]);
  b.face('Dark', [[0, 0.84, 1.063], [0.17, 0.84, 1.063], [0.16, 0.9, 1.042], [0, 0.9, 1.042]], { dir: [0, 0, 1] });
  body.onBonnet('Dark', 0.46, 0.6, 1.3, 1.1, 0.007);

  const strip: Pt[] = [[-0.76, 0.77], [0.76, 0.77], [0.74, 0.92], [0.5, 0.88], [-0.5, 0.88], [-0.74, 0.92]];
  tail.pocket(strip, 0.035);
  tail.shape('Taillight', rect(-0.48, 0.812, 0.48, 0.842), 0.004, 0.03);
  tail.shape('Taillight', [[0.48, 0.79], [0.74, 0.785], [0.725, 0.905], [0.5, 0.865], [0.5, 0.842], [0.69, 0.868], [0.7, 0.812], [0.48, 0.812]], 0.006, 0.035);
  tail.pocket([[0.6, 0.38], [0.775, 0.36], [0.775, 0.6], [0.7, 0.52]], 0.04);
  // Two pipes, both on the left.
  for (const x of [0.33, 0.47]) body.pipe(body.whole, x, 0.4, 0.058, -2.08);

  body.splitter([[0, 2.12], [0.76, 2.11], [0.91, 1.96], [0.95, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.05], [0.77, 0.14, 2.05], [0.77, 0.18, 2.05], [0, 0.18, 2.05]], { dir: [0, 0, 1] });
  body.skirts(2.0);
  body.cabin(CABIN);
  body.flares(arches, 'Paint');
  body.doorLines(0.66, -0.56);
  body.mirrors(-0.02, -0.03);
  // The GT-Four's hoop: a painted wing that curves down into both corners of the tail.
  body.hoop([[0, 1.255], [0.5, 1.245], [0.68, 1.19], [0.76, 1.08], [0.775, 0.96]], -1.72, -2.0);
  body.diffuser([0.0, 0.3, 0.56], -2.03, 0.58, 0.3);
  body.valance(0.58, 'Paint', -1.93);
  front.finish();
  tail.finish();
  const shape: Shape = { badges: { nose: [0.575, 0.15, 0.102], tail: [0.895, 0.15, 0.102] }, nosePlan: [[0.2, 0], [0.45, 0.045], [0.8, 0.17]], tailPlan: [[0.25, 0], [0.5, 0.03], [0.8, 0.13]], tailSide: [[0.97, -0.05], [0.93, -0.04], [0.9, 0.035], [0.76, 0.035], [0.67, -0.02], [0.4, 0.015]], dome: [0.24, 0.33, 0.022] };
  return body.build('ToyotaCelica', { kind: 'spokes', count: 6, width: 0.024, mat: 'Rim' }, body.plates(CABIN, -0.76), shape);
}
