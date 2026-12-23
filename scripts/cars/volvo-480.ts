import { CarBody, FRONT_Z, REAR_Z, rect, type CabinSpec, type Pt, type Shape, type WheelStyle } from '../lib/carBody';
import type { CarNode, P } from '../lib/carBuilder';

/**
 * Three sisters on a modern retro Volvo 480: the low wedge nose, the long roof
 * and the tail that is all glass. Each wears its own make's lights of today.
 * Lynk & Co: a light bar with prongs that run back along the bonnet, and a
 * brake light that wraps round onto the flanks.
 * Volvo: Thor's hammers, the slash through the badge, and lights that climb the tail window.
 * Polestar: split lights over a closed nose, and one red bracket across the tail.
 */
type Make = 'lynk' | 'volvo' | 'polestar';

const CABIN: CabinSpec = {
  screenFoot: [0.76, 0.885],
  screenTop: [0.03, 1.34],
  roofTop: [-0.5, 1.372],
  roofEnd: [-1.42, 1.33],
  hatchFoot: [-1.88, 0.975],
  // The rear window runs far back and is cut off at a slant.
  windows: [
    [[0.53, 0.935], [-0.005, 1.295], [-0.44, 1.32], [-0.46, 0.96]],
    [[-0.52, 0.962], [-0.5, 1.32], [-1.14, 1.292], [-1.46, 1.09], [-1.36, 0.99]],
  ],
  width: 0.745,
  lean: 0.34,
  pillar: [[-1.27, 1.3368], [-1.61, 0.972]],
  hatchGlass: [0.92, 0.1, 0.9],
  hatchFrame: 'Trim',
};

const WHEELS: Record<Make, WheelStyle> = {
  lynk: { kind: 'spokes', count: 8, width: 0.012, flare: 2.4, size: 0.278, mat: 'Rim' },
  volvo: { kind: 'spokes', count: 5, width: 0.03, flare: 1.1, size: 0.275, mat: 'Rim' },
  polestar: { kind: 'spokes', count: 4, width: 0.022, flare: 3, size: 0.28, mat: 'Rim' },
};

/** Where each livery's tail logo goes: clear of that car's lights. */
const LIFT: Record<Make, number> = { lynk: 0.18, volvo: 0.14, polestar: 0.2 };

