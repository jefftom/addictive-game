import { formatNumber } from '../core/math';
import type { Rng } from '../core/rng';
import { RULE_IDS } from '../game/content/rules';
import type { RuleId } from '../game/types';
import { boardPlace } from './board';
import { isCoopResult, pilotCount, type RunResult } from './result';
import type { RunSummary } from './progression';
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

export function toggleRule(save: SaveData, id: RuleId): void {
  const { on } = save.house;
  save.house.on = tidyRules(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]);
}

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

/** Books a run under house rules: cores by the minute and a record of its own. Nothing else in the save moves. */
export function applyHouse(save: SaveData, r: RunResult): RunSummary {
  const key = houseKey(r.house ?? [], pilotCount(r));
  const was = save.house.best[key];
  delete save.house.best[key];
  save.house.best[key] = { score: Math.max(was?.score ?? 0, r.score), time: Math.max(was?.time ?? 0, Math.floor(r.time)), runs: (was?.runs ?? 0) + 1 };
  for (const old of Object.keys(save.house.best).slice(0, -KEPT_MIXES)) delete save.house.best[old];
  const cores = Math.round(Math.min(10, r.time / 60) * HOUSE_CORES);
  save.cores += cores;
  save.stats.coresEarned += cores;
  const short = (was?.score ?? 0) - r.score;
  return {
    result: r,
    rewards: [{ label: 'Flown for the fun of it', amount: cores }],
    totalCores: cores,
    missionsCompleted: [], achievements: [], unlockedShips: [],
    rankBefore: save.rank, rankXpBefore: save.rankXp, rankXpGained: 0, rankUps: [],
    newBest: { score: !!was && r.score > was.score, time: false, combo: false },
    prevBest: { score: was?.score ?? 0, time: was?.time ?? 0, combo: 0 },
    nearMiss: was && short > 0 && r.score >= was.score * 0.7 ? `Only ${formatNumber(short)} short of ${isCoopResult(r) ? 'your squad’s' : 'your'} best under these rules.` : null,
    daily: null,
    storm: { level: 0, first: false, opened: null },
    mastery: [], discoveries: [], mates: [],
    board: { score: r.score, place: boardPlace(r.score), next: null, fresh: [], cores: 0 },
  };
}
