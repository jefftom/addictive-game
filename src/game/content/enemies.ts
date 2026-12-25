import type { EnemyKind, Shape } from '../types';

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  shape: Shape;
  color: string;
  r: number;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
  score: number;
  /** Knockback resistance; higher is heavier. */
  mass: number;
  /** Director "threat points" per spawn. */
  cost: number;
  /** Run time (s) at which the director starts spawning this kind. */
  unlockAt: number;
  /** Relative spawn weight once unlocked. */
  weight: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  drifter: {
    kind: 'drifter', name: 'Drone', shape: 'tri', color: '#ff3d6e',
    r: 13, hp: 10, speed: 74, damage: 8, xp: 1, score: 10, mass: 1, cost: 1, unlockAt: 0, weight: 10,
  },
  swarmling: {
    kind: 'swarmling', name: 'Swarm Dart', shape: 'dart', color: '#ff8c42',
    r: 8, hp: 5, speed: 132, damage: 5, xp: 1, score: 5, mass: 0.6, cost: 0.45, unlockAt: 30, weight: 6,
  },
  dasher: {
    kind: 'dasher', name: 'Lancer', shape: 'diamond', color: '#ffd23f',
    r: 12, hp: 20, speed: 82, damage: 12, xp: 2, score: 20, mass: 1, cost: 2.2, unlockAt: 60, weight: 4,
  },
  splitter: {
    kind: 'splitter', name: 'Cell', shape: 'circle', color: '#b15cff',
    r: 16, hp: 30, speed: 66, damage: 10, xp: 2, score: 20, mass: 1.5, cost: 2.5, unlockAt: 90, weight: 3,
  },
  splitling: {
    kind: 'splitling', name: 'Cellet', shape: 'circle', color: '#d79bff',
    r: 9, hp: 8, speed: 112, damage: 6, xp: 1, score: 5, mass: 0.7, cost: 0.5, unlockAt: 9999, weight: 0,
  },
  shooter: {
    kind: 'shooter', name: 'Gunship', shape: 'hex', color: '#ff4fd2',
    r: 15, hp: 28, speed: 72, damage: 8, xp: 3, score: 25, mass: 1.2, cost: 3, unlockAt: 120, weight: 3,
  },
  brute: {
    kind: 'brute', name: 'Bulwark Hauler', shape: 'square', color: '#ff5233',
    r: 26, hp: 110, speed: 52, damage: 18, xp: 6, score: 40, mass: 4, cost: 6, unlockAt: 150, weight: 2,
  },
  // Unarmed: spawned only by the Loot Courier signal.
  courier: {
    kind: 'courier', name: 'Loot Courier', shape: 'dart', color: '#ffc93c',
    r: 17, hp: 300, speed: 158, damage: 0, xp: 10, score: 300, mass: 3, cost: 0, unlockAt: 9999, weight: 0,
  },
  popper: {
    kind: 'popper', name: 'Fuse Pod', shape: 'circle', color: '#ff6a1f',
    r: 12, hp: 15, speed: 112, damage: 6, xp: 2, score: 15, mass: 1, cost: 2, unlockAt: 195, weight: 3,
  },
  parasol: {
    kind: 'parasol', name: 'Parasol', shape: 'hex', color: '#ffa8d8',
    r: 17, hp: 65, speed: 64, damage: 8, xp: 5, score: 45, mass: 2.5, cost: 5, unlockAt: 250, weight: 1.2,
  },
  needler: {
    kind: 'needler', name: 'Needler', shape: 'diamond', color: '#ff2f9e',
    r: 13, hp: 30, speed: 70, damage: 11, xp: 3, score: 30, mass: 1, cost: 3.5, unlockAt: 300, weight: 1.3,
  },
  // Always spawned as a linked pair; `cost` is for one half.
  tether: {
    kind: 'tether', name: 'Tether Twin', shape: 'diamond', color: '#ff5ce1',
    r: 12, hp: 34, speed: 118, damage: 12, xp: 3, score: 25, mass: 1.2, cost: 3, unlockAt: 375, weight: 1.6,
  },
  warden: {
    kind: 'warden', name: 'The Warden', shape: 'boss_hex', color: '#ff2d55',
    r: 52, hp: 3500, speed: 46, damage: 25, xp: 150, score: 5000, mass: 40, cost: 0, unlockAt: 9999, weight: 0,
  },
  hydra: {
    kind: 'hydra', name: 'The Hydra', shape: 'boss_star', color: '#ff7a1a',
    r: 44, hp: 10000, speed: 74, damage: 28, xp: 300, score: 10000, mass: 40, cost: 0, unlockAt: 9999, weight: 0,
  },
  voidheart: {
    kind: 'voidheart', name: 'The Void Heart', shape: 'boss_core', color: '#9d4dff',
    r: 60, hp: 22000, speed: 34, damage: 30, xp: 600, score: 20000, mass: 60, cost: 0, unlockAt: 9999, weight: 0,
  },
  // Understudies: same hull budget as the keeper of their gate.
  loom: {
    kind: 'loom', name: 'Madame Loom', shape: 'boss_hex', color: '#ff5f9e',
    r: 50, hp: 3500, speed: 58, damage: 24, xp: 150, score: 5000, mass: 40, cost: 0, unlockAt: 9999, weight: 0,
  },
  magpie: {
    kind: 'magpie', name: 'The Magpie', shape: 'boss_star', color: '#ffb52e',
    r: 42, hp: 9000, speed: 165, damage: 26, xp: 300, score: 10000, mass: 40, cost: 0, unlockAt: 9999, weight: 0,
  },
  metronome: {
    kind: 'metronome', name: 'The Metronome', shape: 'boss_core', color: '#e04dff',
    r: 58, hp: 21000, speed: 36, damage: 30, xp: 600, score: 20000, mass: 60, cost: 0, unlockAt: 9999, weight: 0,
  },
  // Overtime only: he comes to read you the poem he left to write (facetius.ts).
  facetius: {
    kind: 'facetius', name: 'Overlord Facetius', shape: 'boss_core', color: '#ff2bd6',
    r: 56, hp: 60000, speed: 95, damage: 30, xp: 900, score: 60000, mass: 80, cost: 0, unlockAt: 9999, weight: 0,
  },
};

