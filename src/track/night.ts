/**
 * Racing at night. A theme with a `night` entry is lit by floodlights instead of
 * the sun, and everything here is built to cost next to nothing per frame:
 *
 * - The lights themselves are not three.js lights. How much floodlight reaches
 *   each spot is worked out once, into a small plan-view texture (the flood
 *   map), and every standard material looks it up. So cars run through pools of
 *   light and the desert beyond falls away into the dark, with only two
 *   directional lights in the scene, one of them casting shadows.
 * - Every lamp's glow is a point in one draw call.
 *
 * Tracks without `night` never touch any of this and look as they always have.
 */
import * as THREE from 'three';
import { lightCarLamps } from '../car/raceCar';
import type { Weather } from '../sim/types';
import type { Theme } from './scenery';
import { LOOKS } from './weatherLook';

/** Collects pools of light, then bakes them into the flood map. */
export class FloodField {
  private pools: { x: number; z: number; r: number; c: THREE.Color }[] = [];

  /** A round pool of light: `strength` 1 is as bright as the middle of the track. */
  pool(x: number, z: number, r: number, colour: string, strength: number) {
    this.pools.push({ x, z, r, c: new THREE.Color(colour).multiplyScalar(strength) });
  }

  /**
   * Work out the map over a rectangle and hand it to the materials. The road and
   * its verges get an even wash (`roadDist` is the distance to the road's edge),
   * with the pools on top; `ambient` is what is left in the dark.
   */
  bake(rect: { x0: number; z0: number; x1: number; z1: number }, roadDist: (x: number, z: number) => number, night: NonNullable<Theme['night']>) {
    const N = 320;
    const [w, d] = [rect.x1 - rect.x0, rect.z1 - rect.z0];
    const rgb = new Float32Array(N * N * 3);
    const wash = new THREE.Color(night.flood);
    const dark = new THREE.Color(night.ambient);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const [x, z] = [rect.x0 + ((i + 0.5) / N) * w, rect.z0 + ((j + 0.5) / N) * d];
        const rd = Math.max(0, roadDist(x, z) - 6);
        const e = 0.74 * Math.exp(-((rd / 38) ** 2)) + 0.1 * Math.exp(-rd / 90);
        const o = (j * N + i) * 3;
        rgb[o] = dark.r + wash.r * e;
        rgb[o + 1] = dark.g + wash.g * e;
        rgb[o + 2] = dark.b + wash.b * e;
      }
    for (const p of this.pools) {
      const reach = p.r * 2.4;
      const i0 = Math.max(0, Math.floor(((p.x - reach - rect.x0) / w) * N));
      const i1 = Math.min(N - 1, Math.ceil(((p.x + reach - rect.x0) / w) * N));
      const j0 = Math.max(0, Math.floor(((p.z - reach - rect.z0) / d) * N));
      const j1 = Math.min(N - 1, Math.ceil(((p.z + reach - rect.z0) / d) * N));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = rect.x0 + ((i + 0.5) / N) * w - p.x;
          const dz = rect.z0 + ((j + 0.5) / N) * d - p.z;
          const e = Math.exp(-(dx * dx + dz * dz) / (p.r * p.r));
          const o = (j * N + i) * 3;
          rgb[o] += p.c.r * e;
          rgb[o + 1] += p.c.g * e;
          rgb[o + 2] += p.c.b * e;
        }
    }
    // Stored as a square root of half the light, so the dark end keeps its steps.
    const data = new Uint8Array(N * N * 4);
    for (let k = 0; k < N * N; k++) {
      for (let c = 0; c < 3; c++) data[k * 4 + c] = Math.round(255 * Math.sqrt(Math.min(1, rgb[k * 3 + c] / 2)));
      data[k * 4 + 3] = 255;
    }
    const map = new THREE.DataTexture(data, N, N);
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    installFloodMap(map, new THREE.Vector4(rect.x0, rect.z0, 1 / w, 1 / d));
  }
}

let installed = false;

/**
 * Teach the standard materials to read the flood map, by adding it to three's
 * shader library. It has to happen before the first frame, while no material is
 * compiled yet. A page shows one track (changing track reloads it), so there is
 * nothing to undo.
 */
function installFloodMap(map: THREE.Texture, rect: THREE.Vector4) {
  for (const lib of [THREE.ShaderLib.standard, THREE.ShaderLib.physical]) Object.assign(lib.uniforms, { floodMap: { value: map }, floodRect: { value: rect } });
  if (installed) return;
  installed = true;
  const chunks = THREE.ShaderChunk as Record<string, string>;
  chunks.lights_physical_pars_fragment += /* glsl */ `
uniform sampler2D floodMap;
uniform vec4 floodRect;
`;
  chunks.lights_fragment_end += /* glsl */ `
#ifdef STANDARD
{
  // The view matrix only turns and moves, so its transpose turns back to the world.
  vec3 floodPos = cameraPosition - vViewPosition * mat3( viewMatrix );
  vec3 flood = texture2D( floodMap, ( floodPos.xz - floodRect.xy ) * floodRect.zw ).rgb;
  flood *= flood * 2.0;
  // The masts shine down: what stands above them is left in the dark.
  flood *= 1.0 - 0.9 * smoothstep( 26.0, 62.0, floodPos.y );
  reflectedLight.directDiffuse *= flood;
  reflectedLight.directSpecular *= flood;
  reflectedLight.indirectDiffuse *= flood;
}
#endif
`;
}

