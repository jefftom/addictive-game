import type { Medal } from '../game/content/trials';
import type { RuleId } from '../game/types';
import type { SaveData } from './save';

/** Seconds for silver and gold; finishing at all is a bronze. For the plain row, whoever flies it and however many. */
export const ROW_MEDALS = { silver: 285, gold: 240 } as const;
/** Captains in a plain row. */
export const ROW_LENGTH = 7;
/** Paid for every captain beaten, on top of the time flown. */
export const ROW_CORES = 12;

/** Captains' Row with no other twist on it: the one that has medals and a place under Trials. */
export const isRow = (rules: readonly RuleId[] | undefined): boolean => rules?.length === 1 && rules[0] === 'row';

/** Whether attempt `a` beats `b`: more captains first, then the earlier the last of them fell. */
export function betterRow(a: readonly number[], b: readonly number[] | null | undefined): boolean {
  if (!b || a.length !== b.length) return a.length > (b?.length ?? 0);
  return a.length > 0 && a[a.length - 1]! < b[b.length - 1]!;
}

export function rowMedal(falls: readonly number[] | null | undefined): Medal {
  if (!falls || falls.length < ROW_LENGTH) return 0;
  const t = falls[falls.length - 1]!;
  return t <= ROW_MEDALS.gold ? 3 : t <= ROW_MEDALS.silver ? 2 : 1;
}

/** The best plain row flown by this many captains; left out, by any number of them. */
export function rowBest(save: SaveData, pilots?: number): readonly number[] | null {
  let best: readonly number[] | null = null;
  for (const n of pilots ? [pilots] : [1, 2, 3, 4]) {
    const falls = save.house.best[`${n}:row`]?.falls;
    if (falls && betterRow(falls, best)) best = falls;
  }
  return best;
}

export const rowDone = (save: SaveData): boolean => rowMedal(rowBest(save)) > 0;

/** 4:21.3 */
export function rowClock(t: number): string {
  const tenths = Math.floor(t * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
}

/** The time a medal still to win asks for, or null with gold in hand. */
export function rowGoal(have: Medal): { name: string; medal: Medal; at: number | null } | null {
  if (have === 0) return { name: 'Bronze', medal: 1, at: null };
  if (have === 1) return { name: 'Silver', medal: 2, at: ROW_MEDALS.silver };
  return have === 2 ? { name: 'Gold', medal: 3, at: ROW_MEDALS.gold } : null;
}

/** Old saves and tampered ones: times that climb, and not more of them than there are captains. */
export function normalizeFalls(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > ROW_LENGTH) return undefined;
  let last = 0;
  for (const t of raw) {
    if (typeof t !== 'number' || !Number.isFinite(t) || t <= last) return undefined;
    last = t;
  }
  return raw as number[];
}
