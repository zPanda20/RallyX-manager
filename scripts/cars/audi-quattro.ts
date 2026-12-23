import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Shape, type Pt } from '../lib/carBody';
import type { CarNode } from '../lib/carBuilder';

/**
 * The modern retro Audi Sport quattro: the S1's box arches and tall tail wing on
 * a hot hatch body, with the RS 6's grille, slim headlights and tail lights.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.64, 0.89],
  screenTop: [-0.05, 1.385],
  roofTop: [-0.6, 1.405],
  roofEnd: [-1.3, 1.37],
  hatchFoot: [-1.76, 0.985],
  windows: [
    [[0.44, 0.955], [-0.075, 1.325], [-0.46, 1.342], [-0.47, 0.97]],
    [[-0.53, 0.972], [-0.52, 1.342], [-0.72, 1.335], [-1.07, 0.985]],
  ],
  width: 0.74,
  lean: 0.35,
  pillar: [[-0.86, 1.392], [-1.17, 0.966]],
  hatchGlass: [0.86, 0.14, 0.86],
  hatchFrame: 'Paint',
  pillarShift: { back: 0.14, from: 1.08 },
};

export function audiQuattro(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.73], [1.32, 0.86], [0.72, 0.9], [0, 0.93], [-0.66, 0.955], [-1.23, 0.985], [-1.8, 0.99]],
      shoulderX: [[1.8, 0.8], [1.68, 0.885], [0.98, 0.89], [0.8, 0.795], [0, 0.785], [-0.7, 0.795], [-0.86, 0.915], [-1.62, 0.915], [-1.78, 0.84]],
      creaseY: [[1.9, 0.5], [1.0, 0.64], [0.72, 0.69], [-0.66, 0.7], [-1.8, 0.62]],
      creaseX: [[1.8, 0.87], [1.68, 0.93], [0.98, 0.93], [0.8, 0.845], [-0.7, 0.845], [-0.86, 0.95], [-1.62, 0.95], [-1.78, 0.88]],
      innerX: [[1.9, 0.6], [1.32, 0.68], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.72], [-1.78, 0.68]],
      innerY: [[1.95, 0.735], [1.32, 0.835], [0.86, 0.885], [0.72, 0.9], [0, 0.93], [-0.66, 0.96], [-1.78, 0.99]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.96, 1.045], [1.44, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.81, 0.17, 2.05], [0.8, 0.3, 2.03], [0.79, 0.5, 2.0], [0.76, 0.73, 1.955]], [[0, 3]], 1);
  // The line of light crosses the tail, so the livery's tail logo goes below it.
  const tail = body.end([[0.82, 0.32, -1.98], [0.82, 0.42, -1.98], [0.82, 0.6, -1.97], [0.77, 0.99, -1.92]], [[0, 3]], -1, 0.1);
  const arches = [body.arch(FRONT_Z, 0.4, 0.95), body.arch(REAR_Z, 0.41, 0.965)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.88, 0.17, 1.86], [0.885, 0.3, 1.86], [0.88, 0.5, 1.84], [0.82, 0.745, 1.8], body.inner(1.75)],
    tailCorner: [[0.88, 0.32, -1.84], [0.89, 0.42, -1.84], [0.885, 0.62, -1.84], [0.83, 0.99, -1.82], [0.67, 0.99, -1.76]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.905, 0.8],
  });

  // The big six-sided grille with its mesh and the four rings.
  const grille: Pt[] = [[-0.35, 0.25], [0.35, 0.25], [0.46, 0.4], [0.41, 0.66], [-0.41, 0.66], [-0.46, 0.4]];
  front.pocket(grille, 0.06);
  front.outline('Trim', grille, 0.022, 0.014, 0.03);
  for (const y of [0.32, 0.39, 0.46, 0.53]) front.shape('Trim', rect(-0.41, y, 0.41, y + 0.012), -0.02, 0.02);
  for (let k = 0; k < 6; k++) front.shape('Trim', [[0.035 + k * 0.066, 0.27 + k * 0.008], [0.047 + k * 0.066, 0.27 + k * 0.008], [0.047 + k * 0.066, 0.55], [0.035 + k * 0.066, 0.55]], -0.022, 0.018);
  // Slim lights: a line of light above, slanted ticks at the outer end.
  front.pocket([[0.48, 0.575], [0.77, 0.605], [0.755, 0.7], [0.46, 0.665]], 0.045);
  front.shape('Headlight', [[0.475, 0.645], [0.755, 0.68], [0.752, 0.696], [0.465, 0.661]], 0.004, 0.04);
  for (const x of [0.54, 0.6, 0.66, 0.72]) front.shape('Headlight', [[x, 0.592 + (x - 0.54) * 0.1], [x + 0.025, 0.594 + (x - 0.54) * 0.1], [x + 0.01, 0.65 + (x - 0.54) * 0.12], [x - 0.015, 0.648 + (x - 0.54) * 0.12]], -0.004, 0.03);
  // Tall side ducts.
  front.pocket([[0.53, 0.23], [0.77, 0.25], [0.765, 0.5], [0.57, 0.42]], 0.06);
  front.shape('Trim', [[0.55, 0.32], [0.768, 0.35], [0.768, 0.37], [0.555, 0.34]], -0.015, 0.03);
  // Vents at the edges of the bonnet, clear of the team logo.
  body.onBonnet('Dark', 0.5, 0.64, 1.42, 1.2, 0.007);
  body.onBonnet('Dark', 0.42, 0.6, 1.02, 0.92, 0.007);

  // Tail lights: a black wedge with a lit frame and teeth, joined by a thin black line.
  const lamp: Pt[] = [[0.362, 0.785], [0.76, 0.72], [0.755, 0.91], [0.66, 0.92], [0.362, 0.85]];
  tail.pocket(lamp, 0.03);
  tail.shape('Taillight', [[0.4, 0.82], [0.66, 0.88], [0.735, 0.875], [0.735, 0.9], [0.655, 0.905], [0.4, 0.842]], 0.006, 0.035);
  for (let k = 0; k < 5; k++) {
    const x = 0.44 + k * 0.062;
    tail.shape('Taillight', [[x, 0.785 - k * 0.007], [x + 0.038, 0.781 - k * 0.007], [x + 0.048, 0.815 + k * 0.008], [x + 0.01, 0.806 + k * 0.008]], 0.002, 0.03);
  }
  // One line of light from side to side.
  tail.pocket(rect(-0.355, 0.79, 0.355, 0.842), 0.03);
  tail.shape('Taillight', rect(-0.355, 0.806, 0.355, 0.826), 0.002, 0.03);
  // The S1's cooling mesh, now in the bumper, and an oval pipe at each side.
  tail.pocket([[-0.42, 0.37], [0.42, 0.37], [0.42, 0.52], [-0.42, 0.52]], 0.05);
  for (const y of [0.4, 0.44, 0.48]) tail.shape('Trim', rect(-0.42, y, 0.42, y + 0.014), -0.01, 0.03);
  body.pipe(b, 0.6, 0.43, 0.062, -2.07);
  body.pipe(b, 0.68, 0.43, 0.062, -2.06);

  body.splitter([[0, 2.13], [0.8, 2.12], [0.92, 1.98], [0.96, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.05], [0.81, 0.14, 2.05], [0.81, 0.18, 2.05], [0, 0.18, 2.05]], { dir: [0, 0, 1] });
  body.fin([[2.05, 0.13], [1.98, 0.36], [1.74, 0.4], [1.74, 0.13]], 0.93, 0.016);
  body.skirts(2.0);
  body.cabin(CABIN);
  body.flares(arches, 'Paint');
  body.doorLines(0.62, -0.52);
  body.mirrors(-0.04);
  // The S1's wing stands on the tail between two tall side plates.
  body.wing([[-1.76, 1.36, 0.02, 0.76], [-1.88, 1.375, 0.05, 0.76], [-2.09, 1.46, 0.025, 0.76]]);
  body.wing([[-1.98, 1.24, 0.02, 0.76], [-2.09, 1.285, 0.02, 0.76]]);
  body.fin([[-1.56, 0.97], [-1.72, 1.3], [-1.74, 1.42], [-2.1, 1.53], [-2.1, 1.2], [-1.92, 0.97]], 0.76);
  // A deep tunnel in the middle, closed corners with the pipes above.
  body.diffuser([0.14, 0.43], -2.1, 0.445, 0.36);
  body.valance(0.445);
  front.finish();
  tail.finish();
  const shape: Shape = { badges: { nose: [0.6, 0.25, 0.104], tail: [0.89, 0.19, 0.079] }, nosePlan: [[0.4, 0], [0.8, 0.09]], tailPlan: [[0.3, 0], [0.8, 0.07]], tailSide: [[0.99, -0.06], [0.95, -0.05], [0.925, 0.05], [0.68, 0.05], [0.58, -0.02], [0.35, -0.02]], dome: [0.27, 0.36, 0.03] };
  return body.build('AudiSportQuattro', { kind: 'spokes', count: 5, width: 0.013, twin: 0.03, mat: 'Rim' }, body.plates(CABIN), shape);
}
