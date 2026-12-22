/**
 * An open coast, from the `coast` scenery tag: the sea, a beach shelving into
 * it, cliffs wherever high ground meets the shore, surf along the sand and a few
 * boats. Render only.
 *
 * Unlike a harbour (harbour.ts) there is no quay: the terrain itself makes the
 * shore. Low ground slopes gently under the water, high ground drops straight
 * into it.
 */
import * as THREE from 'three';
import { FlatBuilder } from './flatBuilder';
import { buildWater, inlandOf } from './harbour';
import { dugout } from './luanda';
import type { CoastTag } from './scenery';

/** Ground higher than this above the water stands as a cliff; anything lower shelves. */
const CLIFF = 7.5;

export interface Coast {
  /** Metres inland from the shore (negative out at sea). */
  inland(x: number, z: number): number;
  /** Height of the terrain here, given the land's own height. */
  terrain(x: number, z: number, land: number): number;
}

export function readCoast(tag: CoastTag): Coast {
  const inland = inlandOf(tag.shore, tag.seaward);
  return {
    inland,
    terrain: (x, z, land) => {
      const d = inland(x, z);
      if (d <= 0) return Math.max(tag.level - 9, tag.level + d * 0.12);
      if (land > tag.level + CLIFF) return land;
      const shelf = tag.level + d * 0.12;
      return Math.min(shelf, Math.max(land, tag.level + 1)); // no pools of sea in the dips of a beach
    },
  };
}

export function buildCoast(group: THREE.Group, tag: CoastTag, coast: Coast, centre: [number, number]) {
  buildWater(group, { level: tag.level, colour: tag.colour ?? '#3f8f9f', chop: 0.3 }, (x, z) => coast.inland(x, z) > 90, centre);

  const fb = new FlatBuilder();
  // Surf: broken white lines a little way out from the sand.
  for (const [out, w, on] of [[1.5, 1.5, 6], [9, 1.1, 4], [17, 0.8, 3]]) {
    for (let i = 0; i + 1 < tag.surf.length; i++) {
      const [a, b] = [tag.surf[i], tag.surf[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(l / 5));
      const [ox, oz] = tag.seaward;
      for (let k = 0; k < n; k++) {
        if ((k + i * 3) % 7 >= on) continue;
        const at = (t: number, d: number): [number, number, number] => {
          const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const wave = d + Math.sin((z + x) / 9 + out) * 1.1;
          return [x + ox * wave, tag.level + 0.24, z + oz * wave];
        };
        fb.quad(at(k / n, out), at((k + 1) / n, out), at((k + 1) / n, out + w), at(k / n, out + w), '#f2f6f4');
      }
    }
  }
  for (const b of tag.boats ?? []) dugout(fb, b.x, b.z, b.yaw, tag.level - 0.1, Math.round(b.x + b.z));
  const mesh = new THREE.Mesh(fb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }));
  mesh.name = 'Surf';
  group.add(mesh);
}
