// Prints what the load-time fixes found. Run: npx tsx scripts/inspect-car.ts
import * as THREE from 'three';
import { loadCarNode } from './lib/loadCarNode';

const car = await loadCarNode();
console.log('hidden digit islands:', car.baked.hiddenDigitIslands, 'triangles:', car.baked.hiddenDigitTriangles);
for (const b of car.baked.boards) {
  console.log(`board ${b.side}: centre ${b.center.toArray().map((v) => v.toFixed(3))} normal ${b.normal.toArray().map((v) => v.toFixed(3))} ${b.width.toFixed(3)} x ${b.height.toFixed(3)} m`);
}
car.root.traverse((o) => {
  const m = o as THREE.Mesh;
  if (m.isMesh) console.log(`${o.parent?.name}/${(m.material as THREE.Material).name}: ${(m.geometry.index?.count ?? 0) / 3} tris`);
});
