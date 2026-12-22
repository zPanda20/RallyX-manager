/** A small turntable showing one car in its livery. */
import * as THREE from 'three';
import carUrl from '../../../assets/cars/rally-car-01.glb?url';
import { loadCarTemplate } from '../../car/carModel';
import { RaceCar } from '../../car/raceCar';
import { resolveLivery } from '../../livery/liveries';
import type { DriverDef, TeamDef } from '../../sim/types';

export interface CarView {
  show(driver: DriverDef, team: TeamDef): Promise<void>;
}

/** Null when the browser can't do WebGL; the page works without the car. */
export async function createCarView(canvas: HTMLCanvasElement): Promise<CarView | null> {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#eef4fa', '#59616b', 1.7));
  const sun = new THREE.DirectionalLight('#fff4e2', 2.4);
  sun.position.set(4, 7, 5);
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.9, 64), new THREE.MeshBasicMaterial({ color: '#0b0e12' }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 2.5, 9.6);
  camera.lookAt(0, 0.62, 0);

  const template = await loadCarTemplate(carUrl);
  const turntable = new THREE.Group();
  turntable.rotation.y = 0.75;
  scene.add(turntable);
  let car: RaceCar | null = null;
  let wanted = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const { clientWidth: w, clientHeight: ht } = canvas;
    if (!w || !ht) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== ht) {
      renderer.setSize(w, ht, false);
      camera.aspect = w / ht;
      camera.updateProjectionMatrix();
    }
    if (!still) turntable.rotation.y += Math.min(0.1, (now - last) / 1000) * 0.35;
    last = now;
    renderer.render(scene, camera);
  });

  return {
    async show(driver, team) {
      const turn = ++wanted;
      const next = new RaceCar(template);
      await next.applyLivery(resolveLivery({ driverId: driver.id, teamId: team.id, teamColours: team.colours }));
      next.setNumber(driver.number);
      if (turn !== wanted) return next.dispose(); // another car was picked while this one loaded
      if (car) {
        turntable.remove(car.object);
        car.dispose();
      }
      car = next;
      turntable.add(car.object);
    },
  };
}
