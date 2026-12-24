/** Storm Levels: a ladder of extra rules. Each level keeps every rule below it. */
export interface StormRule {
  name: string;
  text: string;
}

export const STORM_RULES: readonly StormRule[] = [
  { name: 'Fair Weather', text: 'The storm as you know it' },
  { name: 'Stiff Breeze', text: 'Enemies fly 10% faster' },
  { name: 'Full House', text: '25% more enemies' },
  { name: 'Promotions', text: 'Elites arrive half again as often' },
  { name: 'Bodyguards', text: 'Capital ships bring two elites along' },
  { name: 'Short Rations', text: 'Hearts repair half as much' },
  { name: 'Nightmare', text: 'Everything is tougher, faster and angrier' },
  { name: 'Overqualified', text: 'Every elite has one more twist' },
  { name: 'Rude Interruptions', text: 'Surges close in every 30 s' },
  { name: 'Early Arrival', text: 'The storm works its way a minute ahead of you' },
  { name: 'Double Billing', text: 'Two captains hold the last gate together' },
];

export const MAX_STORM = STORM_RULES.length - 1;

/** The level each rule starts at, and how far it goes. */
export const STORM = {
  breeze: 1, speed: 1.1,
  crowd: 2, rate: 1.25,
  promotions: 3, eliteEvery: 0.67,
  guards: 4, escort: 2,
  rations: 5, hearts: 0.5,
  nightmare: 6,
  twists: 7,
  surges: 8, surgeEvery: 30,
  early: 9, headStart: 60, headBy: 300,
  double: 10,
} as const;

/** On top of its rule, every level toughens enemies (hull and damage) by this share. */
export const STORM_STEP = 0.065;
export const stormToughness = (level: number): number => 1 + STORM_STEP * level;

/** Score multiplier of a storm level. */
export const stormScore = (level: number): number => 1 + 0.15 * level;

/** Extra cores of a storm level, as a share of what the run earned. */
export const stormCores = (level: number): number => 0.08 * level;

/** One-time cores for the first win on a storm level. */
export const stormPrize = (level: number): number => 50 + 50 * level;
