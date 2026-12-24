import type { SignalId } from '../types';

export interface SignalDef {
  id: SignalId;
  name: string;
  icon: string;
  color: string;
  /** The order, short enough for the HUD strip. */
  text: string;
  reward: string;
  /** Seconds before it is lost. */
  limit: number;
  /** Earliest run time. */
  from: number;
}

export const SIGNALS: Record<SignalId, SignalDef> = {
  beacon: {
    id: 'beacon', name: 'Distress Beacon', icon: '⌖', color: '#7ff9ff', limit: 34, from: 0,
    text: 'Fly to the beacon and hold the circle', reward: 'Cache',
  },
  hunt: {
    id: 'hunt', name: 'Kill Order', icon: '☄', color: '#ff6b8a', limit: 20, from: 0,
    text: 'Destroy the marked number in time', reward: 'Overdrive + cores',
  },
  meteors: {
    id: 'meteors', name: 'Meteor Shower', icon: '✸', color: '#ff9f43', limit: 13, from: 90,
    text: 'Stay out of the circles. Let them hit the crowd', reward: 'Repairs + cores',
  },
  slipstream: {
    id: 'slipstream', name: 'Slipstream', icon: '≫', color: '#b48cff', limit: 9, from: 0,
    text: 'Fly through every gate', reward: 'Magnet + cores',
  },
  courier: {
    id: 'courier', name: 'Loot Courier', icon: '◆', color: '#ffc93c', limit: 19, from: 0,
    text: 'Shoot it down before it gets away', reward: 'Cache + cores',
  },
  pod: {
    id: 'pod', name: 'Stranded Pod', icon: '♥', color: '#7dffb2', limit: 36, from: 0,
    text: 'Dash through the crystal to crack it', reward: 'A wingmate',
  },
};

/** Dealt from a shuffled bag. The pod is not in it: it comes when there is somebody to rescue. */
export const SIGNAL_IDS: readonly SignalId[] = ['beacon', 'hunt', 'meteors', 'slipstream', 'courier'];

/** First signal, pause between signals, and how long before a capital ship the channel goes quiet. */
export const SIGNAL_FIRST = 55;
export const SIGNAL_GAP = 38;
export const SIGNAL_BOSS_QUIET = 22;

export const BEACON = { radius: 125, hold: 6.5, distance: 430 } as const;
export const GATES = { count: 6, radius: 62, spacing: 285, perGate: 4.5, boost: 1.35, boostTime: 1.4 } as const;
export const METEOR = { every: 0.3, fuse: 1.05, radius: 88, hurt: 15, damage: 70 } as const;
export const COURIER = { orbit: 290, flee: 560 } as const;
