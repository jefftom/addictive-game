import type { RuleId, RunConfig } from '../types';

export interface RuleDef {
  id: RuleId;
  name: string;
  icon: string;
  color: string;
  text: string;
}

const rule = (id: RuleId, name: string, icon: string, color: string, text: string): RuleDef => ({ id, name, icon, color, text });

/** One a day on the Daily Run; any mix of them as house rules. */
export const RULES: Record<RuleId, RuleDef> = {
  swarm: rule('swarm', 'Swarm Day', '⁂', '#ff8fb8', '+60% enemies, +30% XP'),
  glass: rule('glass', 'Glass World', '◇', '#bfe9ff', 'You and every enemy have half HP'),
  hyper: rule('hyper', 'Hyperdrive', '»', '#7dffb2', 'Everything moves 20% faster'),
  bounty: rule('bounty', 'Bounty Hunt', '★', '#ffd23f', 'Elites every 25 s'),
  rich: rule('rich', 'Gold Rush', '◈', '#ffcf5a', 'Shards worth double, enemies +30% HP'),
  blitz: rule('blitz', 'Blitz', '➤', '#7ff9ff', 'Dash recharges 60% faster'),
  giants: rule('giants', 'Land of Giants', '⬢', '#ffb27a', 'Half as many enemies, but bigger and tougher'),
  popcorn: rule('popcorn', 'Popcorn', '✺', '#ffe08a', 'Destroyed aliens burst and set each other off. There are more of them, too'),
  comets: rule('comets', 'Comet Season', '❄', '#cfeaff', 'Stray comets all the time. Dash into them'),
  front: rule('front', 'Storm Front', '☁', '#b9a8ff', 'Gas, sinkholes and lightning, everywhere at once'),
  ice: rule('ice', 'Black Ice', '∿', '#9fdcff', 'No brakes: every ship keeps sliding. A few aliens stayed home out of pity'),
  headline: rule('headline', 'Main Event', '✦', '#ffd86b', 'Ultimates charge three times as fast'),
  tidy: rule('tidy', 'Tidy Fleet', '∪', '#b4ff6a', 'Everything worth having flies to you by itself'),
  arsenal: rule('arsenal', 'Full Arsenal', '⚔', '#ff9f8a', 'Start with four weapons. The aliens have heard, and brought friends'),
  dark: rule('dark', 'Lights Out', '◐', '#8f8bff', 'Headlights only. The aliens\' eyes glow in the dark, which helps a little'),
  double: rule('double', 'Double Booking', '⚭', '#ff6fd8', 'Captains come in pairs, with half a hull each'),
  coffee: rule('coffee', 'Coffee Break', '☕\uFE0E', '#e8b98a', 'The whole storm in four minutes. Every upgrade counts twice'),
  row: rule('row', "Captains' Row", '♛', '#ffb0a0', 'All seven captains, back to back, against the clock'),
};

export const RULE_IDS = Object.keys(RULES) as RuleId[];
/** Rules that decide what kind of run it is. Only one of them can be on. */
export const SHAPES: readonly RuleId[] = ['coffee', 'row'];
/** The Daily Run is a whole run, so it never draws a short one. */
export const DAILY_RULES: readonly RuleId[] = RULE_IDS.filter((id) => !SHAPES.includes(id));

/** Captains' Row. Seconds, on the run's clock, except `ages`: how old the storm is at each captain. */
export const ROW = {
  ages: [170, 230, 320, 390, 480, 545, 600],
  /** The first two would drag on with a build this young. */
  hull: [0.6, 0.85, 1, 1, 1, 1, 1],
  first: 5,
  /** From one captain's fall to the next one's arrival, and from the last one's to the results. */
  gap: 6,
  bow: 3.2,
  /** Then whoever is left goes too, from the middle out (px/s). */
  sweep: 520,
  /** Cards before the first captain and after each one. Every card counts twice. */
  cards: 5,
  spoils: 2,
  /** How many of the usual aliens come along. */
  crowd: 0.8,
} as const;

/** What the numbers behind the newer ones are. */
export const RULE = {
  popcorn: { rate: 1.35, delay: 0.1, radius: 62, damage: 0.4, most: 48, color: '#ffe08a' },
  comets: { from: 4, gap: 0.2, most: 5 },
  front: { gap: 0.55 },
  /** How hard a ship grips (16 = as usual), and the speed a dash leaves it with (0.25 = as usual). */
  ice: { grip: 4, glide: 0.7, rate: 0.85 },
  headline: { charge: 3 },
  tidy: { reach: 7 },
  arsenal: { guns: 4, rate: 1.3 },
  double: { hull: 0.5 },
  /** The storm's clock against the pilot's (`pace`), how much faster surges and elites come, and what makes up for it: cards that count `step` times, and captains with less hull.
   *  A squad stops for a pick per captain, so its levels take `xp` times as much and its cards count for more. */
  coffee: { pace: 2.5, events: 1.6, step: 2, captain: 0.6, squad: { step: 3, xp: 2.5 } },
} as const;

/** What one upgrade card is worth. */
export const cardStepOf = (cfg: Pick<RunConfig, 'rules' | 'players'>): number =>
  cfg.rules.includes('row') ? 2 : !cfg.rules.includes('coffee') ? 1 : cfg.players.length > 1 ? RULE.coffee.squad.step : RULE.coffee.step;

/** How many seconds of storm go by in one second of flying. */
export const paceOf = (cfg: Pick<RunConfig, 'rules'>): number => (cfg.rules.includes('coffee') ? RULE.coffee.pace : 1);
