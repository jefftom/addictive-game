import { MODULES, MODULE_IDS, type ModuleDef } from '../game/content/modules';
import type { ModuleId } from '../game/types';
import type { SaveData } from './save';

/** What Gasket has sold you, and what is bolted on (oldest first). */
export interface ModuleState {
  owned: ModuleId[];
  fitted: ModuleId[];
}

/** Ranks that open the first and the second bay. */
export const BAY_RANKS = [5, 9] as const;

export const moduleBays = (rank: number): number => BAY_RANKS.filter((r) => rank >= r).length;

export function normalizeModules(raw: unknown, rank: number): ModuleState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown): ModuleId[] => (Array.isArray(v) ? [...new Set<ModuleId>(v)] : []);
  const owned = list(r.owned).filter((id) => MODULE_IDS.includes(id));
  return { owned, fitted: list(r.fitted).filter((id) => owned.includes(id)).slice(0, moduleBays(rank)) };
}

/** Modules that can be bought right now (cost aside). */
export function modulesForSale(save: SaveData): ModuleDef[] {
  return moduleBays(save.rank) > 0 ? MODULE_IDS.filter((id) => !save.modules.owned.includes(id)).map((id) => MODULES[id]) : [];
}

/** Pays for a module, and fits it if a bay is free. */
export function buyModule(save: SaveData, id: ModuleId): boolean {
  const def = modulesForSale(save).find((m) => m.id === id);
  if (!def || save.cores < def.cost) return false;
  save.cores -= def.cost;
  save.modules.owned.push(id);
  if (save.modules.fitted.length < moduleBays(save.rank)) save.modules.fitted.push(id);
  return true;
}

/** Fits a module, or takes it off. With every bay full the one fitted longest makes room. */
export function toggleModule(save: SaveData, id: ModuleId): boolean {
  const m = save.modules;
  if (!m.owned.includes(id) || moduleBays(save.rank) === 0) return false;
  if (m.fitted.includes(id)) m.fitted = m.fitted.filter((f) => f !== id);
  else m.fitted = [...m.fitted, id].slice(-moduleBays(save.rank));
  return true;
}
