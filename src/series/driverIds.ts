/**
 * Drivers' ids used to have their team in them ("veyra-driver-1"). data/driverIds.json has every old
 * id with the one that replaced it. Nothing in it may change or go: saved seasons depend on it.
 */
import idsJson from '../../data/driverIds.json';

const NEW_IDS = new Map(Object.entries(idsJson as Record<string, string>));
const OLD_IDS = new Map([...NEW_IDS].map(([old, id]) => [id, old]));

/**
 * A copy of anything from a version 1 save with today's driver ids, in values and in keys, and with
 * a seat for every driver. An old id ends in the driver's seat, so it doesn't matter where in the
 * save a driver is, or whether their teammates are there too.
 */
export function withNewDriverIds(value: unknown): unknown {
  if (typeof value === 'string') return NEW_IDS.get(value) ?? value;
  if (Array.isArray(value)) return value.map(withNewDriverIds);
  if (value === null || typeof value !== 'object') return value;
  const copy = Object.fromEntries(Object.entries(value).map(([k, v]) => [NEW_IDS.get(k) ?? k, withNewDriverIds(v)]));
  const { id: old } = value as { id?: unknown };
  if (typeof old !== 'string' || !NEW_IDS.has(old)) return copy;
  const { id, team, ...rest } = copy;
  return { id, team, seat: Number(old.slice(old.lastIndexOf('-') + 1)), ...rest };
}

/** What a driver is called in the name of a seed: their first id, so a season's races stay the same. */
export const seedName = (driverId: string): string => OLD_IDS.get(driverId) ?? driverId;
