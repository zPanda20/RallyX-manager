import { CarBody, FRONT_Z, REAR_Z, type CabinSpec, type Shape, type Column } from '../lib/carBody';
import { mix, type CarNode, type P } from '../lib/carBuilder';

/**
 * The modern retro Lancia Delta: a wide two-door with a thick raked C-pillar,
 * four ring headlights, a full-width brake bar behind slats, three tailpipes in
 * the middle and covered wheels. Wheels and size match rally-car-01.
 */

const CABIN: CabinSpec = {
  screenFoot: [0.68, 0.885],
  screenTop: [-0.02, 1.36],
  roofTop: [-0.55, 1.378],
  roofEnd: [-1.3, 1.335],
  hatchFoot: [-1.84, 0.97],
  windows: [
    [[0.47, 0.95], [-0.045, 1.302], [-0.49, 1.318], [-0.5, 0.965]],
    [[-0.555, 0.967], [-0.545, 1.32], [-0.87, 1.303], [-1.1, 1.1], [-1.03, 0.985]],
  ],
  width: 0.74,
  lean: 0.35,
  pillar: [[-0.97, 1.3539], [-1.21, 0.955]],
  surround: [[-1.2, 1.3407], [-1.7, 0.965]],
  hatchGlass: [0.9, 0.16, 0.86],
  pillarShift: { back: 0.2, from: 1.07 },
};

