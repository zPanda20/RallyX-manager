/** Seeds from names, so every race and draw in a season follows from the season seed. */
export function seedFrom(seed: number, name: string): number {
  // FNV-1a over the name, then a final mix so nearby seeds don't give nearby numbers.
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
