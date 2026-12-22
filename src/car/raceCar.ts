import * as THREE from 'three';
import { LIVERY_MATERIALS, cloneCar, type CarInstance, type CarTemplate, type LiveryMaterialName } from './carModel';
import { createLiveryMaterial, setLiveryTexture } from '../livery/liveryMaterial';
import { NumberPlates, type NumberStyle } from '../livery/numberPlates';
import { textureForLivery, type ResolvedLivery } from '../livery/liveries';

let lampsLit = false;
/** Racing at night: every car built from now on has its lamps lit. */
export function lightCarLamps() {
  lampsLit = true;
}

/** The cars share the template's lamp materials, so lighting those lights them all. */
function lightLamps(template: CarTemplate) {
  template.root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.name === 'Taillight') m.emissive.set('#ff1c10').multiplyScalar(0.8);
    if (m?.name === 'Headlight') m.emissive.set('#fff1d0').multiplyScalar(0.9);
  });
}

/** One car on the grid: shared geometry, its own livery materials and number plates. */
export class RaceCar {
  readonly car: CarInstance;
  readonly plates: NumberPlates;
  readonly materials: Record<LiveryMaterialName, THREE.MeshStandardMaterial>;
  private numberValue: number | string = '';
  private numberStyle: NumberStyle = {};

  constructor(template: CarTemplate) {
    if (lampsLit) lightLamps(template);
    const originals = findOriginalMaterials(template.root);
    this.materials = {} as Record<LiveryMaterialName, THREE.MeshStandardMaterial>;
    for (const name of LIVERY_MATERIALS) this.materials[name] = createLiveryMaterial(originals[name]);
    this.car = cloneCar(template, this.materials);
    this.plates = new NumberPlates(template.baked.boards);
    this.car.root.add(this.plates.group);
  }

  get object(): THREE.Group {
    return this.car.root;
  }

  /** Paint / Paint2 base colours: the fallback colours, also visible through transparent livery pixels. */
  setBaseColours(paint: string, paint2: string) {
    this.materials.Paint.color.set(paint);
    this.materials.Paint2.color.set(paint2);
    this.materials.Stripe.color.set(paint2);
  }

  setLiveryTexture(tex: THREE.Texture | null) {
    for (const name of LIVERY_MATERIALS) setLiveryTexture(this.materials[name], tex);
  }

  async applyLivery(l: ResolvedLivery) {
    this.setBaseColours(l.paint, l.paint2);
    this.setLiveryTexture(await textureForLivery(l));
    this.numberStyle = l.number;
    this.plates.set(this.numberValue, this.numberStyle);
  }

  setNumber(n: number | string, style?: NumberStyle) {
    this.numberValue = n;
    if (style) this.numberStyle = style;
    this.plates.set(this.numberValue, this.numberStyle);
  }

  dispose() {
    this.plates.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
  }
}

function findOriginalMaterials(root: THREE.Object3D) {
  const out = {} as Record<LiveryMaterialName, THREE.MeshStandardMaterial>;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const name = m.material.name as LiveryMaterialName;
    if ((LIVERY_MATERIALS as readonly string[]).includes(name)) out[name] = m.material as THREE.MeshStandardMaterial;
  });
  for (const n of LIVERY_MATERIALS) if (!out[n]) throw new Error(`material ${n} not found on car`);
  return out;
}
