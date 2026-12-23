import { CarBody, FRONT_Z, inset, REAR_Z, rect, type CabinSpec, type Pt, type Shape } from '../lib/carBody';
import type { CarNode, P } from '../lib/carBuilder';

/**
 * Two sisters on a modern retro MG Metro 6R4: a short upright hatch with boxed
 * arches, big intakes ahead of the rear wheels and a wing at both ends.
 * MG: the MG4's sharp slim lights and full-width tail light.
 * Wuling: stacked square lights, a closed nose and upright light blocks.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.8, 0.92],
  screenTop: [0.2, 1.42],
  roofTop: [-0.5, 1.45],
  roofEnd: [-1.56, 1.42],
  hatchFoot: [-1.83, 0.99],
  windows: [
    [[0.58, 0.985], [0.155, 1.365], [-0.44, 1.388], [-0.46, 1.0]],
    [[-0.53, 1.002], [-0.51, 1.388], [-0.98, 1.372], [-1.05, 1.02]],
  ],
  width: 0.745,
  lean: 0.27,
  pillar: [[-1.08, 1.4336], [-1.17, 0.968]],
  hatchGlass: [0.86, 0.22, 0.86],
  hatchFrame: 'Paint',
};

function sister(wuling: boolean): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.9, 0.75], [1.32, 0.9], [0.72, 0.925], [0, 0.95], [-0.66, 0.972], [-1.23, 1.0], [-1.8, 0.99]],
      // Boxed arches: they step out sharply and run level.
      shoulderX: [[1.8, 0.82], [1.7, 0.895], [0.96, 0.9], [0.8, 0.8], [-0.67, 0.8], [-0.8, 0.925], [-1.66, 0.925], [-1.8, 0.86]],
      creaseY: [[1.9, 0.54], [1.0, 0.66], [0.72, 0.7], [-0.66, 0.71], [-1.8, 0.66]],
      creaseX: [[1.8, 0.88], [1.7, 0.94], [0.96, 0.94], [0.8, 0.845], [-0.67, 0.845], [-0.8, 0.96], [-1.66, 0.96], [-1.8, 0.89]],
      innerX: [[1.9, 0.6], [1.32, 0.66], [0.72, 0.72], [-0.66, 0.735], [-1.23, 0.72], [-1.8, 0.68]],
      innerY: [[1.9, 0.76], [1.32, 0.86], [0.9, 0.91], [0.72, 0.93], [0, 0.955], [-0.66, 0.977], [-1.8, 0.99]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.98, 1.045], [1.48, 1.57]],
  );
  const { b } = body;
  const front = wuling
    ? body.end([[0.79, 0.17, 1.98], [0.8, 0.3, 1.98], [0.79, 0.52, 1.97], [0.75, 0.755, 1.93]], [[0, 3]], 1)
    : body.end([[0.79, 0.17, 2.02], [0.8, 0.28, 2.02], [0.79, 0.5, 1.99], [0.74, 0.755, 1.91]], [[0, 3]], 1);
  // The MG's light bar fills the top of the tail, so the livery's tail logo goes below it.
  const tail = body.end([[0.82, 0.32, -1.96], [0.82, 0.42, -1.97], [0.82, 0.6, -1.96], [0.79, 0.99, -1.91]], [[0, 3]], -1, wuling ? 0 : 0.08);
  const arches = [body.arch(FRONT_Z, 0.4, 0.95), body.arch(REAR_Z, 0.41, 0.965)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.88, 0.17, 1.85], [0.885, 0.28, 1.85], [0.88, 0.53, 1.845], [0.82, 0.77, 1.8], body.inner(1.75)],
    tailCorner: [[0.88, 0.32, -1.83], [0.89, 0.4, -1.83], [0.885, 0.62, -1.84], [0.84, 0.99, -1.82], [0.69, 0.99, -1.77]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.932, 0.95],
  });

  if (wuling) {
    // Two square lights stacked at each corner, joined by a thin line of light.
    const lamp = rect(0.5, 0.47, 0.745, 0.735);
    front.pocket(lamp, 0.045);
    for (const y of [0.485, 0.61]) {
      const lens = rect(0.517, y, 0.728, y + 0.11);
      front.outline('Headlight', lens, 0.02, 0.006, 0.045);
      front.shape('Headlight', inset(lens, 0.04), -0.012, 0.025);
    }
    front.pocket(rect(-0.495, 0.655, 0.495, 0.69), 0.03);
    front.shape('Headlight', rect(0.13, 0.664, 0.495, 0.681), 0.002, 0.03);
    // A closed nose, as on an electric car: slats low down only, between two tow-hook blocks.
    front.pocket([[-0.46, 0.22], [0.46, 0.22], [0.46, 0.39], [0.4, 0.43], [-0.4, 0.43], [-0.46, 0.39]], 0.06);
    for (let k = 0; k < 7; k++) front.shape('Steel', rect(-0.39 + k * 0.12, 0.24, -0.33 + k * 0.12, 0.4), -0.02, 0.03);
    front.pocket(rect(0.54, 0.23, 0.74, 0.42), 0.05);
    front.shape('Accent', rect(0.6, 0.28, 0.68, 0.37), -0.01, 0.03);

    // Upright blocks of light at the corners.
    const block = rect(0.6, 0.66, 0.765, 0.945);
    tail.pocket(block, 0.035);
    for (let k = 0; k < 3; k++) tail.outline('Taillight', rect(0.615, 0.675 + k * 0.09, 0.75, 0.75 + k * 0.09), 0.02, 0.006, 0.04);
    tail.pocket(rect(-0.5, 0.36, 0.5, 0.5), 0.05);
    for (let k = 0; k < 7; k++) tail.shape('Trim', rect(-0.44 + k * 0.14, 0.37, -0.4 + k * 0.14, 0.49), 0, 0.04);
    for (const x of [0.62, 0.74]) body.pipe(b, x, 0.43, 0.05, -2.06);
  } else {
    // Slim blades of light that rise to the corner, with a lit tick below.
    front.pocket([[0.36, 0.6], [0.745, 0.66], [0.735, 0.735], [0.62, 0.725], [0.36, 0.635]], 0.04);
    front.shape('Headlight', [[0.37, 0.612], [0.738, 0.69], [0.732, 0.728], [0.62, 0.715], [0.37, 0.63]], 0.004, 0.04);
    front.pocket([[0.6, 0.5], [0.765, 0.53], [0.755, 0.625], [0.68, 0.605]], 0.035);
    front.shape('Headlight', [[0.68, 0.545], [0.755, 0.56], [0.75, 0.6], [0.705, 0.592]], -0.004, 0.03);
    // A wide hexagonal mouth like the octagon's lower half, and blades at the corners.
    const mouth: Pt[] = [[-0.36, 0.215], [0.36, 0.215], [0.52, 0.33], [0.44, 0.465], [-0.44, 0.465], [-0.52, 0.33]];
    front.pocket(mouth, 0.06);
    front.outline('Trim', mouth, 0.018, 0.012, 0.03);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 7 - (r % 2); k++) {
      const x = -0.33 + (r % 2) * 0.05 + k * 0.1;
      front.shape('Trim', rect(x, 0.245 + r * 0.05, x + 0.06, 0.262 + r * 0.05), -0.015, 0.03);
    }
    front.pocket([[0.6, 0.22], [0.765, 0.24], [0.765, 0.46], [0.68, 0.38]], 0.05);
    front.shape('Accent', rect(-0.76, 0.182, 0.76, 0.197), 0.006, 0.02);

    // One line of light across the tail that splits into arrows at the corners.
    const strip: Pt[] = [[-0.77, 0.75], [-0.56, 0.83], [0.56, 0.83], [0.77, 0.75], [0.76, 0.93], [0.56, 0.895], [-0.56, 0.895], [-0.76, 0.93]];
    tail.pocket(strip, 0.035);
    tail.shape('Taillight', rect(-0.56, 0.852, 0.56, 0.872), 0.004, 0.03);
    tail.shape('Taillight', [[0.56, 0.872], [0.755, 0.9], [0.752, 0.92], [0.56, 0.885]], 0.006, 0.035);
    tail.shape('Taillight', [[0.56, 0.84], [0.755, 0.77], [0.755, 0.8], [0.56, 0.855]], 0.006, 0.035);
    tail.shape('Taillight', [[0.62, 0.853], [0.75, 0.835], [0.75, 0.865], [0.62, 0.867]], 0.0, 0.03);
    // Eight-sided pipes in the middle of a black panel.
    tail.pocket([[-0.55, 0.36], [0.55, 0.36], [0.46, 0.53], [-0.46, 0.53]], 0.05);
    for (const y of [0.39, 0.44, 0.49]) tail.shape('Trim', rect(-0.47, y, 0.47, y + 0.014), -0.012, 0.03);
    body.pipe(b, 0.12, 0.445, 0.075, -2.1);
  }

  // The 6R4's intake boxes on the doors' rear edge.
  const box = (x: number, y0: number, y1: number, z: number): P[] => [[0.78, y0, z], [x, y0, z], [x - 0.02, y1, z], [0.78, y1, z]];
  b.hexa('Paint', [...box(0.955, 0.6, 0.93, -0.64), ...box(0.95, 0.6, 0.94, -0.9)]);
  b.face('Dark', [[0.83, 0.625, -0.636], [0.94, 0.625, -0.636], [0.922, 0.908, -0.636], [0.82, 0.908, -0.636]], { dir: [0, 0, 1] });
  for (const y of [0.7, 0.79]) b.hexa('Trim', [...box(0.94, y, y + 0.014, -0.628), ...box(0.94, y, y + 0.014, -0.65)]);
  body.onBonnet('Dark', 0.45, 0.6, 1.3, 1.06, 0.007);

  // The front wing: a blade ahead of the nose between two plates.
  body.splitter([[0, 2.12], [0.78, 2.1], [0.92, 1.96], [0.96, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.0], [0.79, 0.14, 2.0], [0.79, 0.18, 2.0], [0, 0.18, 2.0]], { dir: [0, 0, 1] });
  body.fin([[2.12, 0.13], [2.04, 0.34], [1.76, 0.4], [1.74, 0.13]], 0.93, 0.018, wuling ? 'Paint' : 'Trim');
  body.skirts(1.97);
  body.cabin(CABIN);
  body.flares(arches, wuling ? 'Trim' : 'Paint', 0.02);
  body.doorLines(0.68, -0.56);
  body.mirrors(0.08, 0.03);
  if (wuling) {
    // A tall wing on the roof with three uprights, like a handle.
    body.wing([[-1.5, 1.44, 0.03, 0.6], [-1.78, 1.46, 0.035, 0.66]], 'Paint2');
    body.wing([[-1.62, 1.66, 0.025, 0.74], [-1.78, 1.675, 0.045, 0.74], [-2.0, 1.73, 0.025, 0.74]]);
    body.fin([[-1.56, 1.6], [-1.64, 1.71], [-2.03, 1.77], [-2.03, 1.58]], 0.74, 0.018, 'Paint');
    for (const x of [0, 0.42]) body.fin([[-1.42, 1.42], [-1.66, 1.65], [-1.86, 1.68], [-1.74, 1.44]], x);
    body.roofScoop(0.06, 1.462, 0.24);
    body.diffuser([0.0, 0.2, 0.4], -2.04, 0.42, 0.32);
    body.valance(0.42, 'Paint', -1.94);
  } else {
    // The 6R4's big box wing round the tail window.
    body.wing([[-1.64, 1.53, 0.025, 0.8], [-1.84, 1.55, 0.05, 0.8], [-2.08, 1.62, 0.025, 0.8]]);
    body.fin([[-1.46, 0.985], [-1.6, 1.5], [-1.66, 1.57], [-2.1, 1.67], [-2.1, 1.4], [-1.86, 0.985]], 0.8, 0.018, 'Paint');
    body.fin([[-1.45, 1.42], [-1.68, 1.52], [-1.84, 1.52], [-1.66, 1.42]], 0.32);
    body.roofScoop(0.1, 1.455, 0.13, 0.14);
    body.diffuser([0.16, 0.38, 0.6], -2.08, 0.618, 0.33);
    body.valance(0.618);
  }
  front.finish();
  tail.finish();
  const shape: Shape = wuling
    ? {
        badges: { nose: [0.6, 0.23, 0.133], tail: [0.93, 0.16, 0.0925] },
        nosePlan: [[0.45, 0], [0.8, 0.06]],
        tailPlan: [[0.5, 0], [0.82, 0.05]],
        tailSide: [[0.99, 0], [0.6, 0.04], [0.54, -0.035], [0.35, -0.02]],
        dome: [0.32, 0.38, 0.03],
      }
    : {
        badges: { nose: [0.6, 0.15, 0.15], tail: [0.862, 0.14, 0.14] },
        nosePlan: [[0.12, 0], [0.5, 0.05], [0.8, 0.13]],
        tailPlan: [[0.3, 0], [0.8, 0.09]],
        tailSide: [[0.99, -0.05], [0.95, -0.03], [0.925, 0.03], [0.72, 0.03], [0.62, -0.02], [0.35, 0]],
        dome: [0.22, 0.36, 0.026],
      };
  return body.build(wuling ? 'Wuling6R4' : 'MGMetro6R4', wuling ? { kind: 'spokes', count: 5, width: 0.034, mat: 'Steel' } : { kind: 'spokes', count: 8, width: 0.013, twin: 0.02, mat: 'Rim' }, body.plates(CABIN), shape);
}

export const mgMetro = () => sister(false);
export const wuling = () => sister(true);
