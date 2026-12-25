import { formatNumber } from '../core/math';
import type { Rng } from '../core/rng';
import { VICTORY_TIME } from '../game/content/enemies';
import { RULE_IDS, SHAPES, paceOf } from '../game/content/rules';
import type { RuleId } from '../game/types';
import { checkAchievements } from './achievements';
import { BELL_CORES, applyBell } from './bell';
import { boardPlace } from './board';
import { trophyNews } from './bridge';
import { applyGuide } from './guide';
import { isCoopResult, pilotCount, type RunResult } from './result';
import { addTotals, gainRank, nameRewards, shipsFlown, unlockedShips, type RewardLine, type RunSummary } from './progression';
import { applyNames } from './registry';
import { rankXpForRun } from './rank';
import { ROW_CORES, ROW_LENGTH, betterRow, isRow, normalizeFalls, rowBest, rowGoal, rowMedal } from './row';
import type { SaveData } from './save';
import { MEDAL_CORES, trailOpen } from './trials';
import { MEDAL_NAMES, type Medal } from '../game/content/trials';

/** The best run flown under one mix of rules, by one size of squad. */
export interface HouseRecord {
  score: number;
  time: number;
  runs: number;
  /** Captains' Row: when each captain fell on the best attempt. */
  falls?: number[];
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

/** A plain Coffee Break or Captains' Row keeps its best here too, but has a door of its own. */
const alone = (mix: string): boolean => SHAPES.some((id) => mix.endsWith(`:${id}`));

/** Mixes with a record. */
export const mixesFlown = (save: SaveData): number => Object.keys(save.house.best).filter((mix) => !alone(mix)).length;

/** Kept for good: the runs with a door of their own. */
const surplus = (mixes: readonly string[]): string[] => mixes.filter((mix) => !alone(mix)).slice(0, -KEPT_MIXES);

/** One kind of run at a time: `last` is the one just asked for. */
const oneShape = (ids: readonly RuleId[], last?: RuleId): RuleId[] => {
  const keep = last && SHAPES.includes(last) ? last : ids.find((id) => SHAPES.includes(id));
  return ids.filter((id) => !SHAPES.includes(id) || id === keep);
};

export function toggleRule(save: SaveData, id: RuleId): void {
  const { on } = save.house;
  save.house.on = tidyRules(on.includes(id) ? on.filter((x) => x !== id) : oneShape([...on, id], id));
}

/** The short run on its own, with no other twist on it: the one house rule that is a real run. */
export const isBreak = (rules: readonly RuleId[] | undefined): boolean => rules?.length === 1 && rules[0] === 'coffee';

/** Two to four rules nobody asked for, and never the mix that is on already. */
export function surprise(save: SaveData, rng: Rng): void {
  const was = save.house.on.join();
  do save.house.on = tidyRules(oneShape(rng.shuffle([...RULE_IDS])).slice(0, rng.int(2, 4)));
  while (save.house.on.join() === was);
}

export function normalizeHouse(raw: unknown): HouseState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { on?: unknown; best?: unknown };
  const best: HouseState['best'] = {};
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  if (r.best && typeof r.best === 'object') {
    const old = surplus(Object.keys(r.best));
    for (const [key, v] of Object.entries(r.best as Record<string, Partial<HouseRecord> | null>)) {
      if (old.includes(key)) continue;
      const [pilots, ids] = key.split(':');
      const rules = (ids ?? '').split('+');
      if (/^[1-4]$/.test(pilots!) && rules.every((id) => RULE_IDS.includes(id as RuleId)) && n(v?.runs) > 0) {
        const falls = rules.includes('row') ? normalizeFalls(v?.falls) : undefined;
        best[key] = { score: n(v?.score), time: n(v?.time), runs: n(v?.runs), ...(falls ? { falls } : {}) };
      }
    }
  }
  return { on: Array.isArray(r.on) ? oneShape(tidyRules(r.on as string[])) : [], best };
}

/**
 * Books a run under house rules: cores by the minute and a record of its own. Nothing else in the save moves, except
 * after a plain Coffee Break, which counts towards rank, mastery and lifetime totals like any run its length.
 */