/** Every lamp's glow, as one cloud of soft points. */
export class Glows {
  private pos: number[] = [];
  private col: number[] = [];
  private size: number[] = [];

  /** A glow `size` m across at a lamp. */
  add(x: number, y: number, z: number, size: number, colour: THREE.ColorRepresentation, strength = 1) {
    const c = new THREE.Color(colour).multiplyScalar(strength).convertLinearToSRGB();
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    this.size.push(size);
  }

  build(): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.Float32BufferAttribute(this.size, 1));
    const view = { value: 600 };
    const m = new THREE.ShaderMaterial({
      uniforms: { view },
      vertexShader: /* glsl */ `
attribute vec3 tint;
attribute float size;
uniform float view;
varying vec3 vTint;
void main() {
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  // Stand a little proud of the lamp it belongs to.
  mv.xyz *= 1.0 - min( 0.5, 1.2 / max( 1.0, -mv.z ) );
  gl_Position = projectionMatrix * mv;
  float px = size * view / max( 0.5, -mv.z );
  // Far lamps stay a dot, and dim instead of shrinking away.
  gl_PointSize = clamp( px, 2.5, 420.0 );
  vTint = tint * clamp( px / 2.5, 0.35, 1.0 );
}`,
      fragmentShader: /* glsl */ `
varying vec3 vTint;
void main() {
  float d = length( gl_PointCoord - 0.5 ) * 2.0;
  if ( d > 1.0 ) discard;
  float halo = ( 1.0 - d ) * ( 1.0 - d );
  gl_FragColor = vec4( vTint * ( 0.42 * halo * halo + 0.95 * smoothstep( 0.24, 0.05, d ) ), 1.0 );
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const p = new THREE.Points(g, m);
    p.name = 'LampGlows';
    p.frustumCulled = false;
    // Keep the glows the right size for the picture's height and the lens.
    p.onBeforeRender = (renderer, _s, camera) => {
      view.value = (renderer.domElement.height / 2) * camera.projectionMatrix.elements[5];
    };
    return p;
  }
}

/** The night sky: near black overhead, with the glow of the city along the horizon. */
export function buildNightSky(group: THREE.Group, night: NonNullable<Theme['night']>, [cx, cy, cz]: [number, number, number]) {
  const g = new THREE.SphereGeometry(5000, 24, 20);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const [low, high] = [new THREE.Color(night.horizon), new THREE.Color(night.zenith)];
  for (let i = 0; i < p.count; i++) {
    c.copy(low).lerp(high, Math.min(1, Math.pow(Math.max(0, p.getY(i) / 5000) * 1.7, 0.6)));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(cx, cy, cz);
  sky.renderOrder = -1;
  sky.name = 'NightSky';
  group.add(sky);
}

export interface Lighting {
  /** The light that casts the shadows: the sun, or the main bank of floodlights. */
  sun: THREE.DirectionalLight;
  /** Unit vector towards it. */
  sunDir: THREE.Vector3;
  /** How bright unlit things (dust, smoke) should look: 1 by day. */
  particles: number;
}

/** Sky, fog and lights for a track's theme (from themeIn() when it isn't dry). Shared by the race view and the track preview. */
export function addLighting(scene: THREE.Scene, theme: Theme, weather: Weather = 'dry'): Lighting {
  const night = theme.night;
  scene.background = new THREE.Color(theme.sky);
  scene.fog = night ? new THREE.Fog(theme.sky, 250, 2200) : new THREE.Fog(theme.sky, 500, 3300);
  const sky = night ? new THREE.HemisphereLight('#dfe8ff', theme.bounce, 1.15) : new THREE.HemisphereLight('#e4edf5', theme.bounce, 1.25);
  scene.add(sky);
  const sun = night ? new THREE.DirectionalLight('#f4f6ff', 2.5) : new THREE.DirectionalLight('#fff4e2', 2.4);
  const sunDir = night ? new THREE.Vector3(-0.5, 0.72, 0.5).normalize() : new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  if (night) {
    lightCarLamps();
    // The masts across the track: they fill the shadows from the other side.
    sun.shadow.intensity = 0.72;
    const fill = new THREE.DirectionalLight('#ffeeda', 1.0);
    fill.position.set(0.6, 0.55, -0.6);
    scene.add(fill);
  }
  if (weather !== 'dry') {
    const look = LOOKS[weather];
    (scene.fog as THREE.Fog).near = look.fog[0];
    (scene.fog as THREE.Fog).far = look.fog[1];
    if (!night) {
      sun.color.set('#f2f4f5');
      sun.intensity = look.sun;
      sun.shadow.intensity = look.shadow;
      sky.color.set('#dfe5ea');
      sky.intensity = look.ambient;
    }
    // Lights on in the rain.
    if (weather === 'wet' && !night) lightCarLamps();
  }
  return { sun, sunDir, particles: night ? 0.62 : weather === 'wet' ? 0.86 : 1 };
}