/**
 * Capital ships shrug off part of anything beyond a steady burn, so a runaway
 * build still gets to see the whole fight: `room` of the hull may go at once,
 * `cool` of it is forgiven every second, and only `leak` of the rest lands.
 */
export const BOSS_ARMOUR = { room: 0.1, cool: 0.045, leak: 0.15 } as const;

export const BOSS_KINDS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['warden', 'hydra', 'voidheart', 'loom', 'magpie', 'metronome', 'facetius']);

export const SPAWNABLE: EnemyKind[] = ['drifter', 'swarmling', 'dasher', 'splitter', 'shooter', 'brute', 'popper', 'parasol', 'needler', 'tether'];

export interface BossSlot {
  at: number;
  kind: EnemyKind;
  title: string;
  /** Who may hold this gate instead. */
  understudy: { kind: EnemyKind; title: string };
}

export const BOSS_SCHEDULE: BossSlot[] = [
  { at: 180, kind: 'warden', title: 'Keeper of the First Gate', understudy: { kind: 'loom', title: 'Mind the Hem' } },
  { at: 360, kind: 'hydra', title: 'It Hunts in Spirals', understudy: { kind: 'magpie', title: 'Finders, Keepers' } },
  { at: 540, kind: 'voidheart', title: 'The Storm Has a Heart', understudy: { kind: 'metronome', title: 'It Never Misses a Beat' } },
];

/** The six captains who hold the gates. The Overlord holds nothing but the floor. */
export const GATEKEEPERS: readonly EnemyKind[] = BOSS_SCHEDULE.flatMap((b) => [b.kind, b.understudy.kind]);

/**
 * A captain comes in: the run holds its breath for `hold` seconds, then starts again slowly. It is down after `land`,
 * and from `look` on a dash cuts the rest short. Real seconds; the clock of the run stands still.
 */
export const ENTRANCE = { land: 0.3, look: 0.65, hold: 1.15, slow: 0.4, after: 0.5 } as const;

/** Seconds between the fall of a captain with the ship's bell and somebody ringing it. */
export const BELL_RINGS_IN = 0.7;

export const VICTORY_TIME = 600;
