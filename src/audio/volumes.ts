/** The player's volumes, kept between pages and visits. The race and the menus share them. */
const STORE = 'rallyx-volumes';

/** The player's sliders, 0..1. Effects is every race sound but the engines: tyres, crashes, crowd and rain. */
export interface Volumes {
  engines: number;
  effects: number;
  music: number;
}
/** The mix the game is balanced for. */
export const STANDARD: Readonly<Volumes> = { engines: 1, effects: 1, music: 0.5 };
/** Loudness of everything together. */
export const MASTER = 0.784;
/** Loudness of the music against the race sound with its slider at the top. The standard is halfway. */
export const MUSIC_LEVEL = 0.648;

export function readVolumes(): { volumes: Volumes; muted: boolean } {
  const volumes: Volumes = { ...STANDARD };
  let muted = false;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Volumes> & { muted?: boolean };
    for (const k of Object.keys(STANDARD) as (keyof Volumes)[]) {
      const v = saved[k];
      if (typeof v === 'number' && v >= 0 && v <= 1) volumes[k] = v;
    }
    muted = saved.muted === true;
  } catch {
    // No storage, or something else in it: the defaults will do.
  }
  return { volumes, muted };
}

export function saveVolumes(volumes: Volumes, muted: boolean) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...volumes, muted }));
  } catch {
    // Not saved, still applied.
  }
}
