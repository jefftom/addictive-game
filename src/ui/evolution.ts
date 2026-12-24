import { FUSIONS, FUSION_IDS, type FusionDef } from '../game/content/fusions';
import { MAX_PASSIVES, PASSIVES } from '../game/content/passives';
import { MAX_REFITS } from '../game/content/refits';
import { MAX_WEAPON_LEVEL, WEAPONS } from '../game/content/weapons';
import { finished, fused, fusionOf } from '../game/fusions';
import type { WeaponId } from '../game/types';
import type { Build } from '../game/world';

/** Read-only presentation of the same requirements used by availableEvolutions. */
export function evolutionPath(build: Build, id: WeaponId) {
  const def = WEAPONS[id], weapon = build.weapons.find(w => w.id === id);
  const level = weapon?.level ?? 0;
  const partnerOwned = (build.passives[def.evolvesWith] ?? 0) > 0;
  const blocked = !partnerOwned && Object.keys(build.passives).length >= MAX_PASSIVES;
  const state = weapon?.evolved ? 'evolved' : blocked ? 'blocked' : level >= MAX_WEAPON_LEVEL && partnerOwned ? 'ready' : 'building';
  const requirements = state === 'evolved' ? 'Evolution complete'
    : state === 'blocked' ? `Passive slots full — ${PASSIVES[def.evolvesWith].name} cannot be added this run`
    : state === 'ready' ? 'Requirements met — eligible for an evolution offer'
    : [level < MAX_WEAPON_LEVEL ? `${def.name} level ${MAX_WEAPON_LEVEL}` : '', !partnerOwned ? PASSIVES[def.evolvesWith].name : ''].filter(Boolean).join(' + ');
  return { id, name: def.name, evolvedName: def.evolvedName, description: def.evolvedBlurb,
    level, maxLevel: MAX_WEAPON_LEVEL, partner: PASSIVES[def.evolvesWith].name, partnerOwned, state, requirements };
}

/** What one half of a pair still needs: "ready", "2 levels + 1 refit", "not on board". */
function half(build: Build, id: WeaponId): string {
  const w = build.weapons.find((x) => x.id === id);
  if (!w) return 'not on board';
  if (finished(w)) return 'ready';
  const levels = MAX_WEAPON_LEVEL - w.level, refits = MAX_REFITS - w.refits.length;
  return [levels > 0 ? `${levels} ${levels === 1 ? 'level' : 'levels'}` : '', refits > 0 ? `${refits} ${refits === 1 ? 'refit' : 'refits'}` : ''].filter(Boolean).join(' + ');
}

export interface FusionPath {
  def: FusionDef;
  fused: boolean;
  /** One entry per weapon: its name and what it still needs. */
  halves: readonly { id: WeaponId; name: string; needs: string }[];
}

/** Fusions this build has, or can still reach from a weapon it carries. Both weapons on board first. */
export function fusionPaths(build: Build): FusionPath[] {
  const owns = (id: WeaponId): boolean => build.weapons.some((w) => w.id === id);
  return FUSION_IDS.map((id) => FUSIONS[id])
    .filter((d) => fused(build, d.id) || (d.needs.some(owns) && d.needs.every((n) => !fusionOf(build, n))))
    .map((def) => ({ def, fused: fused(build, def.id), halves: def.needs.map((id) => ({ id, name: WEAPONS[id].name, needs: half(build, id) })) }))
    .sort((a, b) => Number(b.def.needs.every(owns)) - Number(a.def.needs.every(owns)));
}

/** Pairs that `id` would make with another weapon on board. */
export function fusionPartners(build: Build, id: WeaponId): FusionPath[] {
  return fusionPaths(build.weapons.some((w) => w.id === id) ? build : { ...build, weapons: [...build.weapons, { id, level: 1, evolved: false, refits: [], timer: 0, phase: 0 }] })
    .filter((f) => !f.fused && f.def.needs.includes(id) && f.def.needs.every((n) => n === id || build.weapons.some((w) => w.id === n)));
}
