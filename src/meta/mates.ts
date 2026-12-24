import { Rng } from '../core/rng';
import { MATE_IDS, MAX_STARS } from '../game/content/mates';
import type { MateConfig, MateId } from '../game/types';
import type { World } from '../game/world';
import type { SaveData } from './save';

/** Everyone rescued so far, with the seconds flown together, and who comes along (null: nobody). */
export interface MateState {
  flown: Partial<Record<MateId, number>>;
  aboard: MateId | null;
}

/** Seconds flown together for each star. */
export const BOND = [0, 25 * 60, 80 * 60] as const;

export interface MateRunLine {
  id: MateId;
  /** Seconds in formation this run. */
  time: number;
  /** Pulled out of a pod this run. */
  rescued: boolean;
}

/** What a run did for a friendship. */
export interface MateGain extends MateRunLine {
  first: boolean;
  stars: number;
  /** Stars gained by this run (0 on the day you met). */
  up: number;
}

export function normalizeMates(raw: unknown): MateState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const src = (r.flown && typeof r.flown === 'object' ? r.flown : {}) as Record<string, unknown>;
  const flown: MateState['flown'] = {};
  for (const id of MATE_IDS) {
    const t = src[id];
    if (typeof t === 'number' && Number.isFinite(t) && t >= 0) flown[id] = t;
  }
  const aboard = r.aboard as MateId;
  return { flown, aboard: flown[aboard] !== undefined ? aboard : null };
}

export const isFound = (save: SaveData, id: MateId): boolean => save.mates.flown[id] !== undefined;
export const matesFound = (save: SaveData): number => MATE_IDS.filter((id) => isFound(save, id)).length;

/** 1 to 3, or 0 for someone still out there. */
export function mateStars(save: SaveData, id: MateId): number {
  const t = save.mates.flown[id];
  return t === undefined ? 0 : BOND.filter((need) => t >= need).length;
}

/** Progress to the next star; null at three. */
export function nextStar(save: SaveData, id: MateId): { share: number; left: number } | null {
  const stars = mateStars(save, id);
  if (stars === 0 || stars >= MAX_STARS) return null;
  const from = BOND[stars - 1]!;
  const to = BOND[stars]!;
  const t = save.mates.flown[id]!;
  return { share: (t - from) / (to - from), left: to - t };
}

export const mateAboard = (save: SaveData): MateConfig | null => (save.mates.aboard ? { id: save.mates.aboard, stars: mateStars(save, save.mates.aboard) } : null);

/** Who is in the pod: the kitten first, then anyone still missing, then a friend who got stuck again. */
export function strandedMate(save: SaveData, seed: number): MateConfig | null {
  if (!isFound(save, 'crumb')) return { id: 'crumb', stars: 1 };
  const missing = MATE_IDS.filter((id) => !isFound(save, id));
  const pool = missing.length > 0 ? missing : MATE_IDS.filter((id) => id !== save.mates.aboard);
  const id = new Rng(seed ^ 0x9d2c5680).pick(pool);
  return { id, stars: Math.max(1, mateStars(save, id)) };
}

/** Takes someone along, or leaves everybody home. */
export function setMate(save: SaveData, id: MateId | null): boolean {
  if (id !== null && !isFound(save, id)) return false;
  save.mates.aboard = id;
  return true;
}

export const mateLines = (world: World): MateRunLine[] => world.mates.map((m) => ({ id: m.id, time: world.time - m.joined, rescued: m.joined > 0 }));

/** Books the time flown together. The first friend ever found stays aboard. */
export function applyMates(save: SaveData, lines: readonly MateRunLine[] | undefined): MateGain[] {
  return (lines ?? []).map((l) => {
    const before = mateStars(save, l.id);
    save.mates.flown[l.id] = (save.mates.flown[l.id] ?? 0) + Math.max(0, l.time);
    if (before === 0 && matesFound(save) === 1) save.mates.aboard = l.id;
    const stars = mateStars(save, l.id);
    return { ...l, first: before === 0, stars, up: before === 0 ? 0 : stars - before };
  });
}
