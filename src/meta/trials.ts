import { MEDAL_NAMES, TRIALS, TRIAL_IDS, trialMedal, type Medal } from '../game/content/trials';
import type { TrialId } from '../game/types';
import { checkAchievements, type AchievementDef } from './achievements';
import { TRAILS } from './rank';
import { rowDone } from './row';
import type { SaveData, TrailId } from './save';

/** Cores the first time each medal is earned. */
export const MEDAL_CORES: readonly number[] = [0, 25, 50, 100];

/** A gold counts three: the bronze and silver come with it. */
export const MAX_MEDALS = TRIAL_IDS.length * 3;
export const medalCount = (save: SaveData): number => TRIAL_IDS.reduce((n, id) => n + (save.trials[id]?.medal ?? 0), 0);
export const trialOpen = (save: SaveData, id: TrialId): boolean => medalCount(save) >= TRIALS[id].needs;

export const trailOpen = (save: SaveData, id: TrailId): boolean => save.rank >= TRAILS[id].rank && medalCount(save) >= (TRAILS[id].medals ?? 0) && (!TRAILS[id].row || rowDone(save));

export interface TrialSummary {
  id: TrialId;
  value: number;
  /** A 'fastest' trial was finished. */
  done: boolean;
  medal: Medal;
  /** The save's best before this attempt (null = first result). */
  prevBest: number | null;
  newBest: boolean;
  /** Medals earned for the first time, lowest first. */
  gained: Medal[];
  cores: number;
  /** Trials and trails these medals opened. */
  opened: TrialId[];
  trails: TrailId[];
  achievements: AchievementDef[];
}

/** Books an attempt. Trials never touch run records, missions, rank or mastery. */
export function applyTrial(save: SaveData, id: TrialId, value: number, done: boolean): TrialSummary {
  const def = TRIALS[id];
  const medal = trialMedal(def, value, done);
  const had = save.trials[id];
  const counts = def.goal === 'fastest' ? done : value > 0;
  const newBest = counts && (!had || (def.goal === 'fastest' ? value < had.best : value > had.best));
  const shut = TRIAL_IDS.filter((t) => !trialOpen(save, t));
  const noTrail = (Object.keys(TRAILS) as TrailId[]).filter((t) => !trailOpen(save, t));
  const gained = ([1, 2, 3] as Medal[]).filter((m) => m > (had?.medal ?? 0) && m <= medal);
  if (counts) save.trials[id] = { best: newBest ? value : had!.best, medal: Math.max(medal, had?.medal ?? 0) as Medal };
  const cores = gained.reduce<number>((n, m) => n + MEDAL_CORES[m]!, 0);
  save.cores += cores;
  save.stats.coresEarned += cores;
  return {
    id, value, done, medal, newBest, gained, cores,
    prevBest: had?.best ?? null,
    opened: shut.filter((t) => trialOpen(save, t)),
    trails: noTrail.filter((t) => trailOpen(save, t)),
    achievements: checkAchievements(save, null),
  };
}

/** The medal still to win and what it takes, or null with gold in hand. */
export function nextMedal(id: TrialId, have: Medal): { name: string; at: number; medal: Medal } | null {
  if (have === 3) return null;
  const medal = (have + 1) as Medal;
  return { name: MEDAL_NAMES[medal], at: TRIALS[id].medals[have], medal };
}
