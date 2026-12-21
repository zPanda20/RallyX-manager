import * as THREE from 'three';
import type { Track } from './track';

const _m = new THREE.Matrix4();
const _f = new THREE.Vector3();
const _n = new THREE.Vector3();
const _l = new THREE.Vector3();

/**
 * Put a car on the track surface at plan position (x, z), facing (tx, tz),
 * pitched and rolled to the ground. The car's local +Z is its front and +X
 * its left, so the basis is (left, up, forward).
 */
export function placeOnGround(obj: THREE.Object3D, track: Track, x: number, z: number, tx: number, tz: number, lift = 0.16) {
  const [nx, ny, nz] = track.normalAt(x, z);
  _n.set(nx, ny, nz);
  _f.set(tx, 0, tz);
  _f.addScaledVector(_n, -_f.dot(_n)).normalize();
  _l.crossVectors(_n, _f).normalize();
  _m.makeBasis(_l, _n, _f);
  obj.quaternion.setFromRotationMatrix(_m);
  obj.position.set(x, track.heightAt(x, z) + lift, z);
}
