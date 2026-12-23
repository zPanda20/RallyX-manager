// Prints what the load-time fixes found. Run: npx tsx scripts/inspect-car.ts
import * as THREE from 'three';
import { loadCarNode } from './lib/loadCarNode';

const car = await loadCarNode();
for (const b of car.plates.doors) {
  console.log(`board ${b.side}: centre ${b.center.toArray().map((v) => v.toFixed(3))} normal ${b.normal.toArray().map((v) => v.toFixed(3))}`);
}
car.root.traverse((o) => {
  const m = o as THREE.Mesh;
  if (m.isMesh) console.log(`${o.parent?.name}/${(m.material as THREE.Material).name}: ${(m.geometry.index?.count ?? 0) / 3} tris`);
});
