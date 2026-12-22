/** The broadcast cameras: where the camera is and what it looks at, each frame. */
import * as THREE from 'three';
import type { Effects } from '../render/effects';
import type { Stage } from '../render/stage';
import { sampleCar, type CarSample } from '../sim/timelineReader';
import { FLAG, type RaceTimeline } from '../sim/types';

export type CamMode = 'chase' | 'heli';

export class CameraRig {
  private mode: CamMode = 'chase';
  private snapNext = true;
  private heading = 0;
  private readonly goal = new THREE.Vector3();
  private readonly lookGoal = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly s = {} as CarSample;

  constructor(
    private readonly stage: Stage,
    private readonly effects: Effects,
  ) {}

  setMode(mode: CamMode) {
    this.mode = mode;
    this.snap();
  }

  /** Cut to the next position instead of moving there. */
  snap() {
    this.snapNext = true;
  }

  update(tl: RaceTimeline, t: number, car: number, dt: number) {
    const { camera, renderer, built } = this.stage;
    const { goal, lookGoal, look, fwd, target } = this;
    const snap = this.snapNext;
    const s = sampleCar(tl, t, car, this.s);
    target.set(s.x, s.y, s.z);
    // Follow the direction of travel, not a spinning car's nose.
    const spinning = (s.flags & FLAG.spinning) !== 0;
    const to = spinning ? this.heading : s.yaw - s.slide * 0.6;
    let dh = to - this.heading;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    this.heading = snap ? to : this.heading + dh * Math.min(1, dt * 4);
    fwd.set(Math.sin(this.heading), 0, Math.cos(this.heading));

    const chase = this.mode === 'chase';
    if (chase) {
      goal.copy(target).addScaledVector(fwd, -8.8);
      goal.y = Math.max(goal.y, built.groundAt(goal.x, goal.z) + 1) + 3.2;
      lookGoal.copy(target).addScaledVector(fwd, 6);
      lookGoal.y += 0.9;
      camera.fov = 55;
    } else {
      // Helicopter: high and to the side of the focus car, looking down at it.
      goal.copy(target).addScaledVector(fwd, -28);
      goal.x += fwd.z * 30;
      goal.y += 42;
      goal.z -= fwd.x * 30;
      lookGoal.copy(target).addScaledVector(fwd, 10);
      camera.fov = 45;
    }
    camera.updateProjectionMatrix();
    this.effects.setViewport(renderer.domElement.height, camera.fov);
    const a = snap ? 1 : 1 - Math.exp(-dt * (chase ? 5 : 1.6));
    camera.position.lerp(goal, a);
    look.lerp(lookGoal, a);
    camera.lookAt(look);
    this.snapNext = false;
    this.stage.shadowAt(target, chase ? 60 : 110);
  }
}