function sister(make: Make): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.655], [1.32, 0.85], [0.72, 0.885], [0, 0.92], [-0.66, 0.95], [-1.23, 0.98], [-1.8, 0.975]],
      shoulderX: [[1.8, 0.795], [1.32, 0.87], [0.98, 0.865], [0.8, 0.785], [-0.66, 0.785], [-0.88, 0.905], [-1.58, 0.91], [-1.78, 0.84]],
      creaseY: [[1.9, 0.49], [1.0, 0.65], [0.72, 0.69], [-0.66, 0.71], [-1.8, 0.68]],
      creaseX: [[1.8, 0.86], [1.32, 0.945], [1.0, 0.94], [0.78, 0.845], [-0.66, 0.845], [-0.88, 0.96], [-1.58, 0.96], [-1.78, 0.885]],
      innerX: [[1.95, 0.57], [1.32, 0.655], [0.72, 0.725], [-0.66, 0.73], [-1.23, 0.72], [-1.8, 0.69]],
      innerY: [[1.95, 0.665], [1.32, 0.8], [0.86, 0.873], [0.72, 0.888], [0, 0.925], [-0.66, 0.955], [-1.8, 0.975]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.965, 1.045], [1.405, 1.57]],
  );
  const { b } = body;
  const front = body.end([[0.79, 0.17, 2.05], [0.79, 0.28, 2.05], [0.78, 0.48, 2.03], [0.77, 0.665, 1.97]], [[0, 3]], 1);
  const tail = body.end([[0.81, 0.32, -1.97], [0.82, 0.42, -1.98], [0.82, 0.62, -1.98], [0.785, 0.975, -1.95]], [[0, 2], [2, 3]], -1, LIFT[make]);
  const arches = [body.arch(FRONT_Z, 0.405, 0.955), body.arch(REAR_Z, 0.41, 0.97)];
  body.shell({
    front,
    tail,
    noseCorner: [[0.865, 0.17, 1.85], [0.88, 0.28, 1.85], [0.875, 0.5, 1.845], [0.805, 0.695, 1.81], body.inner(1.75)],
    tailCorner: [[0.875, 0.32, -1.84], [0.89, 0.42, -1.845], [0.89, 0.63, -1.85], [0.84, 0.975, -1.84], [0.69, 0.975, -1.8]],
    frontArch: arches[0],
    rearArch: arches[1],
    cowl: [0, 0.895, 0.91],
  });
  const shape: Shape = {
    badges: {},
    nosePlan: [[0.16, 0], [0.42, 0.03], [0.62, 0.08], [0.9, 0.2]],
    noseSide: [[0.665, 0], [0.56, -0.005], [0.46, 0.02], [0.4, -0.02], [0.17, -0.03]],
    tailPlan: [[0.25, 0], [0.5, 0.02], [0.7, 0.06], [0.9, 0.16]],
    tailSide: [[0.975, -0.03], [0.94, -0.02], [0.76, 0.02], [0.66, 0.035], [0.6, -0.05], [0.45, -0.05], [0.34, -0.02]],
    dome: [0.3, 0.46, 0.018],
  };

  if (make === 'lynk') {
    // The long light bar: a bright line right across, with two lenses at each end.
    front.pocket([[-0.76, 0.468], [0.76, 0.468], [0.752, 0.54], [0.5, 0.532], [-0.5, 0.532], [-0.752, 0.54]], 0.045);
    front.shape('Headlight', rect(-0.5, 0.508, 0.5, 0.521), 0.006, 0.04);
    for (const x of [0.535, 0.645]) front.shape('Headlight', rect(x, 0.482, x + 0.09, 0.525), -0.004, 0.035);
    // Two prongs over it, and from the outer one a line of light that runs the length of the bonnet.
    front.pocket([[0.47, 0.562], [0.745, 0.562], [0.735, 0.652], [0.43, 0.652]], 0.04);
    for (const x of [0.5, 0.625]) front.shape('Headlight', [[x + 0.022, 0.572], [x + 0.06, 0.572], [x + 0.03, 0.645], [x - 0.012, 0.645]], 0.008, 0.045);
    const line = [1.93, 1.75, 1.55, 1.32, 1.05];
    const run = (mat: string, in0: number, in1: number, out: number, upTo: number) => {
      const at = (z: number, d: number, y: number): P => {
        const [x, h] = body.inner(z);
        return [x + d, h + y, z];
      };
      const ring = (z: number): P[] => [at(z, in0, -0.03), at(z, in1, -0.03), at(z, in1, out), at(z, in0, out)];
      for (let i = 1; i < upTo; i++) b.hexa(mat, [...ring(line[i - 1]), ...ring(line[i])]);
    };
    run('Dark', -0.05, 0.045, 0.012, line.length);
    run('Headlight', -0.012, 0.014, 0.022, line.length);
    front.pocket([[-0.56, 0.215], [0.56, 0.215], [0.46, 0.37], [-0.46, 0.37]], 0.06);
    for (const y of [0.25, 0.285, 0.32]) front.shape('Trim', rect(-0.48, y, 0.48, y + 0.012), -0.012, 0.03);
    // The upright slots at the corners.
    front.pocket([[0.69, 0.23], [0.735, 0.23], [0.75, 0.26], [0.75, 0.4], [0.735, 0.43], [0.69, 0.43], [0.675, 0.4], [0.675, 0.26]], 0.05);

    // The brake light: dashes across the tail that carry on round the corners to behind the wheels.
    tail.pocket([[-0.795, 0.79], [0.795, 0.79], [0.785, 0.87], [-0.785, 0.87]], 0.035);
    for (let k = 0; k < 8; k++) tail.shape('Taillight', rect(0.085 + k * 0.086, 0.832, 0.153 + k * 0.086, 0.85), 0.006, 0.04);
    for (const x of [0.46, 0.535]) tail.shape('Taillight', [[x, 0.798], [x + 0.05, 0.798], [x + 0.03, 0.85], [x - 0.02, 0.85]], 0.012, 0.045);
    const flank = (mat: string, y0: number, y1: number, out: number, zs: Pt[]) => {
      for (const [z0, z1] of zs) {
        const x = (z: number, y: number) => (z > -1.78 ? 0.885 + ((z + 1.78) / 0.2) * 0.075 : 0.893 - ((-1.78 - z) / 0.18) * 0.062) - ((y - 0.68) / 0.295) * 0.047 + out;
        const ring = (z: number): P[] => [[x(z, y0), y0, z], [x(z, y1), y1, z], [x(z, y1) - 0.05, y1, z], [x(z, y0) - 0.05, y0, z]];
        b.hexa(mat, [...ring(z0), ...ring(z1)]);
      }
    };
    flank('Dark', 0.79, 0.87, 0.008, [[-1.58, -1.78], [-1.78, -1.965]]);
    flank('Taillight', 0.832, 0.85, 0.016, [[-1.61, -1.68], [-1.7, -1.77], [-1.79, -1.86], [-1.88, -1.95]]);
    shape.badges = { nose: [0.6, 0.36, 0.055], tail: [0.725, 0.4, 0.06] };
    for (const x of [0.5, 0.62]) body.pipe(b, x, 0.415, 0.05, -2.06);
  }

  if (make === 'volvo') {
    // Thor's hammer: a bar of light with its head at the corner, and a slot with two dashes under it.
    front.pocket([[0.4, 0.548], [0.6, 0.545], [0.62, 0.52], [0.762, 0.52], [0.748, 0.654], [0.63, 0.654], [0.61, 0.612], [0.4, 0.6]], 0.045);
    front.shape('Headlight', [[0.415, 0.565], [0.645, 0.565], [0.65, 0.535], [0.742, 0.535], [0.732, 0.645], [0.645, 0.645], [0.64, 0.592], [0.415, 0.586]], 0.008, 0.05);
    front.pocket(rect(0.67, 0.355, 0.765, 0.485), 0.045);
    for (const y of [0.385, 0.435]) front.shape('Headlight', rect(0.685, y, 0.75, y + 0.012), 0, 0.04);
    // The slash across the nose that holds the badge.
    front.shape('Steel', [[-0.2, 0.478], [-0.188, 0.468], [0.2, 0.62], [0.188, 0.63]], 0.012, 0.03);
    const mouth: Pt[] = [[-0.6, 0.215], [0.6, 0.215], [0.6, 0.29], [0.42, 0.405], [-0.42, 0.405], [-0.6, 0.29]];
    front.pocket(mouth, 0.06);
    for (const y of [0.255, 0.3, 0.345]) front.shape('Trim', rect(-0.4, y, 0.4, y + 0.018), -0.01, 0.035);
    front.shape('Steel', rect(-0.44, 0.196, 0.44, 0.207), 0.012, 0.03);

    // Tall brackets at the corners, and dashes that climb the edge of the tail window over them.
    tail.pocket([[0.6, 0.69], [0.63, 0.665], [0.8, 0.665], [0.775, 0.955], [0.6, 0.955]], 0.035);
    tail.shape('Taillight', [[0.625, 0.71], [0.645, 0.685], [0.785, 0.685], [0.765, 0.94], [0.62, 0.94], [0.62, 0.915], [0.742, 0.915], [0.757, 0.71]], 0.008, 0.04);
    for (let k = 0; k < 4; k++) tail.shape('Taillight', rect(0.66, 0.735 + k * 0.042, 0.72, 0.757 + k * 0.042), -0.008, 0.028);
    const edge = (t: number, u: number, out: number): P => {
      const y = 0.975 + 0.355 * t;
      const x = (0.745 - 0.34 * (y - 0.885)) * u;
      return [x, y + out * 0.79, -1.88 - 0.05 * (1 - u * u) * (1 - t) + 0.46 * t - out * 0.61];
    };
    const climb = (mat: string, t0: number, t1: number, u0: number, u1: number, out: number) =>
      body.aero.hexa(mat, [edge(t0, u0, -0.02), edge(t0, u1, -0.02), edge(t0, u1, out), edge(t0, u0, out), edge(t1, u0, -0.02), edge(t1, u1, -0.02), edge(t1, u1, out), edge(t1, u0, out)]);
    climb('Dark', 0.06, 0.8, 0.86, 0.985, 0.014);
    for (let k = 0; k < 5; k++) climb('Taillight', 0.1 + k * 0.135, 0.195 + k * 0.135, 0.895, 0.955, 0.024);
    shape.badges = { nose: [0.549, 0.15, 0.15], tail: [0.86, 0.13, 0.13] };
    body.pipe(b, 0.55, 0.415, 0.062, -2.07);
  }

  if (make === 'polestar') {
    // Split lights: a blade that flicks up at the corner, and a long hook of light under it.
    front.pocket([[0.32, 0.57], [0.745, 0.565], [0.732, 0.655], [0.672, 0.655], [0.645, 0.612], [0.32, 0.605]], 0.045);
    front.shape('Headlight', [[0.33, 0.581], [0.7, 0.579], [0.727, 0.65], [0.698, 0.65], [0.674, 0.597], [0.33, 0.595]], 0.008, 0.05);
    front.pocket([[0.42, 0.502], [0.69, 0.495], [0.705, 0.335], [0.765, 0.335], [0.758, 0.545], [0.42, 0.535]], 0.04);
    front.shape('Headlight', [[0.43, 0.51], [0.7, 0.505], [0.717, 0.345], [0.755, 0.345], [0.748, 0.535], [0.43, 0.526]], 0.01, 0.05);
    // A closed nose with a low, wide mouth and two small fins in it.
    const mouth: Pt[] = [[-0.52, 0.215], [0.52, 0.215], [0.56, 0.3], [0.5, 0.375], [-0.5, 0.375], [-0.56, 0.3]];
    front.pocket(mouth, 0.06);
    for (const y of [0.262, 0.308]) front.shape('Trim', rect(-0.49, y, 0.49, y + 0.012), -0.012, 0.03);
    front.shape('Paint', [[0.1, 0.205], [0.17, 0.205], [0.115, 0.3], [0.095, 0.3]], 0.02, 0.07);

    // One red bracket: a line across the tail that turns up and back in at the ends.
    tail.pocket([[-0.79, 0.735], [0.79, 0.735], [0.772, 0.92], [0.47, 0.92], [0.55, 0.88], [0.56, 0.785], [-0.56, 0.785], [-0.55, 0.88], [-0.47, 0.92], [-0.772, 0.92]], 0.035);
    tail.shape('Taillight', [[0, 0.752], [0.778, 0.752], [0.763, 0.908], [0.51, 0.908], [0.535, 0.892], [0.742, 0.892], [0.755, 0.77], [0, 0.77]], 0.008, 0.04);
    tail.shape('Taillight', [[-0.778, 0.752], [0, 0.752], [0, 0.77], [-0.755, 0.77], [-0.742, 0.892], [-0.535, 0.892], [-0.51, 0.908], [-0.763, 0.908]], 0.008, 0.04);
    tail.shape('Taillight', [[0.61, 0.79], [0.725, 0.79], [0.717, 0.872], [0.61, 0.872]], -0.012, 0.022);
    shape.badges = { nose: [0.6, 0.12, 0.12], tail: [0.855, 0.13, 0.13] };
  }

  // The lower bumper: black, with room for the pipes of the two that have an engine.
  tail.pocket([[-0.74, 0.335], [0.74, 0.335], [0.77, 0.43], [0.7, 0.505], [0.38, 0.505], [0.3, 0.45], [-0.3, 0.45], [-0.38, 0.505], [-0.7, 0.505], [-0.77, 0.43]], 0.045, 'Trim', 'Trim');
  if (make === 'polestar') for (const x of [0.42, 0.5, 0.58, 0.66]) tail.shape('Trim', rect(x, 0.36, x + 0.02, 0.47), 0, 0.04);

  body.splitter([[0, 2.13], [0.72, 2.09], [0.88, 1.96], [0.93, 1.75], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.77, 0.14, 2.03], [0.77, 0.18, 2.03], [0, 0.18, 2.03]], { dir: [0, 0, 1] });
  body.skirts(2.0);
  body.cabin(CABIN);
  body.roofScoop(-0.04, 1.392, 0.15);
  body.flares(arches, 'Paint', 0.026);
  body.doorLines(0.68, -0.5);
  body.mirrors(0.05, -0.025);
  // The roof carries on into a slim black blade.
  body.wing([[-1.34, 1.352, 0.02, 0.555], [-1.54, 1.35, 0.03, 0.585], [-1.72, 1.368, 0.015, 0.585]]);
  for (const x of [0.2, 0.5]) body.fin([[-1.42, 1.34], [-1.66, 1.35], [-1.64, 1.32], [-1.5, 1.25]], x, 0.016);
  body.diffuser([0.14, 0.34, 0.54], -2.06, 0.62, 0.32);
  body.valance(0.62, 'Trim', -1.93);
  front.finish();
  tail.finish();
  const name = { lynk: 'LynkCo', volvo: 'Volvo480', polestar: 'Polestar' }[make];
  return body.build(name, WHEELS[make], body.plates(CABIN), shape);
}

export const lynkCo = () => sister('lynk');
export const volvo480 = () => sister('volvo');
export const polestar = () => sister('polestar');