export function lanciaDelta(): CarNode {
  const body = new CarBody(
    {
      shoulderY: [[1.95, 0.71], [1.32, 0.88], [0.72, 0.895], [0, 0.925], [-0.66, 0.955], [-1.23, 1.0], [-1.75, 0.985]],
      shoulderX: [[1.8, 0.8], [1.32, 0.875], [0.72, 0.8], [0, 0.785], [-0.66, 0.8], [-1.23, 0.905], [-1.78, 0.85]],
      creaseY: [[1.9, 0.52], [1.0, 0.64], [0.72, 0.69], [-0.66, 0.7], [-1.8, 0.66]],
      creaseX: [[1.8, 0.86], [1.32, 0.93], [0.72, 0.845], [-0.66, 0.845], [-1.23, 0.945], [-1.78, 0.875]],
      innerX: [[1.9, 0.52], [1.32, 0.64], [0.72, 0.72], [-0.66, 0.725], [-1.23, 0.72], [-1.75, 0.66]],
      innerY: [[1.95, 0.72], [1.32, 0.812], [0.86, 0.878], [0.72, 0.9], [0, 0.93], [-0.66, 0.96], [-1.75, 0.985]],
    },
    [[0.2, 0.28], [0.495, 0.505], [0.955, 1.045], [1.4, 1.57]],
  );
  const { b } = body;

  // ---- Lower body ---------------------------------------------------------
  const frontArch = body.arch(FRONT_Z, 0.4, 0.94);
  const rearArch = body.arch(REAR_Z, 0.41, 0.955);

  // The nose, from the middle of the car outwards.
  const nose: Column[] = [
    [0, 2.05, 2.015], [0.34, 2.04, 2.0], [0.7, 1.985, 1.945],
  ].map(([x, z, zTop]): Column => [[x, 0.17, z], [x, 0.26, z + 0.005], [x, 0.5, z], [x, 0.7 - 0.01 * x, zTop], [x, 0.7, zTop]]);
  const noseCorner: Column = [[0.85, 0.17, 1.83], [0.87, 0.26, 1.835], [0.865, 0.52, 1.83], [0.81, 0.725, 1.8], body.inner(1.75)];

  const doors = body.doors();

  // The tail, from the outside to the middle.
  const tailCorner: Column = [[0.86, 0.32, -1.84], [0.885, 0.4, -1.84], [0.88, 0.65, -1.85], [0.83, 0.985, -1.83], [0.64, 0.985, -1.78]];
  const tail: Column[] = [
    [0.71, -2.0, -1.955], [0.34, -2.045, -2.0], [0, -2.05, -2.005],
  ].map(([x, z, zTop]): Column => [[x, 0.32, z + 0.03], [x, 0.4, z], [x, 0.62, z], [x, 0.985, zTop], [x, 0.985, zTop]]);

  body.skin([nose[2], noseCorner, ...frontArch, ...doors, ...rearArch, tailCorner, tail[0]]);
  body.bonnet([nose[2][3], nose[1][3], nose[0][3]], [noseCorner, ...frontArch, doors[0]], [0, 0.905, 0.84]);
  body.deck([...doors, ...rearArch, tailCorner], [tail[0][3], tail[1][3], tail[2][3]]);

  // ---- Face: four ring lights and the grille ----------------------------------
  const ahead: P = [0, 0, 1];
  const [n0, n1, n2] = nose;
  // Two sunken halves: the rib left between them is the Lancia grille bar.
  b.recess('Paint', 'Accent', 'Dark', [n0[2], n1[2], n1[3], n0[3]], [0.06, 0.0, 0.1, 0.05], [0, 0, -0.05], ahead);
  const lamps = b.recess('Paint', 'Trim', 'Dark', [n1[2], n2[2], n2[3], n1[3]], [0.02, 0.06, 0.06, 0.04], [0, 0, -0.05], ahead);
  for (const t of [0.26, 0.74]) {
    const c = mix(mix(lamps[0], lamps[1], t), mix(lamps[3], lamps[2], t), 0.5);
    const at: P = [c[0], c[1], c[2] + 0.055];
    b.ring('Headlight', at, [1, 0, 0], [0, 1, 0], 0.052, 0.082, 12, ahead, [0, 0, -0.055]);
    b.ring('Trim', [at[0], at[1], at[2] - 0.012], [1, 0, 0], [0, 1, 0], 0, 0.053, 8, ahead);
  }
  for (const y of [0.555, 0.6, 0.645]) b.hexa('Trim', [[0.02, y, 1.985], [0.33, y, 1.975], [0.33, y + 0.016, 1.975], [0.02, y + 0.016, 1.985], [0.02, y, 2.015], [0.33, y, 2.005], [0.33, y + 0.016, 2.005], [0.02, y + 0.016, 2.015]]);

  // Bumper: a wide mouth in the middle and a duct at each side.
  for (const [p, q] of [[n0, n1], [n1, n2]]) b.face('Paint', [p[0], q[0], q[1], p[1]], { dir: ahead });
  b.recess('Paint', 'Trim', 'Dark', [n0[1], n1[1], n1[2], n0[2]], [0.02, 0.0, 0.28, 0], [0, 0, -0.07], ahead);
  b.recess('Paint', 'Trim', 'Dark', [n1[1], n2[1], n2[2], n1[2]], [0.02, 0.2, 0.28, 0.12], [0, 0, -0.07], ahead);

  // Splitter with fins, and a lip that runs back to the wheel.
  body.splitter([[0, 2.13], [0.72, 2.1], [0.9, 1.97], [0.95, 1.74], [0.8, 1.7], [0, 1.7]]);
  b.face('Trim', [[0, 0.14, 2.03], [0.7, 0.14, 1.97], [0.7, 0.18, 1.97], [0, 0.18, 2.04]], { dir: ahead });
  b.face('Trim', [[0.7, 0.14, 1.97], [0.86, 0.14, 1.82], [0.86, 0.18, 1.82], [0.7, 0.18, 1.97]], { dir: [1, 0, 1] });
  for (const x of [0.2, 0.52]) b.hexa('Trim', [[x, 0.13, 2.0], [x + 0.014, 0.13, 2.0], [x + 0.014, 0.27, 2.0], [x, 0.27, 2.0], [x, 0.13, 2.11], [x + 0.014, 0.13, 2.11], [x + 0.014, 0.15, 2.09], [x, 0.15, 2.09]]);
  // The end fence of the splitter.
  b.hexa('Trim', [[0.885, 0.13, 1.96], [0.9, 0.13, 1.97], [0.9, 0.3, 1.86], [0.885, 0.3, 1.86], [0.93, 0.13, 1.74], [0.95, 0.13, 1.74], [0.95, 0.34, 1.74], [0.93, 0.34, 1.74]]);

  body.wells([[FRONT_Z, frontArch], [REAR_Z, rearArch]]);
  body.skirts();
  body.cabin(CABIN);
  body.roofScoop(-0.02, 1.4);
  body.flares([frontArch, rearArch], 'Paint');
  body.doorLines(0.64, -0.55);
  body.mirrors();

  // One wide blade that leaves the roof, kicks up at the end and has a fence at each side.
  body.wing([[-1.22, 1.39, 0.03, 0.56], [-1.6, 1.41, 0.045, 0.66], [-1.94, 1.45, 0.035, 0.66], [-2.05, 1.52, 0.02, 0.66]]);
  body.fin([[-1.5, 1.42], [-1.95, 1.5], [-2.07, 1.55], [-2.07, 1.33], [-1.86, 1.27]], 0.66);
  // Stays down to the hatch.
  body.fin([[-1.45, 1.2], [-1.68, 1.39], [-1.84, 1.4], [-1.54, 1.14]], 0.36);

  // ---- Tail: brake bar behind slats, three tailpipes, diffuser ----------------
  const behind: P = [0, 0, -1];
  const [t0, t1, t2] = tail;
  b.recess('Paint', 'Trim', 'Dark', [t0[2], t1[2], t1[3], t0[3]], [0.1, 0, 0.08, 0.06], [0, 0, 0.06], behind, [1]);
  b.recess('Paint', 'Trim', 'Dark', [t1[2], t2[2], t2[3], t1[3]], [0.1, 0, 0.08, 0], [0, 0, 0.06], behind, [1, 3]);
  /** A bar across the tail that follows its shape; `x1` where it stops. */
  const bar = (mat: string, y: number, h: number, deep: number, thick: number) => {
    const face = (x: number, yy: number) => {
      const lean = ((yy - 0.62) / 0.365) * 0.045;
      return (x > 0.34 ? -2.045 + ((x - 0.34) / 0.37) * 0.045 : -2.05 + (x / 0.34) * 0.005) + lean + deep;
    };
    const ring = (x: number): P[] => [[x, y, face(x, y)], [x, y + h, face(x, y + h)], [x, y + h, face(x, y + h) + thick], [x, y, face(x, y) + thick]];
    b.hexa(mat, [...ring(0), ...ring(0.34)]);
    b.hexa(mat, [...ring(0.34), ...ring(0.685)]);
  };
  for (const y of [0.68, 0.735, 0.885, 0.93]) bar('Trim', y, 0.022, 0.0, 0.05);
  bar('Taillight', 0.795, 0.05, 0.008, 0.045);

  // The painted strip under the brake bar, with a duct at each corner.
  for (const r of [0, 1]) b.face('Paint', [t1[r], t2[r], t2[r + 1], t1[r + 1]], { dir: behind });
  b.face('Paint', [t0[0], t1[0], t1[1], t0[1]], { dir: behind });
  b.recess('Paint', 'Trim', 'Dark', [t0[1], t1[1], t1[2], t0[2]], [0.1, 0.45, 0.12, 0.08], [0, 0, 0.06], behind);
  body.pipe(b, 0.13, 0.5, 0.055);
  body.pipe(body.whole, 0, 0.5, 0.048);
  body.diffuser([0.2, 0.766]);

  const shape: Shape = { badges: { nose: [0.6, 0.13, 0.13], tail: [0.82, 0.14, 0.14] }, nosePlan: [[0.34, 0], [0.7, 0.03], [0.9, 0.05]], tailPlan: [[0.34, 0], [0.7, 0.04], [0.9, 0.06]], tailSide: [[1.0, -0.025], [0.96, 0.02], [0.66, 0.02], [0.61, -0.02], [0.4, -0.02]], dome: [0.24, 0.31, 0.024] };
  return body.build('LanciaDelta', { kind: 'covered' }, body.plates(CABIN), shape);
}
