import { COMET } from './comets';
import type { PassiveId, RelicId, ShipId, Stats, TrialId, WeaponId } from '../types';

/** Ring Road, all the way round. */
export const RING_GATES = 36;

export interface TrialDef {
  id: TrialId;
  name: string;
  icon: string;
  color: string;
  /** The order, one short line. */
  text: string;
  tip: string;
  /** 'most': count until the clock or the hull runs out. 'longest': the same, in seconds. 'fastest': finish, and quickly. */
  goal: 'most' | 'longest' | 'fastest';
  /** What is counted ('most' only). */
  unit: string;
  /** Seconds on the clock. */
  limit: number;
  /** Bronze, silver, gold. */
  medals: readonly [number, number, number];
  /** Medals (any metal) needed to open it. */
  needs: number;
  /** Enemies fight as they would this many seconds into a run. */
  age: number;
  /** Galaxy sector it is flown in. */
  sector: number;
  seed: number;
  ship: ShipId;
  weapons: readonly (readonly [WeaponId, number])[];
  passives?: Partial<Record<PassiveId, number>>;
  relics?: readonly RelicId[];
  tune?: (s: Stats) => void;
}

/**
 * Trials: short solo challenges on a fixed ship, loadout and seed, so a medal says something about
 * the pilot and nothing about the Workshop.
 */
export const TRIALS: Record<TrialId, TrialDef> = {
  rings: {
    id: 'rings', name: 'Ring Road', icon: '≫', color: '#b48cff', goal: 'fastest', unit: 'gates', limit: 75, medals: [45, 34, 27],
    text: `Fly through all ${RING_GATES} gates`, tip: 'Every gate gives a push and a dash. Spend both.',
    needs: 0, age: 60, sector: 0, seed: 1601, ship: 'spark', weapons: [['pulse', 2]],
  },
  contact: {
    id: 'contact', name: 'Full Contact', icon: '⚡', color: '#c9b8ff', goal: 'most', unit: 'dash kills', limit: 60, medals: [130, 230, 340],
    text: 'No guns. Destroy them with your dash', tip: 'Line them up: one dash can take a whole row.',
    needs: 0, age: 40, sector: 1, seed: 1602, ship: 'phantom', weapons: [], passives: { dashcoil: 2 },
    tune: (s) => { s.dashCharges = 3; s.dashCooldown = 0.65; s.maxHp = 120; },
  },
  ceasefire: {
    id: 'ceasefire', name: 'Cease Fire', icon: '☮', color: '#a6ffef', goal: 'longest', unit: 'seconds', limit: 90, medals: [25, 40, 60],
    text: 'No guns. Hold the circle and stay in one piece', tip: 'Your hull leaks outside the circle. Dash through shots, not away from them.',
    needs: 0, age: 60, sector: 0, seed: 1603, ship: 'spark', weapons: [],
    tune: (s) => { s.maxHp = 60; },
  },
  derby: {
    id: 'derby', name: 'Demolition Derby', icon: '◍', color: '#d2ff7a', goal: 'most', unit: 'flattened', limit: 60, medals: [180, 380, 580],
    text: 'No guns, one wrecking ball. Flatten them', tip: 'Dash at a crowd: the ball goes through it and comes back for the rest. Flatten 8 at once and the dash is free.',
    needs: 0, age: 50, sector: 1, seed: 1610, ship: 'tug', weapons: [],
    tune: (s) => { s.dashCooldown = 1.4; s.maxHp = 120; },
  },
  chain: {
    id: 'chain', name: "Don't Let Go", icon: '∞', color: '#ffb3f0', goal: 'most', unit: 'combo', limit: 75, medals: [90, 170, 250],
    text: 'Build the longest combo', tip: 'The next group always lights up before the last one is gone. A hit halves the chain.',
    needs: 1, age: 30, sector: 2, seed: 1604, ship: 'spark', weapons: [['pulse', 3]],
  },
  bowl: {
    id: 'bowl', name: 'Ten-Pin Alley', icon: '❄', color: COMET.color, goal: 'most', unit: 'bowled over', limit: 75, medals: [130, 220, 330],
    text: 'No guns. Ten comets: bowl them over', tip: 'Wait for a crowd, then dash into one. If it bounces back, dash it again for free.',
    needs: 2, age: 60, sector: 3, seed: 1609, ship: 'spark', weapons: [],
    tune: (s) => { s.dashCharges = 2; s.dashCooldown = 0.8; s.maxHp = 120; },
  },
  repo: {
    id: 'repo', name: 'Repo Day', icon: '◆', color: '#ffc93c', goal: 'most', unit: 'couriers', limit: 75, medals: [8, 14, 20],
    text: 'Shoot down Loot Couriers', tip: 'They hold a circle around you. Cut the corner and stay close.',
    needs: 3, age: 45, sector: 1, seed: 1605, ship: 'tempest', weapons: [['pulse', 5], ['arc', 3]], passives: { power: 1 },
  },
  rocks: {
    id: 'rocks', name: 'Rock Garden', icon: '✸', color: '#ff9f43', goal: 'most', unit: 'crushed', limit: 60, medals: [180, 320, 460],
    text: 'No guns. Let the meteors do the work', tip: 'The rocks fall where you are going. Lead the crowd there, then leave.',
    needs: 5, age: 60, sector: 2, seed: 1606, ship: 'vanguard', weapons: [],
  },
  duel: {
    id: 'duel', name: 'Express Lane', icon: '♜', color: '#ff6b8a', goal: 'fastest', unit: 'seconds', limit: 90, medals: [46, 36, 28],
    text: 'Bring down the Warden', tip: 'Stay close and between the shots. Distance only costs you damage.',
    needs: 8, age: 180, sector: 0, seed: 1607, ship: 'spark', weapons: [['pulse', 4], ['seeker', 3], ['disc', 2]], passives: { power: 1 },
    tune: (s) => { s.maxHp = 70; },
  },
  glass: {
    id: 'glass', name: 'One Hit Wonder', icon: '◇', color: '#7ff9ff', goal: 'most', unit: 'destroyed', limit: 90, medals: [180, 450, 800],
    text: 'Huge guns, and a hull made of glass', tip: 'The first scratch ends it.',
    needs: 11, age: 240, sector: 3, seed: 1608, ship: 'tempest',
    weapons: [['arc', 5], ['pulse', 5], ['nova', 5], ['orbit', 4]], passives: { power: 4, overclock: 3, amp: 2 }, relics: ['fever', 'twindash'],
    tune: (s) => { s.maxHp = 1; s.armor = 0; s.regen = 0; },
  },
};

export const TRIAL_IDS = Object.keys(TRIALS) as TrialId[];

/** 0 = none, 1 bronze, 2 silver, 3 gold. */
export type Medal = 0 | 1 | 2 | 3;
export const MEDAL_NAMES = ['No medal', 'Bronze', 'Silver', 'Gold'] as const;

/** `done`: a 'fastest' trial was finished (a time only counts then). */
export function trialMedal(def: TrialDef, value: number, done: boolean): Medal {
  if (def.goal === 'fastest') return done ? (def.medals.filter((m) => value <= m).length as Medal) : 0;
  return def.medals.filter((m) => value >= m).length as Medal;
}
