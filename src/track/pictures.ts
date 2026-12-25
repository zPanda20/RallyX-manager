/** Painted pictures on flat quads, for signs and panels in the scenery. Render only. */
import * as THREE from 'three';

type V3 = [number, number, number];

/** A picture painted on a canvas. */
export function texture(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d')!, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Quads that share one picture. Corners as you read it: bottom left, bottom right, top right, top left. */
export class Pictures {
  private pos: number[] = [];
  private uv: number[] = [];
  add([a, b, c, d]: [V3, V3, V3, V3], u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  get empty() {
    return !this.pos.length;
  }
  build(group: THREE.Group, name: string, map: THREE.Texture) {
    if (!this.pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide }));
    m.name = name;
    m.receiveShadow = true;
    group.add(m);
  }
}
