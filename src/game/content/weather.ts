import type { WeatherId } from '../types';

export interface WeatherDef {
  name: string;
  icon: string;
  color: string;
  text: string;
  hint: string;
}

/** Local weather: past the first gate every sector has something of its own in the sky, for a pilot who puts it to use. */
export const WEATHER: Record<WeatherId, WeatherDef> = {
  gas: {
    name: 'Garnet Gas', icon: '☁', color: '#ff7a8f',
    text: 'Dash through a cloud to light it. It sucks in every alien around, then it all goes up',
    hint: 'Hangs about in the Garnet Nebula',
  },
  sinkhole: {
    name: 'Sinkhole', icon: '◉', color: '#b59bff',
    text: 'Swallows aliens until it closes. Skim past the edge for a burst of speed; the middle bites',
    hint: 'Opens in the Amethyst Abyss',
  },
  thunder: {
    name: 'Golden Lightning', icon: 'ϟ', color: '#ffe9a3',
    text: 'Be in the ring when it strikes and your ship carries the charge: sparks leap at anything close',
    hint: 'Strikes around the Gilded Throne',
  },
};

/** What each sector's sky brings. The first is clear: new captains have enough to look at. */
export const SKY: readonly (WeatherId | null)[] = [null, 'gas', 'sinkhole', 'thunder'];

/** After a captain falls, and after the gates close, before the sky does anything. */
export const LULL = { captain: 7, gates: 3 } as const;

export const GAS = {
  gap: [13, 18], most: 2, radius: 170, drift: 20, life: 30, in: 1.2,
  /** Lit, it draws breath: this long, from this far, at this speed. Then all of it goes up. */
  breath: 0.6, draw: 420, pull: 450, blast: 260, damage: 150, captain: 0.04, knock: 260,
} as const;

export const HOLE = {
  gap: [25, 32], life: 9, in: 1.1,
  /** Reach of the pull on aliens, its strength at the middle, and how much of it goes sideways. */
  reach: 290, pull: 190, swirl: 0.7,
  /** Pilots feel less of it, and a dash none. */
  tug: 95,
  /** The part that swallows: damage every `every` seconds, and what it does to a pilot. */
  core: 40, every: 0.25, damage: 60, bite: 12,
  /** Inside `near` and out past `far` again without a bite: a slingshot. */
  near: 150, far: 215, slingTime: 1.7, slingWait: 2.5,
  /** Closing, it throws back whatever is still around. */
  burst: 170, burstDamage: 60,
} as const;

export const THUNDER = {
  gap: [6, 8.5], fuse: 2.3, radius: 82,
  /** Where the next one lands, seen from a pilot. */
  near: 90, far: 220,
  damage: 120, blast: 1.5, chain: 8, chainReach: 300,
  /** Seconds a ship holds the charge, and what leaps off it. */
  charge: 6, every: 0.3, spark: 34, sparks: 4, sparkReach: 290,
} as const;

/** Destroyed by one flash of gas: worth a call-out. */
export const FLASHOVER = 12;
