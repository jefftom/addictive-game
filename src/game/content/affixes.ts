import type { AffixId } from '../types';

export interface AffixDef {
  id: AffixId;
  name: string;
  icon: string;
  color: string;
  /** What to do about it (Codex, and the first call-out). */
  text: string;
  /** The same in a few words, for the call-out. */
  hint: string;
  /** Hull and speed multipliers on top of the elite's own. */
  hp: number;
  speed: number;
}

export const AFFIXES: Record<AffixId, AffixDef> = {
  warded: {
    id: 'warded', name: 'Warded', icon: '⬡', color: '#7ff9ff', hp: 0.85, speed: 1,
    text: 'A shield soaks up your fire. Dash through it to shatter the shield at once.',
    hint: 'Dash through it to break the shield',
  },
  volatile: {
    id: 'volatile', name: 'Volatile', icon: '✹', color: '#ff9f43', hp: 0.9, speed: 1,
    text: 'Blows up a second after it dies. Lure the crowd in, then get clear.',
    hint: 'Blows up after it dies. Stand clear',
  },
  swift: {
    id: 'swift', name: 'Swift', icon: '»', color: '#6dff8a', hp: 0.75, speed: 1.55,
    text: 'Half again as fast, with a thinner hull.',
    hint: 'Fast, but its hull is thin',
  },
  commander: {
    id: 'commander', name: 'Commander', icon: '♛', color: '#ff4fd2', hp: 1, speed: 1,
    text: 'Brings an escort and hurries everything near it. Kill it and the escort breaks.',
    hint: 'Destroy it and the escort breaks',
  },
  hoarder: {
    id: 'hoarder', name: 'Hoarder', icon: '◈', color: '#ffc93c', hp: 1.15, speed: 0.95,
    text: 'Eats the shards around it. Destroy it to get them all back, with interest.',
    hint: 'It eats shards. Take them back',
  },
};

export const AFFIX_IDS: readonly AffixId[] = ['warded', 'volatile', 'swift', 'commander', 'hoarder'];

/** Warded: shield strength as a share of the hull. */
export const WARD_SHARE = 0.6;
/** Volatile: fuse (s), blast radius, damage to pilots, and to aliens as a share of the elite's hull. */
export const VOLATILE = { fuse: 1.1, radius: 155, hurt: 20, share: 0.55 } as const;
/** Commander: aura radius, aura speed, and the share of hull its escort loses when it falls. */
export const COMMANDER = { radius: 250, speed: 1.3, escort: 7, rout: 0.75 } as const;
/** Hoarder: reach, pull speed, and the interest paid on what it swallowed. */
export const HOARDER = { radius: 270, pull: 330, interest: 1.6 } as const;
/** Elites carry two affixes from this time on. */
export const DOUBLE_AFFIX_AT = 300;
