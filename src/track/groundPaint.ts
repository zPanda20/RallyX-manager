/**
 * The `paint` scenery tag: everything painted flat on the ground round a track
 * (run-off, other circuits' tarmac, kerbs, service roads, lawns), drawn once
 * into a texture and laid over the terrain as a single mesh. Render only.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';

type P = [number, number];

/** An area filled with a colour (optionally with stripes that follow its outline inwards), or a line `width` m wide. */
export type PaintShape =
  | { area: P[]; colour: string; stripes?: { width: number; gap: number; colour: string } }
  | { line: P[]; width: number; colour: string; dash?: number[]; dashColour?: string };

export interface PaintTag {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  shapes: PaintShape[];
}

/** Longest side of the texture (px). */
const SIZE = 3072;
const CELL = 5;

export function buildGroundPaint(group: THREE.Group, tag: PaintTag, groundAt: (x: number, z: number) => number, roadDist: (x: number, z: number) => number) {
  const [w, d] = [tag.x1 - tag.x0, tag.z1 - tag.z0];
  const k = SIZE / Math.max(w, d);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(d * k);
  const g = canvas.getContext('2d')!;
  g.scale(k, k);
  g.translate(-tag.x0, -tag.z0);
  g.lineJoin = 'round';
  const trace = (pts: P[], close: boolean) => {
    g.beginPath();
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    if (close) g.closePath();
  };
  for (const s of tag.shapes) {
    if ('area' in s) {
      trace(s.area, true);
      g.fillStyle = s.colour;
      g.fill();
      if (!s.stripes) continue;
      // Bands at a steady distance inside the outline: strokes clipped to it, widest first.
      const { width, gap, colour } = s.stripes;
      g.save();
      g.clip();
      for (let n = 12; n >= 1; n--) {
        const outer = n * (width + gap);
        for (const [edge, c] of [[outer, colour], [outer - width, s.colour]] as [number, string][]) {
          g.lineWidth = edge * 2;
          g.strokeStyle = c;
          g.stroke();
        }
      }
      g.restore();
    } else {
      trace(s.line, false);
      g.lineWidth = s.width;
      g.strokeStyle = s.colour;
      g.stroke();
      if (s.dash) {
        g.setLineDash(s.dash);
        g.strokeStyle = s.dashColour ?? '#c4313a';
        g.stroke();
        g.setLineDash([]);
      }
    }
  }
  // Worn patches, in the low-poly style: big faint facets.
  for (let i = 0; i < 1400; i++) {
    const [x, z, r] = [tag.x0 + hash2(i, 1) * w, tag.z0 + hash2(i, 2) * d, 3 + hash2(i, 3) * 9];
    const a = hash2(i, 4) * 6;
    trace([0, 2.1, 4.2].map((o) => [x + Math.cos(a + o) * r, z + Math.sin(a + o) * r] as P), true);
    g.fillStyle = hash2(i, 5) > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const [nx, nz] = [Math.ceil(w / CELL), Math.ceil(d / CELL)];
  const geo = new THREE.PlaneGeometry(w, d, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate((tag.x0 + tag.x1) / 2, 0, (tag.z0 + tag.z1) / 2);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    // Tucked away under the road, like the terrain below it.
    p.setY(i, groundAt(x, z) + (roadDist(x, z) < -2.5 ? -0.3 : 0.05));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.92 }));
  mesh.name = 'GroundPaint';
  mesh.receiveShadow = true;
  group.add(mesh);
}
