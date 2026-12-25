import type { RouteId } from '../types';

/** What a route changes. Everything is a multiplier, except `rocks`. */
export interface RouteMods {
  /** Alien numbers, hulls, speed, and the speed of their shots. */
  rate: number;
  hull: number;
  pace: number;
  shots: number;
  /** How often elites come. */
  elites: number;
  /** Damage pilots take and their weapons deal, and how fast they fly. */
  taken: number;
  dealt: number;
  fly: number;
  /** What shards, kills and cores are worth, and how fast ultimates charge. */
  xp: number;
  score: number;
  cores: number;
  ult: number;
  /** Seconds between falling rocks; 0 = none. */
  rocks: number;
}

/** No route: every rule as it always was. */
export const OPEN_SPACE: Readonly<RouteMods> = {
  rate: 1, hull: 1, pace: 1, shots: 1, elites: 1, taken: 1, dealt: 1, fly: 1, xp: 1, score: 1, cores: 1, ult: 1, rocks: 0,
};

export interface RouteDef {
  id: RouteId;
  name: string;
  icon: string;
  color: string;
  /** Both short enough for a line under the gate. */
  pay: string;
  price: string;
  mods: Readonly<RouteMods>;
}

const route = (id: RouteId, name: string, icon: string, color: string, pay: string, price: string, mods: Partial<RouteMods>): RouteDef => ({
  id, name, icon, color, pay, price, mods: { ...OPEN_SPACE, ...mods },
});

export const ROUTES: Record<RouteId, RouteDef> = {
  rubble: route('rubble', 'Rubble Belt', '⬣', '#d9b28c', 'Shards worth 40% more', 'Rocks fall, on everyone', { rocks: 1.4, xp: 1.4 }),
  rush: route('rush', 'Rush Hour', '⇶', '#ff8fb8', '60% more score', '30% more aliens', { rate: 1.3, score: 1.6 }),
  thinice: route('thinice', 'Thin Ice', '❄', '#bfe9ff', 'You deal 40% more damage', 'You take 40% more', { dealt: 1.4, taken: 1.4 }),
  tailwind: route('tailwind', 'Tailwind', '➢', '#7dffb2', 'You fly 25% faster', 'Aliens fly 15% faster', { fly: 1.25, pace: 1.15 }),
  mess: route('mess', "Officers' Mess", '★', '#ffd23f', 'Twice the gold crates', 'Twice the elites', { elites: 2 }),
  yard: route('yard', 'Scrap Yard', '⚙', '#8fb4ff', 'Cores count three times', 'Alien hulls 25% tougher', { hull: 1.25, cores: 3 }),
  quiet: route('quiet', 'Quiet Lane', '☾', '#c9b8ff', '30% fewer aliens', '40% less score', { rate: 0.7, score: 0.6 }),
  livewire: route('livewire', 'Live Wire', '⚡', '#6ff7ff', 'Ultimates charge 60% faster', 'Alien shots 40% faster', { ult: 1.6, shots: 1.4 }),
};

export const ROUTE_IDS = Object.keys(ROUTES) as RouteId[];

/**
 * Gates open `delay` seconds after a captain falls, let pilots through once they have been up for `ready`,
 * and close after `stay`. `side`: how far out they stand, as a share of the view (never beyond `far`).
 */
export const GATEWAY = { delay: 4, ready: 0.8, stay: 18, radius: 58, side: 0.52, far: 340, boost: 1.4 } as const;