export function applyHouse(save: SaveData, r: RunResult): RunSummary {
  const before = unlockedShips(save);
  const key = houseKey(r.house ?? [], pilotCount(r));
  const was = save.house.best[key];
  const plain = isRow(r.house), medalled = plain ? rowMedal(rowBest(save)) : 0, trails = trailOpen(save, 'carpet');
  const further = !!r.row && betterRow(r.row.falls, was?.falls);
  const falls = further ? r.row!.falls : was?.falls;
  delete save.house.best[key];
  save.house.best[key] = { score: Math.max(was?.score ?? 0, r.score), time: Math.max(was?.time ?? 0, Math.floor(r.time)), runs: (was?.runs ?? 0) + 1, ...(falls ? { falls } : {}) };
  for (const old of surplus(Object.keys(save.house.best))) delete save.house.best[old];
  const rewards: RewardLine[] = [{ label: isBreak(r.house) ? 'Time well spent' : 'Flown for the fun of it', amount: Math.round(Math.min(10, r.time / 60) * HOUSE_CORES) }];
  const medal = plain ? rowMedal(rowBest(save)) : 0;
  if (plain) {
    const n = r.row!.falls.length;
    if (n > 0) rewards.push({ label: `${n} ${n === 1 ? 'captain' : 'captains'} beaten`, amount: n * ROW_CORES });
    for (let m = medalled + 1; m <= medal; m++) rewards.push({ label: `${MEDAL_NAMES[m]} medal`, amount: MEDAL_CORES[m]! });
  }
  let { opened, ...learned }: ReturnType<typeof gainRank> = { rankBefore: save.rank, rankXpBefore: save.rankXp, rankXpGained: 0, rankUps: [], mastery: [], opened: null };
  if (isBreak(r.house)) {
    addTotals(save, r);
    ({ opened, ...learned } = gainRank(save, rankXpForRun(r.scoreNorm ?? r.score, r.time), shipsFlown(r), rewards));
  }
  const bell = isBreak(r.house) ? applyBell(save, r) : null;
  if (bell?.back) rewards.push({ label: 'The bell is home', amount: BELL_CORES });
  // The captains beaten on a break were real ones: they go in the Field Guide, and on the shelf.
  const met = isBreak(r.house) ? Object.fromEntries(Object.entries(r.finds ?? {}).filter(([key]) => key.startsWith('captain:'))) : {};
  const guide = applyGuide(save, met);
  if (guide.cores > 0) rewards.push({ label: 'Field Guide pay-out', amount: guide.cores });
  // Under any other rules the ship is called something too, but nobody writes it down.
  const names = isBreak(r.house) ? applyNames(save, r.names, r.victory) : (r.names ?? []).flatMap((name) => (name ? [{ name, first: false, gold: false }] : []));
  rewards.push(...nameRewards(names));
  const cores = rewards.reduce((a, b) => a + b.amount, 0);
  save.cores += cores;
  save.stats.coresEarned += cores;
  const achievements = isBreak(r.house) || plain ? checkAchievements(save, null) : [];
  return {
    result: r,
    rewards,
    totalCores: cores,
    missionsCompleted: [], achievements, unlockedShips: unlockedShips(save).filter((id) => !before.includes(id)),
    ...learned,
    newBest: { score: !!was && r.score > was.score, time: false, combo: false },
    prevBest: { score: was?.score ?? 0, time: was?.time ?? 0, combo: 0 },
    nearMiss: r.row ? rowClose(r, was?.falls ?? null) : soClose(r, was?.score ?? 0),
    ...(r.row ? { row: { before: was?.falls ?? null, best: further, medal, gained: medal > medalled, trail: !trails && trailOpen(save, 'carpet') } } : {}),
    daily: null,
    storm: { level: 0, first: false, opened },
    bell,
    trophies: trophyNews(save, met),
    discoveries: guide.fresh, mates: [], names,
    board: { score: r.score, place: boardPlace(r.score), next: null, fresh: [], cores: 0 },
  };
}

const barelyStanding = (r: RunResult): string | null =>
  r.facing && !r.victory && r.facing.left <= 0.3 ? `${r.facing.name} had ${Math.max(1, Math.round(r.facing.left * 100))}% of its hull left.` : null;

/** What the next go at Captains' Row could reach. */
function rowClose(r: RunResult, best: readonly number[] | null): string | null {
  const { falls, of } = r.row!;
  if (falls.length < of) {
    const left = of - falls.length;
    return barelyStanding(r) ?? (left <= 2 ? `${left === 1 ? 'One captain' : 'Two captains'} from the end of the row.` : null);
  }
  const t = falls[falls.length - 1]!;
  const goal = isRow(r.house) && falls.length === ROW_LENGTH ? rowGoal(rowMedal(falls) as Medal) : null;
  if (goal?.at && t - goal.at <= 25) return `${Math.ceil(t - goal.at)} seconds from ${goal.name.toLowerCase()}.`;
  const off = best && best.length === falls.length ? t - best[best.length - 1]! : 0;
  return off > 0 && off <= 15 ? `${off.toFixed(1)} seconds short of ${isCoopResult(r) ? 'your squad’s' : 'your'} best time.` : null;
}

function soClose(r: RunResult, best: number): string | null {
  const standing = barelyStanding(r);
  if (standing) return standing;
  const left = VICTORY_TIME / paceOf({ rules: r.house ?? [] }) - r.time;
  if (!r.victory && left > 0 && left <= 30) return `${Math.ceil(left)} seconds from the end of the storm.`;
  return best > r.score && r.score >= best * 0.7 ? `Only ${formatNumber(best - r.score)} short of ${isCoopResult(r) ? 'your squad’s' : 'your'} best under these rules.` : null;
}
