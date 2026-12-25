import { mixesFlown } from './house';
import { rowBest } from './row';
import type { SaveData } from './save';

/** What the title screen can lead to besides a run, the squad, the log and the settings, which are always there; and packed lunches, which wait at launch. */
export type DoorId = 'lunch' | 'break' | 'daily' | 'hangar' | 'workshop' | 'records' | 'trials' | 'storm' | 'party' | 'house' | 'row';

/** Runs flown before each one shows: the first visit asks a single question, and every early run brings something new. */
export const DOORS: Record<DoorId, number> = { lunch: 2, break: 1, daily: 1, hangar: 1, workshop: 1, records: 1, trials: 2, storm: 3, party: 3, house: 4, row: 5 };

const NEWS: Record<number, { name: string; text: string }> = {
  1: { name: 'NEW ON THE TITLE SCREEN', text: 'Coffee Break, the whole storm in four minutes. The Daily Run. A Hangar, a Workshop, and a wall for your records.' },
  2: { name: 'TRIALS', text: 'One minute, one skill, three medals. Find them on the title screen.' },
  3: { name: 'PARTY GAMES', text: 'Six quick games on one ring, against the crew or whoever is on the sofa. Find them on the title screen.' },
  4: { name: 'HOUSE RULES', text: 'Eighteen silly twists, any mix, nothing at stake. Find them on the title screen.' },
  5: { name: "CAPTAINS' ROW", text: 'All seven captains, one after another, against the clock. Find it at the top of the Trials.' },
};

/** A door also opens early for whoever has something waiting behind it. */
export function doorOpen(save: SaveData, id: DoorId): boolean {
  return (
    save.stats.runs >= DOORS[id] ||
    (id === 'trials' && (save.dares.length > 0 || Object.keys(save.trials).length > 0)) ||
    (id === 'storm' && save.storm.unlocked > 0) ||
    (id === 'party' && (save.party.nights > 0 || save.coop.runs > 0)) ||
    (id === 'house' && mixesFlown(save) > 0) ||
    (id === 'row' && (save.stats.victories > 0 || rowBest(save) !== null))
  );
}

/** What the run just booked opened, for the results screen. */
export const doorNews = (save: SaveData): { name: string; text: string } | null => NEWS[save.stats.runs] ?? null;
