/**
 * What damp and wet weather look like: greyer sky and light, nearer haze,
 * darker ground, a road that shines and holds puddles. Render only; what the
 * weather does to the racing is in src/sim/weather.ts.
 *
 * It is made to cost next to nothing. The colours are worked out once, when the
 * track is built. The shine is a few lines added to the road's own shader: it
 * mirrors the sky's colour, not the scene. Dry tracks never touch any of it.
 */
import * as THREE from 'three';
import type { Weather } from '../sim/types';
import type { Theme } from './scenery';

interface Look {
  /** Grey the sky and haze turn towards, and how far. */
  sky: string;
  overcast: number;
  /** Brightness of the ground, the dirt road and the asphalt against a dry day. */
  ground: number;
  dirt: number;
  asphalt: number;
  /** Sun and sky light, and how dark the shadows are. */
  sun: number;
  ambient: number;
  shadow: number;
  /** Where the haze starts and closes in (m). */
  fog: [number, number];
  /** How far mountains, which the haze doesn't reach by itself, fade into the sky. 1 hides them. */
  haze: number;
  /** Water on the road: film all over, and the share of it under puddles. */
  film: number;
  puddles: number;
  /** 1 where the cars have dried the middle of the road, 0 when it is wet all over. */
  dryLine: number;
}

export const LOOKS: Record<Exclude<Weather, 'dry'>, Look> = {
  damp: { sky: '#aab4bd', overcast: 0.7, ground: 0.91, dirt: 0.8, asphalt: 0.78, sun: 1.45, ambient: 1.45, shadow: 0.6, fog: [350, 2700], haze: 0.35, film: 0.75, puddles: 0.24, dryLine: 0.75 },
  wet: { sky: '#8f9aa4', overcast: 0.88, ground: 0.83, dirt: 0.66, asphalt: 0.7, sun: 0.75, ambient: 1.55, shadow: 0.35, fog: [90, 1350], haze: 1, film: 1, puddles: 0.4, dryLine: 0 },
};

/** A track's colours in this weather. */
export function themeIn(theme: Theme, weather: Weather): Theme {
  if (weather === 'dry') return theme;
  const look = LOOKS[weather];
  const c = new THREE.Color();
  /** Darker by eye (so squared for the light itself), and a little greyer. */
  const dim = (hex: string, f: number) => {
    c.set(hex);
    const l = c.r * 0.21 + c.g * 0.72 + c.b * 0.07;
    return `#${c.lerp(new THREE.Color(l, l, l), 0.18).multiplyScalar(f * f).getHexString()}`;
  };
  const grey = (hex: string, to: string, f: number) => `#${c.set(hex).lerp(new THREE.Color(to), f).getHexString()}`;
  const { night } = theme;
  return {
    ...theme,
    sky: night ? grey(theme.sky, '#1a1d24', look.overcast * 0.6) : grey(theme.sky, look.sky, look.overcast),
    dirt: dim(theme.dirt, look.dirt),
    dirtLine: dim(theme.dirtLine, look.dirt),
    verge: dim(theme.verge, look.dirt),
    runoff: dim(theme.runoff, look.dirt),
    grassA: dim(theme.grassA, look.ground),
    grassB: dim(theme.grassB, look.ground),
    heather: dim(theme.heather, look.ground),
    heatherDark: dim(theme.heatherDark, look.ground),
    paddock: dim(theme.paddock, look.asphalt),
    farHills: theme.farHills.map((h) => (night ? h : grey(h, look.sky, look.haze * 0.6))),
    // Low cloud, lit from below by the city.
    night: night && { ...night, horizon: grey(night.horizon, '#3a3a40', look.overcast * 0.7), zenith: grey(night.zenith, '#14161c', look.overcast * 0.8) },
  };
}

/** Asphalt's own colours in this weather. */
export function asphaltIn(hex: string, weather: Weather): string {
  if (weather === 'dry') return hex;
  return `#${new THREE.Color(hex).multiplyScalar(LOOKS[weather].asphalt ** 2).getHexString()}`;
}

/** Fade everything that ignores the fog (the mountains) towards the sky. */
export function hazeBackdrop(group: THREE.Group, sky: string, weather: Weather) {
  if (weather === 'dry') return;
  const f = LOOKS[weather].haze;
  const to = new THREE.Color(sky);
  const c = new THREE.Color();
  const seen = new Set<THREE.Material>();
  // The bright fair-weather clouds are hidden behind the grey ones.
  const puffs = group.getObjectByName('Clouds');
  if (puffs) puffs.visible = false;
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    const material = m.material as THREE.MeshStandardMaterial | undefined;
    if (!m.isMesh || !material?.isMeshStandardMaterial || material.fog) return;
    if (f === 1) {
      m.visible = false;
      return;
    }
    const col = m.geometry.getAttribute('color');
    for (let i = 0; col && i < col.count; i++) {
      c.fromBufferAttribute(col, i).lerp(to, f);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    if (seen.has(material)) return;
    seen.add(material);
    material.emissiveIntensity *= 1 - f;
  });
}

const NOISE = /* glsl */ `
float rxHash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float rxNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rxHash( i ), rxHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( rxHash( i + vec2( 0.0, 1.0 ) ), rxHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
`;

