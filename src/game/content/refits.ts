import type { RefitId, WeaponId } from '../types';

export interface RefitDef {
  id: RefitId;
  weapon: WeaponId;
  name: string;
  text: string;
}

const r = (weapon: WeaponId, id: RefitId, name: string, text: string): RefitDef => ({ id, weapon, name, text });

/**
 * Two per weapon, on offer once it is at its top level (evolved or not). Each one changes what the weapon
 * does and not only how hard it hits, so the second half of a run still has decisions in it.
 */
export const REFITS: Record<RefitId, RefitDef> = {
  rearguard: r('pulse', 'rearguard', 'Tail Gunner', 'Every volley is fired backwards too'),
  bankshot: r('pulse', 'bankshot', 'Bank Shot', 'A spent bolt bounces to one more enemy'),
  outerring: r('orbit', 'outerring', 'Outer Ring', 'Half as many blades again, on a wider ring that turns the other way'),
  swatter: r('orbit', 'swatter', 'Fly Swatter', 'Blades swat enemy shots out of the sky, two a second'),
  undertow: r('nova', 'undertow', 'Undertow', 'The wave brings back every shard it washes over'),
  coldfront: r('nova', 'coldfront', 'Cold Front', 'Enemies caught in the wave fly 40% slower for 3 s'),
  bigfinish: r('arc', 'bigfinish', 'Big Finish', 'The last enemy in every chain explodes'),
  crescendo: r('arc', 'crescendo', 'Crescendo', 'Each jump hits 15% harder than the one before'),
  roundtrip: r('disc', 'roundtrip', 'Round Trip', 'A disc you catch goes straight back out, once'),
  turningpoint: r('disc', 'turningpoint', 'Turning Point', 'Discs go off with a bang where they turn round'),
  partypopper: r('seeker', 'partypopper', 'Party Popper', 'Every missile bursts into three sparks'),
  biggame: r('seeker', 'biggame', 'Big Game', 'Missiles hit elites three times as hard, and captains twice'),
  crawlers: r('mines', 'crawlers', 'Mines With Legs', 'Mines crawl after whoever is nearest'),
  scorched: r('mines', 'scorched', 'Scorched Space', 'Blasts leave burning ground for 3 s'),
  secondtake: r('lance', 'secondtake', 'Second Take', 'The beam fires again from the same spot'),
  wiper: r('lance', 'wiper', 'Windscreen Wiper', 'The beam lasts longer and sweeps as it burns'),
  repairdock: r('buoys', 'repairdock', 'Repair Dock', 'A buoy repairs ships close to it by 1.5 HP a second'),
  deadman: r('buoys', 'deadman', "Dead Man's Switch", 'Buoys blow up when their time is out'),
  afterburner: r('wake', 'afterburner', 'Afterburner', 'Dashes leave a wide strip of fire, twice as hot'),
  stickyfloor: r('wake', 'stickyfloor', 'Sticky Floor', 'Burning enemies fly 40% slower'),
  bigone: r('starfall', 'bigone', 'The Big One', 'Every fourth volley brings down a giant star as well'),
  twinkle: r('starfall', 'twinkle', 'Twinkle, Twinkle', 'A star that destroys something has a 50% chance to call the next one'),
};

export const MAX_REFITS = 2;
export const REFIT_IDS = Object.keys(REFITS) as RefitId[];

/** What the refits do, in numbers the text above has to match. */
export const REFIT = {
  bankReach: 260,
  outer: { share: 0.5, radius: 1.55 },
  swatEvery: 0.5,
  chill: 0.6,
  coldFor: 3,
  finish: { r: 72, damage: 1.2 },
  crescendo: 0.15,
  turning: { r: 78, damage: 1.1 },
  sparks: { count: 3, damage: 0.55, life: 0.4, speed: 520 },
  bigGame: { elite: 3, boss: 2 },
  crawl: { speed: 78, reach: 340 },
  scorch: { r: 0.6, damage: 0.14, life: 3, every: 0.35 },
  take: 0.35,
  wiper: { turn: 1.5, evolved: 1.5, longer: 1.35 },
  dock: { reach: 105, heal: 1.5 },
  deadman: { r: 105, damage: 3 },
  burner: { r: 1.6, damage: 2 },
  bigone: { every: 4, r: 2.3, damage: 3, fall: 1.5 },
  twinkle: { chance: 0.5, reach: 260, fall: 0.22 },
} as const;
