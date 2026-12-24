import { SHIPS, SHIP_IDS } from '../game/content/ships';
import { SHIP_ULT, ULTS } from '../game/content/ults';
import type { ShipId, UltId } from '../game/types';
import type { PaintId } from './paint';
import type { SaveData } from './save';

/** Ship XP needed for each mastery level (index 0 = level 1). Ships earn what your rank earns. */
export const MASTERY_XP = [0, 2000, 7000, 16000, 32000] as const;
export const MAX_MASTERY = MASTERY_XP.length;
/** From here the ship's ultimate can be fitted to any other ship. */
export const LEND_MASTERY = 3;

export const PAINT_MASTERY: Record<PaintId, number> = { stock: 1, racing: 4, ace: 5 };

/** Racing colours per ship. All cool: warm hulls belong to the Lattice. */
const RACING: Record<ShipId, { name: string; color: string }> = {
  spark: { name: 'Spring Green', color: '#8dff9a' },
  vanguard: { name: 'Periwinkle', color: '#9ab4ff' },
  tempest: { name: 'Aquamarine', color: '#7fffd4' },
  bastion: { name: 'Lime Cordial', color: '#c8ff8a' },
  phantom: { name: 'Ghost Blue', color: '#9fe8ff' },
  carton: { name: 'Moving Day', color: '#9fc4ff' },
  tug: { name: 'Motorway Blue', color: '#8fb8ff' },
};

export function paintOf(ship: ShipId, paint: PaintId): { name: string; color: string } {
  if (paint === 'racing') return RACING[ship];
  if (paint === 'ace') return { name: 'Ace White', color: '#f4fbff' };
  return { name: 'Fleet Issue', color: SHIPS[ship].color };
}

export function masteryLevel(xp: number): number {
  let level = 1;
  while (level < MAX_MASTERY && xp >= MASTERY_XP[level]!) level++;
  return level;
}

export const shipMastery = (save: SaveData, ship: ShipId): number => masteryLevel(save.mastery[ship] ?? 0);

/** Progress through the current level, 0..1 (1 = mastered). */
export function masteryFraction(xp: number): number {
  const level = masteryLevel(xp);
  if (level >= MAX_MASTERY) return 1;
  const from = MASTERY_XP[level - 1]!;
  return (xp - from) / (MASTERY_XP[level]! - from);
}

/** Cores that come with a level (0 = the reward is the unlock itself). */
export const masteryCores = (level: number): number => (level === 2 ? 60 : level === 5 ? 200 : 0);

export function masteryReward(ship: ShipId, level: number): string {
  switch (level) {
    case 2:
      return `+${masteryCores(2)} cores`;
    case LEND_MASTERY:
      return `${ULTS[SHIP_ULT[ship]].name} can be fitted to any ship`;
    case 4:
      return `${RACING[ship].name} paint`;
    case 5:
      return `Ace White paint and +${masteryCores(5)} cores`;
    default:
      return '';
  }
}

/** Ultimates `ship` may fly with: its own first, then the ones other ships have learned to lend. */
export function ultChoices(save: SaveData, ship: ShipId): UltId[] {
  return [SHIP_ULT[ship], ...SHIP_IDS.filter((id) => id !== ship && shipMastery(save, id) >= LEND_MASTERY).map((id) => SHIP_ULT[id])];
}

/** The ultimate fitted to `ship` (its own if the saved choice is not available). */
export function fittedUlt(save: SaveData, ship: ShipId): UltId {
  const want = save.loadout.ult[ship];
  return want && ultChoices(save, ship).includes(want) ? want : SHIP_ULT[ship];
}

export function wornPaint(save: SaveData, ship: ShipId): PaintId {
  const want = save.loadout.paint[ship];
  return want && shipMastery(save, ship) >= PAINT_MASTERY[want] ? want : 'stock';
}
