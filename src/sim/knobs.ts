import dramaJson from '../../config/drama.json';
import type { DramaKnobs } from './types';

/** Tuning knobs from config/drama.json. */
export const DRAMA = dramaJson as unknown as { knobs: DramaKnobs; targets: Record<string, unknown> };
export const KNOBS: DramaKnobs = DRAMA.knobs;
