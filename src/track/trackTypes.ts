/**
 * Track data format (tracks/<id>.json). Plain data, no rendering code, so the
 * race simulation can load it too.
 *
 * Coordinates are metres in plan view: x to the right (east), z down the
 * drawing (south), origin at the start/finish line. Height (y) comes from
 * `elevation`, so the road, the terrain and the simulation all agree on it.
 */

export type SurfaceType = 'asphalt' | 'dirt';
export type PathId = 'main' | 'joker' | 'start';

export interface PathRef {
  path: PathId;
  /** Distance along that path (m). Omitted: the nearest point to this path's end. */
  s?: number;
}

export interface TrackPathDef {
  closed: boolean;
  /** Road width (m). */
  width: number;
  /** Control points [x, z] (m), about 6 m apart. A Catmull-Rom spline runs through them. */
  points: [number, number][];
  /** Where an open path leaves another path (joker) ... */
  from?: PathRef;
  /** ... and where it joins one (joker, start). */
  to?: PathRef;
}

export interface SurfaceRun {
  from: number;
  to: number;
  type: SurfaceType;
}

export interface ElevationDef {
  /** h = h0 + dhdx * x + dhdz * z */
  plane: { h0: number; dhdx: number; dhdz: number };
  /** Smooth bumps (h > 0) or hollows (h < 0): h * exp(-(d / r)^2). */
  bumps: { x: number; z: number; r: number; h: number }[];
  /** Jumps: a ridge across the road. */
  ridges?: RidgeDef[];
}

/**
 * A ridge across the road (a jump). Along the travel direction (dirX, dirZ)
 * the ground rises over `up` m to the crest at (x, z), `h` m high, then falls
 * back over `down` m (the landing slope). Full height within `halfWidth` of the
 * crest point across the road, fading out over `edge` m beyond that.
 */
export interface RidgeDef {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  h: number;
  up: number;
  down: number;
  halfWidth: number;
  edge: number;
}

export interface GridDef {
  path: PathId;
  /** Distance (m) from the end of the grid path (the start line) back to the front row. */
  frontRowGap: number;
  rowSpacing: number;
  perRow: number;
  lateralSpacing: number;
  /** Each column further across the grid sits this much further back (m). */
  stagger: number;
  /** Which side of the grid pole is on (the inside of the first corner). */
  poleSide: 'left' | 'right';
  slots: number;
}

export interface TrackDef {
  id: string;
  name: string;
  notes?: string;
  metresPerDrawingPx?: number;
  paths: Record<PathId, TrackPathDef>;
  /** Surface runs per path, by distance. Anything not listed is asphalt. */
  surfaces: Partial<Record<PathId, SurfaceRun[]>>;
  elevation: ElevationDef;
  startLine: PathRef;
  grid: GridDef;
  /** Jumps (milestone 3). */
  jumps: { path: PathId; s: number; note?: string }[];
  /** Trackside cameras (milestone 4). */
  cameras: unknown[];
  /** Scenery tags. */
  scenery: { type: string; [key: string]: unknown }[];
}
