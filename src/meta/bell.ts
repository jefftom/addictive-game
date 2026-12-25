import { ENEMIES, GATEKEEPERS } from '../game/content/enemies';
import type { EnemyKind } from '../game/types';
import type { RunResult } from './result';
import type { SaveData } from './save';

/**
 * The ship's bell. A captain who brings the ship down keeps it as a souvenir, and is sure to be at their gate
 * the next time, wearing it. Beat them and it hangs on the bridge again. Nothing else changes hands: whoever
 * never goes back for it misses nothing but a rematch.
 */
export interface BellState {
  /** The captain who has it; null = it hangs on the bridge. */
  by: EnemyKind | null;
  /** Times it was won back. */
  won: number;
}

/** Cores for bringing it home. */
export const BELL_CORES = 30;

export function normalizeBell(raw: unknown): BellState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof BellState, unknown>>;
  return {
    by: GATEKEEPERS.find((k) => k === r.by) ?? null,
    won: typeof r.won === 'number' && Number.isFinite(r.won) && r.won > 0 ? Math.floor(r.won) : 0,
  };
}

/** The name of whoever has it. */
export const bellHolder = (save: Pick<SaveData, 'bell'>): string | null => (save.bell.by ? ENEMIES[save.bell.by].name : null);

/** In the middle of a sentence: "the Hydra", but "Madame Loom". */
export const midName = (name: string): string => name.replace(/^The /, 'the ');

export interface BellNews {
  /** Won back this run, from whom. */
  back: string | null;
  /** Taken this run, by whom, and from whom when it was not aboard. */
  taken: string | null;
  from: string | null;
}

/** Books what became of the bell; null when nothing did. The bell goes to whoever won last: captains play cards for it. */
export function applyBell(save: SaveData, r: Pick<RunResult, 'bellBack' | 'fellTo'>): BellNews | null {
  const { bell } = save;
  const news: BellNews = { back: null, taken: null, from: null };
  if (r.bellBack && bell.by) {
    // Whoever wore it in this run. If another captain got hold of it while the run was left open, it is home all the same.
    news.back = ENEMIES[r.bellBack].name;
    bell.by = null;
    bell.won++;
  }
  if (r.fellTo && r.fellTo !== bell.by) {
    news.from = bellHolder(save);
    news.taken = ENEMIES[r.fellTo].name;
    bell.by = r.fellTo;
  }
  return news.back || news.taken ? news : null;
}
