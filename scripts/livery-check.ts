/**
 * npm run livery-check
 * Proves that every car looks exactly as it did when liveries belonged to drivers.
 * liveries-before-seats.json is what the game itself gave each driver, by their old id, just before
 * liveries moved to seats: the car, race number, image, colours and number plate. It is about that
 * change only: once a livery, number or line-up changes on purpose, delete this check and that file.
 * Exits with an error if anything is wrong.
 */
import { isDeepStrictEqual } from 'node:util';
import { createServer } from 'vite';
import ids from '../data/driverIds.json';
import liveryFile from '../liveries/liveries.json';
import { carOf } from '../src/sim/cars';
import { DRIVERS, TEAMS, teamOf } from '../src/sim/field';
import before from './liveries-before-seats.json';

const failures: string[] = [];
const check = (ok: boolean, what: string) => { if (!ok) failures.push(what); };

// The game's own lookup. Vite loads it, because it asks Vite for the images.
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const { resolveLivery } = (await vite.ssrLoadModule('/src/livery/liveries.ts')) as typeof import('../src/livery/liveries');

const was = before as Record<string, unknown>;
check(Object.keys(was).length === DRIVERS.length, `${DRIVERS.length} drivers now, ${Object.keys(was).length} before`);
for (const [old, id] of Object.entries(ids)) {
  const driver = DRIVERS.find((d) => d.id === id);
  const team = driver && teamOf(driver);
  if (!team) {
    failures.push(`${old} is now ${id}, who isn't in a team`);
    continue;
  }
  const { id: livery, imageUrl, paint, paint2, number } = resolveLivery({ teamId: team.id, seat: driver.seat, teamColours: team.colours });
  const now = { car: carOf(team).id, raceNumber: driver.number, livery, image: imageUrl?.split('/').pop() ?? null, paint, paint2, number };
  check(isDeepStrictEqual(now, was[old]), `${id} (${old}) wore ${JSON.stringify(was[old])} and now ${JSON.stringify(now)}`);
}
await vite.close();

check(new Set(DRIVERS.map((d) => d.id)).size === DRIVERS.length, 'two drivers have the same id');
for (const d of DRIVERS) check(!TEAMS.some((t) => d.id.includes(t.id)), `${d.id} has a team in it`);
for (const t of TEAMS) check(DRIVERS.filter((d) => d.team === t.id).map((d) => d.seat).join() === '1,2,3,4', `${t.id}: wrong seats`);
for (const l of liveryFile.liveries) {
  check(!('driver' in l), `${l.id} belongs to a driver`);
  if ('seat' in l) check(DRIVERS.some((d) => d.team === l.team && d.seat === l.seat), `${l.id}: ${l.team} has no seat ${l.seat}`);
}

if (failures.length) {
  console.error(`FAILED: ${failures.length} checks.`);
  for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`All ${DRIVERS.length} cars look exactly as they did when liveries belonged to drivers.`);
