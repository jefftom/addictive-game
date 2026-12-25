import { pow } from '../core/dmath';
import { LUNCHES } from './content/lunch';
import { MODULES } from './content/modules';
import { PASSIVES, RELICS, TUNES } from './content/passives';
import { RULE } from './content/rules';
import { SHIPS } from './content/ships';
import { TRIALS } from './content/trials';
import { WORKSHOP } from './content/workshop';
import type { LunchId, PassiveId, RelicId, RunConfig, ShipId, Stats, TuneId } from './types';

export function baseStats(): Stats {
  return {
    maxHp: 100,
    regen: 0,
    armor: 0,
    speed: 210,
    damage: 1,
    cooldown: 1,
    area: 1,
    projSpeed: 1,
    duration: 1,
    amount: 0,
    magnet: 105,
    luck: 1,
    xpGain: 1,
    crit: 0.05,
    critMult: 2,
    dashCooldown: 2.4,
    dashCharges: 1,
    dashDamage: 1,
    comboWindow: 2.5,
    revives: 0,
    coreGain: 1,
    rerolls: 1,
    jettisons: 0,
    ultGain: 1,
  };
}

/** Rank that puts the airlock button on the upgrade screen. */
export const JETTISON_RANK = 2;

export function computeStats(
  cfg: RunConfig,
  passives: Partial<Record<PassiveId, number>>,
  relics: readonly RelicId[],
  ship: ShipId = cfg.ship,
  tunes: Partial<Record<TuneId, number>> = {},
  lunch: LunchId | null = null,
): Stats {
  const s = baseStats();
  SHIPS[ship].apply(s);
  for (const def of WORKSHOP) {
    const lvl = cfg.workshop[def.id] ?? 0;
    if (lvl > 0) def.apply(s, lvl);
  }
  if (cfg.rank >= 6) s.rerolls += 1;
  if (cfg.rank >= JETTISON_RANK) s.jettisons += 1;
  for (const id of Object.keys(passives) as PassiveId[]) {
    const lvl = passives[id] ?? 0;
    if (lvl > 0) PASSIVES[id].apply(s, lvl);
  }
  for (const id of relics) RELICS[id].apply?.(s);
  for (const id of Object.keys(tunes) as TuneId[]) TUNES[id].apply(s, tunes[id] ?? 0);

  for (const id of cfg.modules) MODULES[id].tune?.(s);
  if (lunch) LUNCHES[lunch].tune?.(s);

  if (cfg.trial) {
    // No ultimates: a trial is about one skill at a time.
    s.ultGain = 0;
    TRIALS[cfg.trial].tune?.(s);
  }

  for (const id of cfg.rules) {
    if (id === 'glass') s.maxHp *= 0.5;
    else if (id === 'blitz') s.dashCooldown *= 0.4;
    else if (id === 'swarm') s.xpGain *= 1.3;
    else if (id === 'headline') s.ultGain *= RULE.headline.charge;
    else if (id === 'tidy') s.magnet *= RULE.tidy.reach;
  }

  // One Hit Wonder flies a hull of 1; no build in a normal run may go that low.
  s.maxHp = Math.max(cfg.trial ? 1 : 10, Math.round(s.maxHp * (SHIPS[ship].hull ?? 1)));
  s.crit = Math.min(1, s.crit);
  s.dashCooldown = Math.max(0.4, s.dashCooldown);
  s.cooldown = Math.max(0.25, s.cooldown);
  return s;
}

/** XP required to go from `level` to `level + 1`. */
export function xpForLevel(level: number): number {
  const l = level - 1;
  return Math.round(4 + l * 6 + pow(l, 1.95) * 0.6);
}
