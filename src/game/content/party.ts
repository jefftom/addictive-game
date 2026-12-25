import type { PartyId } from '../types';

export interface PartyDef {
  id: PartyId;
  name: string;
  icon: string;
  color: string;
  /** The whole rulebook, one breath long. */
  rule: string;
  /** Said under it. */
  tip: string;
  /** Seconds before whoever is ahead wins. */
  limit: number;
  /** Last one standing wins; the other games are won by points. */
  last: boolean;
}

export const PARTY_IDS: readonly PartyId[] = ['shove', 'potato', 'crown', 'shards', 'beams', 'dodge'];

export const PARTY_GAMES: Record<PartyId, PartyDef> = {
  shove: {
    id: 'shove', name: 'Shove Off', icon: '◎', color: '#7ff9ff', limit: 75, last: true,
    rule: 'Dash into the others. Last one on the ring wins', tip: 'The ring shrinks. Your own dash can carry you off it',
  },
  potato: {
    id: 'potato', name: 'Hot Engine', icon: '♨', color: '#ff9a5a', limit: 90, last: true,
    rule: 'Touch somebody to hand over the engine', tip: 'The faster it knocks, the sooner it goes',
  },
  crown: {
    id: 'crown', name: 'Crown Duty', icon: '♛', color: '#ffd76a', limit: 60, last: false,
    rule: 'Wear the crown for ten seconds in all', tip: 'A dash knocks it off',
  },
  shards: {
    id: 'shards', name: 'Shard Rush', icon: '◆', color: '#b4ff6a', limit: 35, last: false,
    rule: 'Grab the most shards', tip: 'A dash makes the others drop theirs. Gold ones count five',
  },
  beams: {
    id: 'beams', name: 'Lighthouse', icon: '✺', color: '#ffb35a', limit: 80, last: true,
    rule: 'Dash through the light', tip: 'Three burns and you are out',
  },
  dodge: {
    id: 'dodge', name: 'Comet Tennis', icon: '☄', color: '#c9b8ff', limit: 60, last: true,
    rule: 'Dash into a comet to send it at somebody', tip: 'Dash into one that is coming for you and it goes back',
  },
};

/** How everybody flies, whatever the ship. */
export const PARTY_SHIP = {
  speed: 235,
  grip: 9,
  dashSpeed: 860,
  dashTime: 0.17,
  /** Speed kept when a dash ends. */
  glide: 0.32,
  recharge: 1.3,
  /** Seconds a dash shields past its end. */
  after: 0.1,
  /** Hull for collisions between captains. */
  hull: 19,
  /** Shoved by a dash: speed, and seconds without a grip on the ship. */
  shove: 720,
  reel: 0.34,
  slide: 3.2,
  /** Speed left to whoever landed the hit. */
  recoil: 0.18,
} as const;

/** The round: seconds of countdown, seconds to enjoy the end, the ring, and stars to win the night. */
export const PARTY = { ready: 3, outro: 2.1, ring: 300, spots: 215, stars: 3, pips: 3, burnt: 1.4 } as const;

export const SHOVE = { from: 3, to: 36, small: 100 } as const;

export const POTATO = {
  /** Shortest and longest fuse of the first engine, and what each one after it is short of that. */
  fuse: [9, 14], shorter: 1.6,
  /** Nobody can hand it straight back, and a new holder is held up for a moment. */
  back: 0.7, stun: 0.3, speed: 1.12, pause: 1.3, blast: 170,
} as const;

export const CROWN = {
  goal: 10, r: 16, speed: 0.93, pop: 400, lock: 0.4, drag: 2.4,
  /** Seconds it sits tight on a new head. */
  tight: 0.9,
} as const;

export const SHARDS = {
  start: 14, rate: 2.6, rush: 8, max: 42, gold: 7, goldWorth: 5, r: 12, pull: 62, spill: 0.4, least: 2, most: 12, lock: 0.45,
  /** Seconds between two spills by the same captain. */
  mercy: 1.6,
} as const;

export const BEAMS = {
  hub: 48, half: 6, ship: 9, warm: 1.4,
  /** When each beam switches on. Every other one turns the other way. */
  at: [0, 6, 16, 27],
  slow: 0.72, up: 0.026, fast: 2.1,
} as const;

export const TENNIS = { r: 17, launch: 720, back: 1.12, fast: 1150, hot: 3, calm: 85, wall: 0.95, cone: 0.55, small: 140, from: 10, to: 38, knock: 420 } as const;

/** Whoever is out rides the rim and throws cushions at the rest. */
export const CUSHION = { r: 12, speed: 430, shove: 400, reel: 0.14, wait: 2.1, ride: 330, life: 2 } as const;

/** How well the crew plays when it fills the empty seats. */
export const CREW_LEVELS: readonly { name: string; text: string; skill: number }[] = [
  { name: 'Half asleep', text: 'They mean well', skill: 0.25 },
  { name: 'Awake', text: 'A fair fight', skill: 0.6 },
  { name: 'After coffee', text: 'No mercy, some gloating', skill: 0.95 },
];
