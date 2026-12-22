/**
 * The bridge where a lap crosses over itself (`elevation.bridge`): ramps with
 * painted walls, an opening for the road underneath, and a name board over it on
 * both sides. The road on top is part of the lap's own ribbon (trackScene.ts).
 * Render only.
 */
import * as THREE from 'three';
import { FlatBuilder } from './flatBuilder';
import { bridgeHeight, ROAD_LIFT, type Track } from './track';
import type { BridgeDef } from './trackTypes';

type V3 = [number, number, number];

const PAINT = ['#e0218a', '#f28c1b', '#f7b71d', '#12a5a0'];
const TRIM = '#fbf3e4';
const STONE = '#c9b08c';
/** Thickness of the deck, road included (m). */
const SLAB = 0.7;
/** Parapets stand this high above the road (m). */
const PARAPET = 0.95;
/** Half the opening, along the bridge (m). It leaves a little room beside a 16 m road that crosses at a slight angle. */
const OPENING = 10.4;

export function buildBridge(group: THREE.Group, track: Track, b: BridgeDef, mat: THREE.Material, groundAt: (x: number, z: number) => number) {
  const fb = new FlatBuilder();
  const edge = track.paths.main.width / 2;
  const outer = edge + 0.8;
  const plan = (u: number, v: number): [number, number] => [b.x + b.dirX * u - b.dirZ * v, b.z + b.dirZ * u + b.dirX * v];
  const deck = (u: number) => (bridgeHeight(b, ...plan(u, 0)) ?? b.base) + ROAD_LIFT.main;
  const p = (u: number, v: number, y: number): V3 => [plan(u, v)[0], y, plan(u, v)[1]];
  const foot = (u: number, v: number) => groundAt(...plan(u, v)) - 0.8;
  const from = -b.flat / 2 - b.up;
  const to = b.flat / 2 + b.down;

  // Whole metres of wall that meet the edges of the opening exactly.
  const cuts = (a: number, z: number) => Array.from({ length: Math.round((z - a) / 2) + 1 }, (_, i) => a + ((z - a) * i) / Math.round((z - a) / 2));
  const us = [...cuts(from, -OPENING), ...cuts(-OPENING, OPENING).slice(1), ...cuts(OPENING, to).slice(1)];
  for (let i = 0; i + 1 < us.length; i++) {
    const [u0, u1] = [us[i], us[i + 1]];
    const um = (u0 + u1) / 2;
    const open = Math.abs(um) < OPENING;
    const colour = PAINT[(((Math.floor((um - from) / 6) % PAINT.length) + PAINT.length) % PAINT.length)];
    const [y0, y1] = [deck(u0), deck(u1)];
    for (const side of [-1, 1]) {
      const [vi, vo] = [side * (edge + 0.1), side * outer];
      const low = (u: number, y: number) => (open ? y - SLAB : Math.min(foot(u, vo), y - 0.4));
      // Outside face, a pale band along the road's level, the top, and the inside face.
      fb.quad(p(u0, vo, low(u0, y0)), p(u1, vo, low(u1, y1)), p(u1, vo, y1 + PARAPET), p(u0, vo, y0 + PARAPET), colour);
      const band = vo + side * 0.06;
      fb.quad(p(u0, band, y0 - 0.16), p(u1, band, y1 - 0.16), p(u1, band, y1 + 0.1), p(u0, band, y0 + 0.1), TRIM);
      fb.quad(p(u0, vo, y0 + PARAPET), p(u1, vo, y1 + PARAPET), p(u1, vi, y1 + PARAPET), p(u0, vi, y0 + PARAPET), TRIM);
      fb.quad(p(u0, vi, y0 - 0.2), p(u1, vi, y1 - 0.2), p(u1, vi, y1 + PARAPET), p(u0, vi, y0 + PARAPET), i % 2 ? TRIM : colour);
    }
    if (open) fb.quad(p(u0, -outer, y0 - SLAB), p(u1, -outer, y1 - SLAB), p(u1, outer, y1 - SLAB), p(u0, outer, y0 - SLAB), '#b9a489');
  }
  // Ends of the parapets.
  for (const u of [from, to]) for (const side of [-1, 1]) fb.quad(p(u, side * (edge + 0.1), deck(u) - 0.4), p(u, side * outer, deck(u) - 0.4), p(u, side * outer, deck(u) + PARAPET), p(u, side * (edge + 0.1), deck(u) + PARAPET), TRIM);

  // The walls the deck rests on, in courses of stone, and a painted pillar at each corner.
  const yaw = Math.atan2(b.dirX, b.dirZ);
  for (const e of [-1, 1]) {
    const u = e * OPENING;
    const top = deck(u) - SLAB;
    const n = 9;
    for (let k = 0; k < n; k++) {
      const [v0, v1] = [-outer + (2 * outer * k) / n, -outer + (2 * outer * (k + 1)) / n];
      const lo = Math.min(foot(u, v0), foot(u, v1));
      fb.quad(p(u, v0, lo), p(u, v1, lo), p(u, v1, top), p(u, v0, top), k % 2 ? STONE : '#d6bf9d');
      const stripe = e * (OPENING - 0.05);
      fb.quad(p(stripe, v0, top - 1.1), p(stripe, v1, top - 1.1), p(stripe, v1, top - 0.6), p(stripe, v0, top - 0.6), PAINT[k % PAINT.length]);
    }
    for (const side of [-1, 1]) {
      const [x, z] = plan(e * (OPENING + 0.7), side * (outer + 0.3));
      const lo = foot(e * (OPENING + 0.7), side * (outer + 0.3));
      fb.box(x, lo, z, yaw, 1.3, deck(u) + 1.7 - lo, 1.5, '#e0218a', TRIM);
      fb.box(x, deck(u) + 1.7, z, yaw, 1.7, 0.35, 1.9, '#f7b71d');
      fb.box(x, deck(u) + 2.05, z, yaw, 0.8, 0.8, 0.8, '#12a5a0');
    }
  }
  const m = new THREE.Mesh(fb.build(), mat);
  m.name = 'Walls_Bridge'; // solid to the broadcast's sightlines
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);

  // The name over the opening, on both faces.
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 128];
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#a3125f';
  g.fillRect(0, 0, 1024, 128);
  g.font = '900 104px "Arial Black", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...'MÉXICO'].forEach((c, i) => {
    g.fillStyle = ['#ffffff', '#ffd23f', '#5fe0d3'][i % 3];
    g.fillText(c, 512 + (i - 2.5) * 128, 74);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const board = new THREE.PlaneGeometry(12, 1.5);
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(board, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 }));
    const [x, z] = plan(0, side * (outer + 0.12));
    sign.position.set(x, deck(0) + 0.14, z);
    // Facing away from the bridge.
    sign.rotation.y = Math.atan2(-b.dirZ * side, b.dirX * side);
    sign.name = 'BridgeSign';
    group.add(sign);
  }
}
