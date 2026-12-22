import * as THREE from 'three';
import { addLighting } from '../track/night';
import type { Track } from '../track/track';
import { readScenery } from '../track/scenery';
import { buildTrackScene, type TrackScene } from '../track/trackScene';

/** Renderer, scene, sky, lights and the built track: shared by the track preview and the race view. */
export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  built: TrackScene;
  /** How bright dust and smoke should look (they aren't lit): 1 by day, less at night. */
  particleLight: number;
  /** Point the sun's shadow box at an area (half-size in metres). */
  shadowAt(focus: THREE.Vector3, halfSize: number): void;
  /** Match the canvas size; call every frame. */
  resize(): void;
}

export function createStage(canvas: HTMLCanvasElement, track: Track, teamColours: [string, string][]): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  // Neutral keeps painted livery colours close to what was painted.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const theme = readScenery(track.def).theme;
  const { sun, sunDir, particles } = addLighting(scene, theme);

  const built = buildTrackScene(track, { teamColours });
  scene.add(built.group);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 6000);
  let lastSize = -1;

  return {
    renderer,
    scene,
    camera,
    built,
    particleLight: particles,
    shadowAt(focus, halfSize) {
      const c = sun.shadow.camera;
      if (halfSize !== lastSize) {
        c.left = -halfSize;
        c.right = halfSize;
        c.top = halfSize;
        c.bottom = -halfSize;
        c.near = 1;
        c.far = 900;
        c.updateProjectionMatrix();
        lastSize = halfSize;
      }
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 400);
    },
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const pr = renderer.getPixelRatio();
      if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
    },
  };
}

/** Make every mesh under an object cast shadows. */
export function castShadows(o: THREE.Object3D) {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = true;
  });
}

/** Save the canvas as docs/screenshots/<name>.png through the dev server. */
export async function captureCanvas(renderer: THREE.WebGLRenderer, render: () => void, name: string) {
  render();
  const blob = await new Promise<Blob>((res) => renderer.domElement.toBlob((b) => res(b!), 'image/png'));
  const r = await fetch(`/__screenshot?name=${name}`, { method: 'POST', body: blob });
  if (!r.ok) throw new Error(`saving ${name} failed`);
  return name;
}
