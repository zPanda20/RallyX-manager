/** Every car model in assets/cars, by id (the file name). */
const files = import.meta.glob('../../assets/cars/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const CAR_MODEL_URLS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.glb', ''), url]),
);
