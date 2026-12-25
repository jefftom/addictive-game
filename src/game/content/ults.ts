import type { ShipId, UltId } from '../types';

export interface UltDef {
  id: UltId;
  name: string;
  icon: string;
  /** One line for the Hangar and the lobby. */
  text: string;
  /** Seconds it stays active. */
  duration: number;
}

export const ULTS: Record<UltId, UltDef> = {
  finale: {
    id: 'finale', name: 'Grand Finale', icon: '✺', duration: 3,
    text: 'Spins and fires piercing bolts in every direction for 3 s.',
  },
  ram: {
    id: 'ram', name: 'Irresistible Force', icon: '⬢', duration: 4.5,
    text: '4.5 s of invulnerable ramming speed. Everything you touch shatters.',
  },
  thunder: {
    id: 'thunder', name: 'And Another Thing', icon: 'ϟ', duration: 2.6,
    text: 'Fires back-to-back lightning at the toughest enemies in sight for 2.6 s.',
  },
  hug: {
    id: 'hug', name: 'Group Hug', icon: '◉', duration: 1.3,
    text: 'Pulls everything in close, then lets go very hard. Repairs 25% hull.',
  },
  timeout: {
    id: 'timeout', name: 'Time Out', icon: '⧖', duration: 4,
    text: 'Freezes every enemy and every shot in space for 4 s. You keep moving.',
  },
  reddot: {
    id: 'reddot', name: 'The Red Dot', icon: '•', duration: 3.4,
    text: 'A red dot dances for 3.4 s and every alien near it gives chase. Then the paw comes down.',
  },
  swing: {
    id: 'swing', name: 'Mind Your Heads', icon: '◍', duration: 3.4,
    text: 'A wrecking ball swings round you in ever wider circles for 3.4 s, then lands. Hard.',
  },
};

export const SHIP_ULT: Record<ShipId, UltId> = {
  spark: 'finale',
  vanguard: 'ram',
  tempest: 'thunder',
  bastion: 'hug',
  phantom: 'timeout',
  carton: 'reddot',
  tug: 'swing',
};

/** Charge points: what fills the meter. */
export const ULT_CHARGE = { kill: 1, elite: 14, boss: 45, perfect: 4, hurt: 10 } as const;

/**
 * A shot that passes the hull within `reach` units is a close shave: it fills `charge` of the ultimate meter
 * (a share, so it is worth the same in minute one and minute ten; a squad splits it) and gives the combo `combo` seconds back.
 */
export const SHAVE = { reach: 26, charge: 0.015, combo: 0.5 } as const;

/**
 * Tag team: a second captain who fires within `window` seconds of the first ties a burning rope between the ships.
 * It hits whatever it touches `every` so often, hauls in aliens within `haul` of its middle at `pull` units a second
 * (never towards the ships at its ends), and lets go with a blast that grows with every captain on it.
 */
export const TAG = { window: 2, duration: 5, reach: 30, haul: 190, pull: 210, every: 0.1, damage: 18, blast: 200, blastEach: 50, blastDamage: 110, invuln: 1.2 } as const;

/** Charge requirement per pilot by squad size (kills are shared out between more pilots). */
export const ULT_COOP_NEED = [1, 0.74, 0.6, 0.52] as const;

/** Ultimates hit capital ships for this fraction of their damage (they melt crowds, not bosses). */
export const ULT_BOSS_DAMAGE = 0.4;
