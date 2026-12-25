import { BOSS_SCHEDULE, GATEKEEPERS } from '../game/content/enemies';
import type { EnemyKind } from '../game/types';
import type { SaveData } from './save';

/**
 * The shelf on the bridge: something from every captain ever beaten, on a stand that gets better the more often
 * it happens. Nothing new is stored for it: the Field Guide has counted them all along.
 */
export const TROPHY_KINDS: readonly EnemyKind[] = [...GATEKEEPERS, 'facetius'];

export const STANDS = [
  { at: 1, name: 'wooden' },
  { at: 5, name: 'silver' },
  { at: 15, name: 'gold' },
] as const;

export const timesBeaten = (save: SaveData, kind: EnemyKind): number => save.guide.seen[`captain:${kind}`] ?? 0;

/** 0 = an empty spot, otherwise the n-th of STANDS. */
export const standFor = (beaten: number): number => STANDS.filter((s) => beaten >= s.at).length;

export const trophiesWon = (save: SaveData): number => TROPHY_KINDS.filter((k) => timesBeaten(save, k) > 0).length;

/** Where the ship has got to, as seen through the window: the furthest sector a captain ever let it into. */
export const windowSector = (save: SaveData): number =>
  BOSS_SCHEDULE.reduce((far, s, i) => (timesBeaten(save, s.kind) + timesBeaten(save, s.understudy.kind) > 0 ? i + 1 : far), 0);

export interface TrophyNews {
  kind: EnemyKind;
  /** The stand it has now; 1 = it is new on the shelf. */
  stand: number;
}

/** What a run changed on the shelf. Call it once the Field Guide has booked `finds`. */
export function trophyNews(save: SaveData, finds: Record<string, number> | undefined): TrophyNews[] {
  return TROPHY_KINDS.flatMap((kind) => {
    const now = timesBeaten(save, kind);
    const stand = standFor(now);
    return stand > standFor(now - (finds?.[`captain:${kind}`] ?? 0)) ? [{ kind, stand }] : [];
  });
}
