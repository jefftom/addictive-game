import type { ShipId, Stats, WeaponId } from '../types';

export interface ShipDef {
  id: ShipId;
  name: string;
  color: string;
  weapon: WeaponId;
  trait: string;
  unlockText: string;
  /** Achievement id that unlocks this ship (null = always unlocked). */
  unlockAchievement: string | null;
  apply: (s: Stats) => void;
  /** Bastion: dash end releases a shockwave. */
  dashNova?: boolean;
  /** The Wide Load: tows a wrecking ball. */
  ball?: boolean;
  /** The Cardboard Box: this many lives, on a hull this small a share of everybody else's. */
  lives?: number;
  hull?: number;
  /** Kept out of every list until it is found. */
  secret?: boolean;
}

export const SHIPS: Record<ShipId, ShipDef> = {
  spark: {
    id: 'spark', name: 'Glimmer of Hope', color: '#7ff9ff', weapon: 'pulse',
    trait: 'Balanced all-rounder.',
    unlockText: 'Unlocked',
    unlockAchievement: null,
    apply: () => {},
  },
  vanguard: {
    id: 'vanguard', name: 'Immovable Object', color: '#a6ffef', weapon: 'orbit',
    trait: '+40 HP, +2 armor, −8% speed.',
    unlockText: 'Survive 3:00 in a run',
    unlockAchievement: 'survive3',
    apply: (s) => { s.maxHp += 40; s.armor += 2; s.speed *= 0.92; },
  },
  tempest: {
    id: 'tempest', name: 'Already Gone', color: '#c9b8ff', weapon: 'arc',
    trait: '+15% speed, +10% crit, −20 HP.',
    unlockText: 'Reach a 150 combo',
    unlockAchievement: 'combo150',
    apply: (s) => { s.speed *= 1.15; s.crit += 0.1; s.maxHp -= 20; },
  },
  bastion: {
    id: 'bastion', name: 'Big Warm Hug', color: '#6fd2ff', weapon: 'nova',
    trait: '+20 HP. Dash end: 26-damage knockback blast.',
    unlockText: 'Defeat the Warden',
    unlockAchievement: 'warden',
    apply: (s) => { s.maxHp += 20; },
    dashNova: true,
  },
  phantom: {
    id: 'phantom', name: 'Definitely Not Here', color: '#ffb3f0', weapon: 'seeker',
    trait: '2 dash charges, −30% dash cooldown, −30 HP.',
    unlockText: '10 perfect dashes in one run',
    unlockAchievement: 'perfect10',
    apply: (s) => { s.dashCharges += 1; s.dashCooldown *= 0.7; s.maxHp -= 30; },
  },
  carton: {
    id: 'carton', name: 'Cardboard Box', color: '#ffe9c4', weapon: 'disc',
    trait: 'Nine lives, on a quarter of a hull each.',
    unlockText: 'Find all nine paw prints',
    unlockAchievement: 'ninelives',
    apply: (s) => { s.revives += 8; },
    lives: 9,
    hull: 0.25,
    secret: true,
  },
  tug: {
    id: 'tug', name: 'Wide Load', color: '#d2ff7a', weapon: 'mines',
    trait: 'Tows a wrecking ball. Turn to swing it, dash to throw it; it grows on what it flattens. −6% speed.',
    unlockText: 'Destroy 10,000 aliens in total',
    unlockAchievement: 'kills10k',
    apply: (s) => { s.speed *= 0.94; },
    ball: true,
  },
};

/**
 * The Wide Load's ball. It trails on a chain and keeps its own momentum: fly past it or turn hard and the chain
 * whips it round. A dash throws it ahead at full speed on `lob` of chain, which snaps it back. Damage is `damage` plus `perSpeed` for every unit per second it moves at, and grows with
 * dash power; below `floor` it only rolls. Fast enough (`swat`) it knocks shots out of space.
 */
export const BALL = {
  chain: 130, lob: 680, r: 24, drag: 0.35, snap: 1.8, max: 1500, floor: 110, swat: 330, again: 0.24, damage: 6, perSpeed: 0.05,
  /** Every alien it flattens makes it bigger: half of `grow` on top after `half` of them, all of it never quite. */
  grow: 1.6, half: 130,
  /** Sizes worth shouting about. */
  steps: [1.3, 1.6, 1.9, 2.2],
  /** A throw counts for `air` seconds: out and back once. Flatten `full` with one and the dash is given back. */
  air: 1.2, full: 8,
  /**
   * Its ultimate: a ball `swell` times the size in circles up to `lead` wide, `spin` radians a second and `lash` a
   * hit, then a `slam` over `blast`. Captains take the usual share; the chain winds back in at `winch`.
   */
  lead: 400, spin: 8.5, swell: 2, lash: 46, blast: 270, slam: 120, boss: 0.4, winch: 700,
} as const;

/** Lives a ship like the Box still has, the one it is on included. */
export const livesLeft = (p: { stats: Stats; revivesUsed: number }): number => p.stats.revives - p.revivesUsed + 1;

export const SHIP_IDS = Object.keys(SHIPS) as ShipId[];