/** A ceiling of cloud: brighter at the horizon, heavier overhead. */
export function buildOvercast(group: THREE.Group, theme: Theme, weather: Weather, [x, y, z]: [number, number, number]) {
  if (weather === 'dry' || theme.night) return;
  const low = new THREE.Color(theme.sky);
  const dark = weather === 'wet' ? 0.5 : 0.68;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { low: { value: low }, high: { value: low.clone().multiplyScalar(dark) } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: /* glsl */ `
uniform vec3 low; uniform vec3 high; varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize( vDir );
  float up = max( d.y, 0.0 );
  // The cloud base as a flat sheet: it closes up towards the horizon.
  vec2 p = d.xz / ( up + 0.12 );
  float n = 0.6 * rxNoise( p * 1.6 ) + 0.28 * rxNoise( p * 3.7 + 7.0 ) + 0.12 * rxNoise( p * 8.3 );
  float t = smoothstep( 0.02, 0.4, up );
  vec3 c = mix( low, mix( high, low, smoothstep( 0.25, 0.8, n ) ), t );
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5000, 24, 16), mat);
  dome.position.set(x, y, z);
  dome.renderOrder = -1;
  dome.name = 'Overcast';
  group.add(dome);
}

/** How much a surface shines when wet: asphalt a lot, dirt soaks it up, ice in between. */
export const SHINE = { asphalt: 1, dirt: 0.3, ice: 0.7 } as const;

/** Rings in the puddles move with this: seconds of race time (see Rain). */
export const rainClock = { value: 0 };

/**
 * Turn a road material into a wet one. The geometry needs a `soak` attribute:
 * x = SHINE of the surface, y = 0 in the middle of the road to 1 at its edge.
 */
export function wetRoad(mat: THREE.MeshStandardMaterial, theme: Theme, weather: Exclude<Weather, 'dry'>): THREE.MeshStandardMaterial {
  const look = LOOKS[weather];
  const low = new THREE.Color(theme.night?.horizon ?? theme.sky);
  const high = new THREE.Color(theme.night?.zenith ?? theme.sky).multiplyScalar(theme.night ? 1 : 0.6);
  // Floodlit cloud and the lit surroundings, which a night sky's own colour leaves out.
  if (theme.night) low.multiplyScalar(4);
  const uniforms = {
    skyLow: { value: low },
    skyHigh: { value: high },
    rainClock,
    film: { value: look.film },
    puddles: { value: look.puddles },
    dryLine: { value: look.dryLine },
    raining: { value: weather === 'wet' ? 1 : 0 },
  };
  mat.roughness = weather === 'wet' ? 0.5 : 0.75;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 soak; varying vec2 vSoak; varying vec3 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoak = soak; vRoad = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vSoak; varying vec3 vRoad;
uniform vec3 skyLow; uniform vec3 skyHigh; uniform float rainClock; uniform float film; uniform float puddles; uniform float dryLine; uniform float raining;
${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float rxPatch = 0.65 * rxNoise( vRoad.xz * 0.16 ) + 0.35 * rxNoise( vRoad.xz * 0.55 );
// Dried by the cars in the middle, still wet at the edges, with ragged borders.
float rxWet = film * ( 1.0 - dryLine * ( 1.0 - smoothstep( 0.35, 0.95, vSoak.y * 0.75 + rxPatch * 0.55 ) ) );
float rxPuddle = smoothstep( 1.0 - puddles, 1.0 - puddles + 0.1, rxPatch + 0.12 * vSoak.y ) * rxWet;
diffuseColor.rgb *= mix( 1.0 + 0.7 * dryLine * ( 1.0 - rxWet ), 0.62, rxPuddle );`)
      .replace('#include <opaque_fragment>', `
{
  vec3 toEye = normalize( cameraPosition - vRoad );
  vec3 up = vec3( 0.0, 1.0, 0.0 );
  // The road's grain breaks the shine up; rain rings ruffle the puddles. Both fade with distance.
  float near = 1.0 - smoothstep( 15.0, 70.0, length( cameraPosition - vRoad ) );
  vec2 grain = vec2( rxNoise( vRoad.xz * 9.0 ), rxNoise( vRoad.zx * 9.0 + 31.0 ) ) - 0.5;
  up.xz += grain * 0.22 * near * ( 1.0 - rxPuddle );
  if ( raining > 0.0 && near > 0.0 ) {
    vec2 cell = floor( vRoad.xz * 2.2 );
    float r = rxHash( cell );
    float age = fract( rainClock * 1.7 + r );
    vec2 q = fract( vRoad.xz * 2.2 ) - 0.5 - 0.25 * ( vec2( r, rxHash( cell + 9.0 ) ) - 0.5 );
    float d = length( q );
    up.xz += normalize( q + 1e-4 ) * sin( ( d - age * 0.42 ) * 38.0 ) * smoothstep( 0.09, 0.0, abs( d - age * 0.42 ) ) * ( 1.0 - age ) * 0.4 * near * ( 0.35 + 0.65 * rxPuddle );
  }
  up = normalize( up );
  vec3 bounce = reflect( -toEye, up );
  vec3 sky = mix( skyLow, skyHigh, smoothstep( 0.0, 0.65, bounce.y ) );
  float grazing = pow( 1.0 - clamp( dot( toEye, up ), 0.0, 1.0 ), 3.0 );
  float shine = rxWet * vSoak.x * mix( 0.06 + 0.6 * grazing, 0.3 + 0.65 * grazing, rxPuddle );
  outgoingLight = mix( outgoingLight, sky, shine );
}
#include <opaque_fragment>`);
  };
  return mat;
}
