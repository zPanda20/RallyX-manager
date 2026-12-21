/**
 * The livery template layout: one source of truth shared by the projection
 * shader, the template generator, the test livery and the fallback livery.
 *
 * Car space: metres, +Y up, front is +Z, origin on the ground under the car.
 * The car's own left side (driver's left, where Wheel_FL and Wheel_RL sit) is +X.
 *
 * Each panel is an orthographic view of the car from outside, drawn the way you
 * would see it standing on that side, so text painted on any panel reads
 * correctly on the car (never mirrored).
 */

export const TEMPLATE_WIDTH = 2048;
export const TEMPLATE_HEIGHT = 1024;
/** Pixels per metre. The same on every panel. */
export const PX_PER_M = 230;

export type PanelId = 'left' | 'right' | 'top' | 'front' | 'rear';
type Vec3 = readonly [number, number, number];

export interface Panel {
  id: PanelId;
  label: string;
  /** Outward direction of the faces that use this panel (car space). */
  normal: Vec3;
  /** Car-space direction that points right in the image. */
  uAxis: Vec3;
  /** Car-space direction that points down in the image. */
  vAxis: Vec3;
  /** Smallest u and v (metres) covered by the panel. */
  u0: number;
  v0: number;
  /** Panel size in metres. */
  widthM: number;
  heightM: number;
  /** Top-left corner in template pixels. */
  x: number;
  y: number;
  /** Words for "which way is the front" on the template. */
  hint: string;
}

const LENGTH = 4.3; // z from -2.15 to 2.15
const HEIGHT = 1.65; // y from 0 to 1.65
const WIDTH = 1.95; // x from -0.975 to 0.975

const COL_A = 24;
const COL_B = 1035;
const ROW_1 = 46;
const ROW_2 = 506;

export const PANELS: readonly Panel[] = [
  {
    id: 'left',
    label: 'LEFT SIDE (driver\u2019s left, +X)',
    normal: [1, 0, 0],
    uAxis: [0, 0, -1],
    vAxis: [0, -1, 0],
    u0: -LENGTH / 2,
    v0: -HEIGHT,
    widthM: LENGTH,
    heightM: HEIGHT,
    x: COL_A,
    y: ROW_1,
    hint: '\u2190 FRONT',
  },
  {
    id: 'right',
    label: 'RIGHT SIDE (driver\u2019s right, \u2212X)',
    normal: [-1, 0, 0],
    uAxis: [0, 0, 1],
    vAxis: [0, -1, 0],
    u0: -LENGTH / 2,
    v0: -HEIGHT,
    widthM: LENGTH,
    heightM: HEIGHT,
    x: COL_B,
    y: ROW_1,
    hint: 'FRONT \u2192',
  },
  {
    id: 'top',
    label: 'TOP (looking down, +Y)',
    normal: [0, 1, 0],
    uAxis: [0, 0, 1],
    vAxis: [-1, 0, 0],
    u0: -LENGTH / 2,
    v0: -WIDTH / 2,
    widthM: LENGTH,
    heightM: WIDTH,
    x: COL_A,
    y: ROW_2,
    hint: 'FRONT \u2192   (car\u2019s left side at the top)',
  },
  {
    id: 'front',
    label: 'FRONT (+Z)',
    normal: [0, 0, 1],
    uAxis: [1, 0, 0],
    vAxis: [0, -1, 0],
    u0: -WIDTH / 2,
    v0: -HEIGHT,
    widthM: WIDTH,
    heightM: HEIGHT,
    x: COL_B,
    y: ROW_2,
    hint: 'facing the car',
  },
  {
    id: 'rear',
    label: 'REAR (\u2212Z)',
    normal: [0, 0, -1],
    uAxis: [-1, 0, 0],
    vAxis: [0, -1, 0],
    u0: -WIDTH / 2,
    v0: -HEIGHT,
    widthM: WIDTH,
    heightM: HEIGHT,
    x: COL_B + WIDTH * PX_PER_M + 22,
    y: ROW_2,
    hint: 'behind the car',
  },
];

export function panelById(id: PanelId): Panel {
  return PANELS.find((p) => p.id === id)!;
}

export function panelPixelSize(p: Panel): { w: number; h: number } {
  return { w: p.widthM * PX_PER_M, h: p.heightM * PX_PER_M };
}

/** Car-space point to template pixel (top-left origin) for one panel. */
export function carToTemplate(p: Panel, pt: Vec3): [number, number] {
  const u = pt[0] * p.uAxis[0] + pt[1] * p.uAxis[1] + pt[2] * p.uAxis[2];
  const v = pt[0] * p.vAxis[0] + pt[1] * p.vAxis[1] + pt[2] * p.vAxis[2];
  return [p.x + (u - p.u0) * PX_PER_M, p.y + (v - p.v0) * PX_PER_M];
}

/**
 * Runtime number plates. Door plates sit on the baked door board (measured at
 * load time; these are the measured values, used by the template). The roof
 * plate sits on the flat roof, readable from above with the front pointing up.
 */
export const PLATE_ASPECT = 1.5; // width / height, the same for all plates
export const DOOR_PLATE = { centerY: 0.505, centerZ: -0.36, width: 0.56, height: 0.56 / PLATE_ASPECT };
export const ROOF_PLATE = { y: 1.578, centerZ: -0.82, width: 0.6, height: 0.6 / PLATE_ASPECT };
