/**
 * Roads that are flat from side to side. A track can give each route a height
 * profile (`elevation.profiles`), and the ground on and beside the road then
 * follows it instead of the plain hillside. No three.js: the sim uses it too.
 *
 * The height at a spot is an average of the road heights around it, each
 * weighted by its distance to a high power. On a road the nearest metres of it
 * decide, whichever side of the centreline you stand on; between two roads the
 * ground runs smoothly from one to the other; further off the hillside takes over.
 *
 * A route can also lean to the side along the way (`elevation.tilts`): each road
 * height then stands for a tilted piece of road instead of a level one.
 */
import type { PathId } from './trackTypes';
import type { TrackPath } from './trackPath';

/** Road further away than this has no say (m). */
const REACH = 26;
/** Spacing of the road heights used (m). */
const STEP = 2;
/** Softens the weights close to the centreline (m²), so a steep road stays smooth lengthways. */
const NEAR = 9;
/** Where the hillside and the road count the same: about this far from the centreline (m). */
const SHOULDER = 15;
/** A leaning road goes on rising or falling this far to each side of its centreline, then stays level (m). */
const TILT_REACH = 15;

/** Share of a road height at squared distance d2. Only + − × ÷, so it is the same in every browser. */
function weight(d2: number): number {
  const fade = 1 - d2 / (REACH * REACH);
  const q = NEAR / (NEAR + d2);
  return q * q * q * q * fade * fade;
}

export class RoadProfile {
  private readonly x0: number;
  private readonly z0: number;
  private readonly nx: number;
  private readonly nz: number;
  /** Per cell of REACH m: the road points in it, as x, z, height in turn. */
  private readonly cells: number[][];
  /** The same for the road points that lean, as x, z, and the lean towards +x and +z (m per m). */
  private readonly leans: number[][] | null;
  /** The hillside's weight against the roads'. */
  private readonly hill: number;

  constructor(paths: Record<PathId, TrackPath>, profiles: Partial<Record<PathId, number[]>>, skip: (path: PathId, s: number) => boolean = () => false, tilts?: Partial<Record<PathId, number[]>>) {
    const points: [number, number, number][] = [];
    const leaning: [number, number, number, number][] = [];
    for (const [id, heights] of Object.entries(profiles) as [PathId, number[]][]) {
      const path = paths[id];
      const n = Math.round(path.length / STEP);
      // Heights are evenly spaced; a closed route's last one leads back to its first.
      const spans = path.closed ? heights.length : heights.length - 1;
      for (let i = 0; i < (path.closed ? n : n + 1); i++) {
        if (skip(id, (i * path.length) / n)) continue; // on a bridge: not on the ground
        const [x, z] = path.pointAt((i * path.length) / n);
        const at = (i * spans) / n;
        const k = Math.min(spans - 1, Math.floor(at));
        const a = heights[k];
        points.push([x, z, a + (heights[(k + 1) % heights.length] - a) * (at - k)]);
        const tilt = tilts?.[id];
        if (!tilt) continue;
        const lean = tilt[k] + (tilt[(k + 1) % tilt.length] - tilt[k]) * (at - k);
        const q = path.sample((i * path.length) / n);
        if (lean !== 0) leaning.push([x, z, q.tz * lean, -q.tx * lean]); // (tz, -tx) points to the left of the road
      }
    }
    this.x0 = Math.min(...points.map((p) => p[0]));
    this.z0 = Math.min(...points.map((p) => p[1]));
    this.nx = Math.floor((Math.max(...points.map((p) => p[0])) - this.x0) / REACH) + 1;
    this.nz = Math.floor((Math.max(...points.map((p) => p[1])) - this.z0) / REACH) + 1;
    this.cells = Array.from({ length: this.nx * this.nz }, () => []);
    const cellOf = (x: number, z: number) => Math.floor((z - this.z0) / REACH) * this.nx + Math.floor((x - this.x0) / REACH);
    for (const [x, z, h] of points) this.cells[cellOf(x, z)].push(x, z, h);
    this.leans = leaning.length ? this.cells.map(() => []) : null;
    for (const l of leaning) this.leans![cellOf(l[0], l[1])].push(...l);
    // What a straight road's points add up to at SHOULDER m from it.
    let sum = 0;
    for (let u = -REACH; u <= REACH; u += STEP) {
      const d2 = u * u + SHOULDER * SHOULDER;
      if (d2 < REACH * REACH) sum += weight(d2);
    }
    this.hill = sum;
  }

  /** The ground at (x, z), where the hillside alone would be at `base`. */
  heightAt(x: number, z: number, base: number): number {
    const ci = Math.floor((x - this.x0) / REACH);
    const cj = Math.floor((z - this.z0) / REACH);
    let total = 0;
    let sum = 0;
    for (let j = Math.max(0, cj - 1); j <= Math.min(this.nz - 1, cj + 1); j++) {
      for (let i = Math.max(0, ci - 1); i <= Math.min(this.nx - 1, ci + 1); i++) {
        const cell = this.cells[j * this.nx + i];
        for (let k = 0; k < cell.length; k += 3) {
          const dx = x - cell[k];
          const dz = z - cell[k + 1];
          const d2 = dx * dx + dz * dz;
          if (d2 >= REACH * REACH) continue;
          const w = weight(d2);
          total += w;
          sum += w * cell[k + 2];
        }
        if (!this.leans) continue;
        const lean = this.leans[j * this.nx + i];
        for (let k = 0; k < lean.length; k += 4) {
          const dx = x - lean[k];
          const dz = z - lean[k + 1];
          const d2 = dx * dx + dz * dz;
          if (d2 >= REACH * REACH) continue;
          const slope2 = lean[k + 2] * lean[k + 2] + lean[k + 3] * lean[k + 3];
          const max = TILT_REACH * Math.sqrt(slope2);
          sum += weight(d2) * Math.max(-max, Math.min(max, dx * lean[k + 2] + dz * lean[k + 3]));
        }
      }
    }
    return total === 0 ? base : (sum + this.hill * base) / (total + this.hill);
  }
}
