import * as THREE from 'three';
import liveryFile from '../../liveries/liveries.json';
import { TEMPLATE_HEIGHT, TEMPLATE_WIDTH } from './layout';
import { drawFallbackLivery } from './fallbackLivery';
import { configureLiveryTexture } from './liveryMaterial';
import type { NumberStyle } from './numberPlates';

/**
 * liveries/liveries.json maps liveries to teams and their seats.
 *
 * - `image`: a PNG in liveries/ painted on the template. Optional.
 * - `paint` / `paint2`: fallback colours. They show wherever the image is
 *   transparent, and they are the two colours of the generated design when
 *   there is no image.
 * - `number`: number colour and plate style ("white", "black", "yellow", "none").
 */
export interface LiveryEntry {
  id: string;
  image?: string;
  team?: string;
  /** The team's car it is for, from 1. Without one it is the team's standard livery. */
  seat?: number;
  /** An extra livery for single events. Only used when it's asked for by id. */
  oneOff?: boolean;
  paint?: string;
  paint2?: string;
  number?: NumberStyle;
}

export interface ResolvedLivery {
  id: string;
  /** URL of the painted image, or null to use the generated fallback. */
  imageUrl: string | null;
  paint: string;
  paint2: string;
  number: NumberStyle;
}

export const LIVERIES: LiveryEntry[] = (liveryFile as { liveries: LiveryEntry[] }).liveries;

const imageUrls = import.meta.glob('../../liveries/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export function liveryImageUrl(file: string): string | null {
  const key = Object.keys(imageUrls).find((k) => k.endsWith(`/${file}`));
  return key ? imageUrls[key] : null;
}

const DEFAULT_COLOURS: [string, string] = ['#9aa3ad', '#24282e'];

function resolveEntry(e: LiveryEntry, teamColours?: [string, string]): ResolvedLivery {
  const imageUrl = e.image ? liveryImageUrl(e.image) : null;
  if (e.image && !imageUrl) console.warn(`livery ${e.id}: liveries/${e.image} not found, using the fallback design`);
  const [c1, c2] = teamColours ?? DEFAULT_COLOURS;
  return {
    id: e.id,
    imageUrl,
    paint: e.paint ?? c1,
    paint2: e.paint2 ?? c2,
    number: e.number ?? {},
  };
}

/**
 * Pick a car's livery: the one asked for by id if it's the team's (a one-off),
 * then the one for the team's seat, then the team's standard one, then a
 * generated two-colour design from the team colours. It never depends on who drives.
 */
export function resolveLivery(opts: { liveryId?: string; teamId?: string; seat?: number; teamColours?: [string, string] }): ResolvedLivery {
  const byId = opts.liveryId ? LIVERIES.find((l) => l.id === opts.liveryId && l.team === opts.teamId) : undefined;
  const ofTeam = opts.teamId ? LIVERIES.filter((l) => l.team === opts.teamId && !l.oneOff) : [];
  const bySeat = opts.seat ? ofTeam.find((l) => l.seat === opts.seat) : undefined;
  const entry = byId ?? bySeat ?? ofTeam.find((l) => !l.seat);
  if (entry) return resolveEntry(entry, opts.teamColours);
  const [paint, paint2] = opts.teamColours ?? DEFAULT_COLOURS;
  return { id: `fallback:${opts.teamId ?? 'none'}`, imageUrl: null, paint, paint2, number: {} };
}

export function liveryById(id: string): ResolvedLivery | null {
  const e = LIVERIES.find((l) => l.id === id);
  return e ? resolveEntry(e) : null;
}

const textureCache = new Map<string, Promise<THREE.Texture>>();

export function loadLiveryTexture(url: string): Promise<THREE.Texture> {
  let p = textureCache.get(url);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(url).then((t) => {
      const img = t.image as HTMLImageElement;
      if (img.width !== TEMPLATE_WIDTH || img.height !== TEMPLATE_HEIGHT) {
        console.warn(`livery ${url} is ${img.width}x${img.height}; expected ${TEMPLATE_WIDTH}x${TEMPLATE_HEIGHT}. It will be stretched.`);
      }
      return configureLiveryTexture(t);
    });
    textureCache.set(url, p);
  }
  return p;
}

const fallbackCache = new Map<string, THREE.CanvasTexture>();

export function fallbackLiveryTexture(primary: string, secondary: string): THREE.CanvasTexture {
  const key = `${primary}|${secondary}`;
  let t = fallbackCache.get(key);
  if (!t) {
    const canvas = document.createElement('canvas');
    canvas.width = TEMPLATE_WIDTH;
    canvas.height = TEMPLATE_HEIGHT;
    drawFallbackLivery(canvas.getContext('2d')!, primary, secondary);
    t = configureLiveryTexture(new THREE.CanvasTexture(canvas));
    fallbackCache.set(key, t);
  }
  return t;
}

/** The texture for a resolved livery (painted image or generated fallback). */
export async function textureForLivery(l: ResolvedLivery): Promise<THREE.Texture> {
  if (l.imageUrl) {
    try {
      return await loadLiveryTexture(l.imageUrl);
    } catch (err) {
      console.warn(`livery ${l.id}: could not load ${l.imageUrl}, using the fallback design`, err);
    }
  }
  return fallbackLiveryTexture(l.paint, l.paint2);
}
