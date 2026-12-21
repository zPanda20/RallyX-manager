import * as THREE from 'three';

type V3 = [number, number, number];

/**
 * Collects flat-shaded triangles with a colour per triangle, the same look as
 * the car (no textures, faceted). Builds one non-indexed BufferGeometry.
 */
export class FlatBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private c = new THREE.Color();

  /** Triangle a-b-c, counter-clockwise seen from the side it faces. */
  tri(a: V3, b: V3, c: V3, colour: THREE.ColorRepresentation) {
    this.c.set(colour);
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.col.push(this.c.r, this.c.g, this.c.b);
  }

  /** Quad a-b-c-d (counter-clockwise), as two triangles. */
  quad(a: V3, b: V3, c: V3, d: V3, colour: THREE.ColorRepresentation) {
    this.tri(a, b, c, colour);
    this.tri(a, c, d, colour);
  }

  /** An upright box between two ground points: a wall or barrier segment. */
  wall(x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, height: number, thick: number, side: THREE.ColorRepresentation, top: THREE.ColorRepresentation, sink = 0.4) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * (thick / 2);
    const nz = (dx / l) * (thick / 2);
    const A: V3 = [x0 + nx, y0 - sink, z0 + nz];
    const B: V3 = [x1 + nx, y1 - sink, z1 + nz];
    const C: V3 = [x1 + nx, y1 + height, z1 + nz];
    const D: V3 = [x0 + nx, y0 + height, z0 + nz];
    const E: V3 = [x0 - nx, y0 - sink, z0 - nz];
    const F: V3 = [x1 - nx, y1 - sink, z1 - nz];
    const G: V3 = [x1 - nx, y1 + height, z1 - nz];
    const H: V3 = [x0 - nx, y0 + height, z0 - nz];
    this.quad(A, B, C, D, side);
    this.quad(F, E, H, G, side);
    this.quad(D, C, G, H, top);
    this.quad(E, A, D, H, side);
    this.quad(B, F, G, C, side);
  }

  /** Axis-free box from a centre, yaw (rad about Y), and size. Bottom at y. */
  box(cx: number, y: number, cz: number, yaw: number, w: number, h: number, d: number, colour: THREE.ColorRepresentation, topColour?: THREE.ColorRepresentation) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const p = (lx: number, ly: number, lz: number): V3 => [cx + lx * c + lz * s, y + ly, cz - lx * s + lz * c];
    const hw = w / 2;
    const hd = d / 2;
    const v = [p(-hw, 0, -hd), p(hw, 0, -hd), p(hw, 0, hd), p(-hw, 0, hd), p(-hw, h, -hd), p(hw, h, -hd), p(hw, h, hd), p(-hw, h, hd)];
    this.quad(v[4], v[7], v[6], v[5], topColour ?? colour);
    this.quad(v[3], v[2], v[6], v[7], colour);
    this.quad(v[1], v[0], v[4], v[5], colour);
    this.quad(v[0], v[3], v[7], v[4], colour);
    this.quad(v[2], v[1], v[5], v[6], colour);
  }

  get empty() {
    return this.pos.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
