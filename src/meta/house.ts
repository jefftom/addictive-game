import { formatNumber } from '../core/math';
import type { Rng } from '../core/rng';
import { VICTORY_TIME } from '../game/content/enemies';
import { RULE_IDS, paceOf } from '../game/content/rules';
import type { RuleId } from '../game/types';
import { checkAchievements } from './achievements';
import { boardPlace } from './board';
import { isCoopResult, pilotCount, type RunResult } from './result';
import { addTotals, gainRank, shipsFlown, unlockedShips, type RewardLine, type RunSummary } from './progression';
import { rankXpForRun } from './rank';
import type { SaveData } from './save';

/** The best run flown under one mix of rules, by one size of squad. */
export interface HouseRecord {
  score: number;
  time: number;
  runs: number;
}

export interface HouseState {
  /** Switched on last time. */
  on: RuleId[];
  /** By `houseKey`, the latest mix last. */
  best: Record<string, HouseRecord>;
}

/** Mixes that keep a record; the ones not flown for longest make room. */
export const KEPT_MIXES = 40;
/** Paid by the minute, up to the ten a run is long: what a mix does to the score must not matter. */
export const HOUSE_CORES = 15;

/** In the order of the list, whichever way they were switched on. */
export const tidyRules = (ids: readonly string[]): RuleId[] => RULE_IDS.filter((id) => ids.includes(id));

export const houseKey = (rules: readonly RuleId[], pilots: number): string => `${pilots}:${tidyRules(rules).join('+')}`;

export const houseBest = (save: SaveData, rules: readonly RuleId[], pilots: number): HouseRecord | null => save.house.best[houseKey(rules, pilots)] ?? null;

/** Mixes with a record. A plain Coffee Break keeps its best here too, but has a door of its own. */
export const mixesFlown = (save: SaveData): number => Object.keys(save.house.best).filter((mix) => !mix.endsWith(':coffee')).length;

export function toggleRule(save: SaveData, id: RuleId): void {
  const { on } = save.house;
  save.house.on = tidyRules(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]);
}

/** The short run on its own, with no other twist on it: the one house rule that is a real run. */
export const isBreak = (rules: readonly RuleId[] | undefined): boolean => rules?.length === 1 && rules[0] === 'coffee';

/** Two to four rules nobody asked for, and never the mix that is on already. */
export function surprise(save: SaveData, rng: Rng): void {
  const was = save.house.on.join();
  do save.house.on = tidyRules(rng.shuffle([...RULE_IDS]).slice(0, rng.int(2, 4)));
  while (save.house.on.join() === was);
}

export function normalizeHouse(raw: unknown): HouseState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { on?: unknown; best?: unknown };
  const best: HouseState['best'] = {};
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  if (r.best && typeof r.best === 'object') {
    for (const [key, v] of Object.entries(r.best as Record<string, Partial<HouseRecord> | null>).slice(-KEPT_MIXES)) {
      const [pilots, ids] = key.split(':');
      const rules = (ids ?? '').split('+');
      if (/^[1-4]$/.test(pilots!) && rules.every((id) => RULE_IDS.includes(id as RuleId)) && n(v?.runs) > 0) best[key] = { score: n(v?.score), time: n(v?.time), runs: n(v?.runs) };
    }
  }
  return { on: Array.isArray(r.on) ? tidyRules(r.on as string[]) : [], best };
}

/**
 * Books a run under house rules: cores by the minute and a record of its own. Nothing else in the save moves, except
 * after a plain Coffee Break, which counts towards rank, mastery and lifetime totals like any run its length.
 */
export function applyHouse(save: SaveData, r: RunResult): RunSummary {
  const before = unlockedShips(save);
  const key = houseKey(r.house ?? [], pilotCount(r));
  const was = save.house.best[key];
  delete save.house.best[key];
  save.house.best[key] = { score: Math.max(was?.score ?? 0, r.score), time: Math.max(was?.time ?? 0, Math.floor(r.time)), runs: (was?.runs ?? 0) + 1 };
  for (const old of Object.keys(save.house.best).slice(0, -KEPT_MIXES)) delete save.house.best[old];
  const rewards: RewardLine[] = [{ label: isBreak(r.house) ? 'Time well spent' : 'Flown for the fun of it', amount: Math.round(Math.min(10, r.time / 60) * HOUSE_CORES) }];
  let { opened, ...learned }: ReturnType<typeof gainRank> = { rankBefore: save.rank, rankXpBefore: save.rankXp, rankXpGained: 0, rankUps: [], mastery: [], opened: null };
  if (isBreak(r.house)) {
    addTotals(save, r);
    ({ opened, ...learned } = gainRank(save, rankXpForRun(r.scoreNorm ?? r.score, r.time), shipsFlown(r), rewards));
  }
  const cores = rewards.reduce((a, b) => a + b.amount, 0);
  save.cores += cores;
  save.stats.coresEarned += cores;
  const achievements = isBreak(r.house) ? checkAchievements(save, null) : [];
  return {
    result: r,
    rewards,
    totalCores: cores,
    missionsCompleted: [], achievements, unlockedShips: unlockedShips(save).filter((id) => !before.includes(id)),
    ...learned,
    newBest: { score: !!was && r.score > was.score, time: false, combo: false },
    prevBest: { score: was?.score ?? 0, time: was?.time ?? 0, combo: 0 },
    nearMiss: soClose(r, was?.score ?? 0),
    daily: null,
    storm: { level: 0, first: false, opened },
    discoveries: [], mates: [],
    board: { score: r.score, place: boardPlace(r.score), next: null, fresh: [], cores: 0 },
  };
}

function soClose(r: RunResult, best: number): string | null {
  if (r.facing && !r.victory && r.facing.left <= 0.3) return `${r.facing.name} had ${Math.max(1, Math.round(r.facing.left * 100))}% of its hull left.`;
  const left = VICTORY_TIME / paceOf({ rules: r.house ?? [] }) - r.time;
  if (!r.victory && left > 0 && left <= 30) return `${Math.ceil(left)} seconds from the end of the storm.`;
  return best > r.score && r.score >= best * 0.7 ? `Only ${formatNumber(best - r.score)} short of ${isCoopResult(r) ? 'your squad’s' : 'your'} best under these rules.` : null;
}
