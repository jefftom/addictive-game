import type { LunchId, Stats } from '../types';
import type { RouteMods } from './routes';

export interface LunchDef {
  id: LunchId;
  name: string;
  /** Who packed it: a character id (src/story/script.ts). */
  from: string;
  icon: string;
  color: string;
  /** Both short enough for a line under the box. */
  pay: string;
  price?: string;
  /** For whoever eats it, for the whole run. */
  tune?: (s: Stats) => void;
  /** For everybody in the run. */
  mods?: Partial<RouteMods>;
  /** Levels for the weapon the ship came with. */
  levels?: number;
  rerolls?: number;
  jettisons?: number;
  caches?: number;
  /** A relic comes out of it. */
  relic?: boolean;
  /** Share of an ultimate that is charged at once. */
  ult?: number;
}

const lunch = (id: LunchId, name: string, from: string, icon: string, color: string, pay: string, does: Omit<LunchDef, 'id' | 'name' | 'from' | 'icon' | 'color' | 'pay'>): LunchDef => ({ id, name, from, icon, color, pay, ...does });

export const LUNCHES: Record<LunchId, LunchDef> = {
  stew: lunch('stew', "Gasket's Stew", 'gasket', '≋', '#ffb454', 'Your weapon starts on level 3', { levels: 2 }),
  sandwich: lunch('sandwich', 'Regulation Sandwich', 'gauge', '▤', '#9fd0ff', '3 more rerolls, 2 jettisons', { rerolls: 3, jettisons: 2 }),
  tin: lunch('tin', 'Mystery Tin', 'wink', '?', '#5cffd6', 'There is a relic in it', { relic: true }),
  cake: lunch('cake', 'Fan Mail Cake', 'static', '✿', '#ff9fd6', 'A cache, right now', { caches: 1 }),
  fish: lunch('fish', 'Half a Fish', 'biscuit', '⋉', '#ffe9c4', 'Shards come from twice as far', { tune: (s) => (s.magnet *= 2) }),
  peppers: lunch('peppers', 'Dramatic Peppers', 'starling', '♦', '#ff7a5c', '25% more damage', { price: 'A fifth less hull', tune: (s) => ((s.damage *= 1.25), (s.maxHp *= 0.8)) }),
  cocoa: lunch('cocoa', 'Cocoa for Later', 'rampart', '♥', '#7dffb2', '30 more hull, and it mends', { tune: (s) => ((s.maxHp += 30), (s.regen += 0.5)) }),
  battery: lunch('battery', "Mabel's Old Battery", 'gasket', 'ϟ', '#6ff7ff', 'Ultimates charge 40% faster', { ult: 0.5, tune: (s) => (s.ultGain *= 1.4) }),
  espresso: lunch('espresso', 'Cold Espresso', 'hotwire', '➢', '#c9b8ff', 'Dashes recharge 30% faster', { tune: (s) => (s.dashCooldown *= 0.7) }),
  basket: lunch('basket', 'Fruit Basket', 'facetius', '◈', '#ff2bd6', 'Shards worth 15% more', { price: '25% more aliens. Love, F.', mods: { rate: 1.25, xp: 1.15 } }),
};

export const LUNCH_IDS = Object.keys(LUNCHES) as LunchId[];

/** What it does, in a sentence or two. */
export const lunchText = (id: LunchId): string => `${LUNCHES[id].pay}.${LUNCHES[id].price ? ` ${LUNCHES[id].price}.` : ''}`;

/**
 * The boxes float `far` from the ships (never beyond `side` of the view), open for whoever flies within `radius` once
 * they have been up for `ready` seconds, and drift off after `stay`. There are `spare` more of them than pilots, and
 * the ring is `squad` wider for each further ship.
 */
export const LUNCH = { far: 190, side: 0.62, ready: 1.6, stay: 30, radius: 34, spare: 2, squad: 30 } as const;
