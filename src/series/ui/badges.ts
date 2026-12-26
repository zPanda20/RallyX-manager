/** The manufacturers' badges, without the 3D code that carModels.ts brings along. */
const files = import.meta.glob('../../../assets/badges/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** By make, e.g. "Citroën": the file names are plain letters and dashes, as in carModels.ts. */
export const badgeUrl = (make: string): string | undefined =>
  files[`../../../assets/badges/${make.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, '-')}.png`];
