import type { MateId } from '../types';

/** Wingmates: stranded friends found mid-run who fly along ever after. Small help, never a second gun. */

export interface MateDef {
  id: MateId;
  name: string;
  /** Who they are, in half a line. */
  role: string;
  icon: string;
  color: string;
  /** What they do. Every star makes them quicker or better at it. */
  text: string;
}

const list: readonly MateDef[] = [
  {
    id: 'crumb', name: 'Crumb', role: 'Kitten in a fishbowl', icon: '❤', color: '#ffe3b0',
    text: 'Fetches loot you flew past',
  },
  {
    id: 'pip', name: 'Pip', role: 'Cadet gunner', icon: '➹', color: '#7ff9ff',
    text: 'Shoots at whoever is closest',
  },
  {
    id: 'dot', name: 'Dot', role: 'Retired repair drone', icon: '✚', color: '#7dffb2',
    text: 'Patches your hull when it is badly dented',
  },
  {
    id: 'marge', name: 'Big Marge', role: 'Tugboat captain', icon: '⚓', color: '#8fb8ff',
    text: 'Shoves the crowd back when it gets too close',
  },
  {
    id: 'nana', name: 'Nana Purl', role: 'Knits force fields', icon: '❉', color: '#d7b8ff',
    text: 'Catches a shot that is about to hit you',
  },
  {
    id: 'moss', name: 'Old Moss', role: 'Asteroid prospector', icon: '⛏', color: '#ffc93c',
    text: 'Digs up a core now and then',
  },
  {
    id: 'deejay', name: 'DJ Halflight', role: 'Pirate radio, real pirate ship', icon: '♫', color: '#ff8fb8',
    text: 'Keeps the beat: saves a combo that is about to break',
  },
  {
    id: 'kevin', name: 'Kevin', role: 'Swarmling who changed sides', icon: '◬', color: '#b4ff6a',
    text: 'Points out the toughest alien, which then takes more damage',
  },
];

export const MATES = Object.fromEntries(list.map((m) => [m.id, m])) as Record<MateId, MateDef>;
export const MATE_IDS: readonly MateId[] = list.map((m) => m.id);
export const MAX_STARS = 3;

/** Per star, first to third. Times in seconds. */
export const MATE = {
  crumb: { every: [6, 5, 4], reach: 560, scoop: 80, speed: 680 },
  pip: { every: [1, 0.85, 0.7], damage: [16, 20, 25], range: 380 },
  dot: { every: [22, 18, 14], heal: [6, 8, 10], below: 0.65 },
  marge: { every: [9, 7.5, 6], crowd: 5, near: 120, reach: 175, shove: 420 },
  nana: { every: [7, 6, 5], reach: 66 },
  moss: { every: [48, 40, 32], cores: 2 },
  deejay: { every: [75, 60, 45] },
  kevin: { every: [3, 3, 3], bonus: [0.2, 0.28, 0.36], range: 460 },
} as const;

/** The crystal round a stranded pod: how far off it drifts in, and how many dashes it takes (one more per extra pilot). */
export const POD = { from: 105, again: 150, tries: 2, distance: 380, radius: 34, cracks: 3, perCrack: 12 } as const;
