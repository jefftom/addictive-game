import type { PassiveId, ShipName, WeaponId } from '../types';

export const NOUNS: Record<WeaponId, string> = {
  pulse: 'Doorbell', orbit: 'Salad Spinner', nova: 'Sneeze', arc: 'Toaster', disc: 'Dinner Plate', seeker: 'Beehive',
  mines: 'Pothole', lance: 'Toothpick', buoys: 'Garden Gnome', wake: 'Barbecue', starfall: 'Chandelier',
};

export const WORDS: Record<PassiveId, string> = {
  power: 'Unreasonable', overclock: 'Overcaffeinated', amp: 'Extra-Large', thrusters: 'Runaway', magnet: 'Clingy', plating: 'Well-Padded',
  nanites: 'Self-Cleaning', fortune: 'Suspiciously Lucky', velocity: 'Impatient', dashcoil: 'Fidgety', crit: 'Nitpicking',
};

export const shipName = (n: ShipName): string => `The ${WORDS[n.passive]} ${NOUNS[n.weapon]}`;
