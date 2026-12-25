import { THINGS } from './catalogue';
import type { TrailId } from './save';

/** Rank XP needed to go from `rank` to `rank + 1`. */
export function rankXpNeeded(rank: number): number {
  const r = rank - 1;
  return 500 + 300 * r + 60 * r * r;
}

export function rankXpForRun(score: number, time: number): number {
  return Math.round(Math.sqrt(Math.max(0, score)) * 3 + time * 1.5);
}

export function rankCoreBonus(rank: number): number {
  return 15 + 5 * rank;
}

/** What reaching `rank` unlocks (shown on rank-up). */
export function rankReward(rank: number): string {
  // Below that a new weapon is news enough.
  const page = rank < 10 ? undefined : THINGS.find((t) => t.rank === rank);
  return `${unlockText(rank)}${page ? `, and a new page in the catalogue: ${page.name}` : ''}`;
}

function unlockText(rank: number): string {
  switch (rank) {
    case 2:
      return 'Seeker Swarm joins the upgrade pool, and you can jettison one card a run';
    case 3:
      return 'Relics can now appear in level-ups';
    case 4:
      return 'Gravity Mines joins the upgrade pool, new capital ships may hold the gates';
    case 5:
      return 'Prism Lance joins the upgrade pool, and Gasket opens a module bay in the Workshop';
    case 6:
      return 'Sentry Buoys joins the upgrade pool, +1 reroll in every run';
    case 7:
      return 'Storm Levels open, even without a win';
    case 8:
      return 'Plasma Wake joins the upgrade pool, Ember trail unlocked';
    case 9:
      return 'Starfall joins the upgrade pool, second module bay';
    case 10:
      return 'Aurora trail unlocked';
    case 12:
      return 'Prism trail unlocked';
    default:
      return `+${rankCoreBonus(rank)} cores`;
  }
}

/** `medals`: Trials medals needed on top of the rank. */
export const TRAILS: Record<TrailId, { name: string; color: string; rank: number; medals?: number; row?: true }> = {
  default: { name: 'Ice', color: '#7ff9ff', rank: 1 },
  ember: { name: 'Ember', color: '#ff8c42', rank: 8 },
  aurora: { name: 'Aurora', color: '#6dff8a', rank: 10 },
  prism: { name: 'Prism', color: '#ff4fd2', rank: 12 },
  laurel: { name: 'Laurel', color: '#ffd75e', rank: 1, medals: 20 },
  carpet: { name: 'Red Carpet', color: '#ff5a72', rank: 1, row: true },
};

/** The Storm Level ladder opens with the first win, or at this rank. */
export const STORM_RANK = 7;
