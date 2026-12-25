import { PASSIVES, PASSIVE_IDS } from '../game/content/passives';
import { WEAPONS, WEAPON_IDS } from '../game/content/weapons';
import type { ShipName } from '../game/types';
import type { SaveData } from './save';

/** Names the crew has given ships. 1: flown under it. 2: won with it. */
export type Registry = Record<string, 1 | 2>;

export const REGISTRY_SIZE = WEAPON_IDS.length * PASSIVE_IDS.length;
/** Cores for a name no ship here has had before, and again for the first win with it. */
export const NAME_CORES = 30;

const key = (n: ShipName): string => `${n.weapon}.${n.passive}`;

export const registered = (save: SaveData): number => Object.keys(save.registry).length;
export const nameState = (save: SaveData, n: ShipName): 0 | 1 | 2 => save.registry[key(n)] ?? 0;

/** What a run did for the registry. */
export interface NameResult {
  name: ShipName;
  first: boolean;
  /** Won with for the first time. */
  gold: boolean;
}

export function applyNames(save: SaveData, names: readonly (ShipName | null)[] | undefined, won: boolean): NameResult[] {
  const out: NameResult[] = [];
  for (const name of names ?? []) {
    if (!name) continue;
    const was = nameState(save, name);
    if (was === 0 || (won && was < 2)) save.registry[key(name)] = won ? 2 : 1;
    out.push({ name, first: was === 0, gold: won && was < 2 });
  }
  return out;
}

/** A name that is still free and can be had at this rank: another one after every run. */
export function freeName(save: SaveData): ShipName | null {
  const free: ShipName[] = [];
  for (const weapon of WEAPON_IDS) {
    if (WEAPONS[weapon].unlockRank > save.rank) continue;
    for (const passive of PASSIVE_IDS) if (!nameState(save, { weapon, passive })) free.push({ weapon, passive });
  }
  // In strides, so that the next one is not its neighbour.
  return free[(save.stats.runs * 17) % free.length] ?? null;
}

/** How a ship comes by this name. */
export const nameRecipe = (n: ShipName): string => `Evolve ${WEAPONS[n.weapon].name} first, with ${PASSIVES[n.passive].name} as your strongest passive`;

export function normalizeRegistry(raw: unknown): Registry {
  const out: Registry = {}, r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const weapon of WEAPON_IDS) {
    for (const passive of PASSIVE_IDS) {
      const k = key({ weapon, passive }), v = r[k];
      if (v === 1 || v === 2) out[k] = v;
    }
  }
  return out;
}
