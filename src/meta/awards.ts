import { formatNumber } from '../core/math';
import type { PlayerRunStats } from '../game/types';
import type { World } from '../game/world';

/** Being this far from the nearest squadmate is off exploring, and this close is flying together. */
const AWAY = 620;
const TOGETHER = 240;

/** What a pilot got up to that the simulation does not count. Shares are of the time a squadmate was up too. */
export interface SquadFacts {
  caches: number;
  away: number;
  together: number;
}

export type PilotFacts = Pick<PlayerRunStats, 'kills' | 'damage' | 'dashKills' | 'perfects' | 'gems' | 'shaves' | 'cometKills' | 'weatherKills' | 'ults' | 'tags' | 'evolutions' | 'downs' | 'revivesGiven' | 'hitsTaken' | 'damageTaken'> & SquadFacts;

/** Watches a squad from outside the simulation. */
export class SquadTape {
  private caches: number[] = [];
  private away: number[] = [];
  private together: number[] = [];
  private paired: number[] = [];

  frame(w: World, dt: number): void {
    for (const ev of w.events) if (ev.t === 'pickup' && ev.kind === 'cache') this.caches[ev.pid] = (this.caches[ev.pid] ?? 0) + 1;
    for (const p of w.players) {
      if (!p.alive || p.downed) continue;
      let near = Infinity;
      for (const o of w.players) if (o !== p && o.alive && !o.downed) near = Math.min(near, Math.hypot(o.x - p.x, o.y - p.y));
      if (near === Infinity) continue;
      this.paired[p.pid] = (this.paired[p.pid] ?? 0) + dt;
      if (near > AWAY) this.away[p.pid] = (this.away[p.pid] ?? 0) + dt;
      if (near < TOGETHER) this.together[p.pid] = (this.together[p.pid] ?? 0) + dt;
    }
  }

  facts(pid: number): SquadFacts {
    const t = this.paired[pid] ?? 0;
    const share = (v: number | undefined): number => (t > 0 ? (v ?? 0) / t : 0);
    return { caches: this.caches[pid] ?? 0, away: share(this.away[pid]), together: share(this.together[pid]) };
  }
}

export interface Award {
  name: string;
  /** The number behind it. True on its own, whoever else did well. */
  why: string;
  speaker: string;
  quip: string;
}

interface AwardDef extends Pick<Award, 'name' | 'speaker' | 'quip'> {
  value(p: PilotFacts): number;
  /** Least that counts, and how much of a difference is just noise. */
  min: number;
  noise: number;
  why(p: PilotFacts): string;
  /** Only for whoever has the most of anybody. */
  best?: boolean;
  /** Fewer is better. */
  low?: boolean;
}

const times = (n: number, one: string, many: string): string => `${formatNumber(n)} ${n === 1 ? one : many}`;
const percent = (share: number): string => `${Math.round(share * 100)}%`;

export const AWARDS: readonly AwardDef[] = [
  { name: 'Top Gun', speaker: 'gasket', quip: 'Leave some for Mabel next time!', value: (p) => p.kills, min: 20, noise: 60, best: true, why: (p) => `${formatNumber(p.kills)} destroyed, more than anyone` },
  { name: 'Heavy Hitter', speaker: 'gauge', quip: 'The sensors have asked for a day off.', value: (p) => p.damage, min: 2000, noise: 6000, best: true, why: (p) => `${formatNumber(p.damage)} damage, more than anyone` },
  { name: 'Guardian Angel', speaker: 'static', quip: 'Nobody gets left behind! NOBODY!', value: (p) => p.revivesGiven, min: 1, noise: 1.2, why: (p) => `${times(p.revivesGiven, 'squadmate', 'squadmates')} brought back` },
  { name: 'Daredevil', speaker: 'wink', quip: 'So close I could count the facets. 9/10.', value: (p) => p.perfects, min: 3, noise: 4, why: (p) => `${formatNumber(p.perfects)} perfect dashes` },
  { name: 'Ten-Pin Captain', speaker: 'gasket', quip: 'Bowling! Out here! Why is this not every day?!', value: (p) => p.cometKills, min: 12, noise: 14, why: (p) => `${formatNumber(p.cometKills)} bowled over with comets` },
  { name: 'Weather Captain', speaker: 'static', quip: 'And now over to our captain, who IS the weather!', value: (p) => p.weatherKills, min: 25, noise: 25, why: (p) => `${formatNumber(p.weatherKills)} lost to gas, holes and lightning` },
  { name: 'By a Whisker', speaker: 'biscuit', quip: 'Mrrp. (That is what whiskers are for.)', value: (p) => p.shaves, min: 5, noise: 8, why: (p) => `${formatNumber(p.shaves)} shots missed by next to nothing` },
  { name: 'Battering Ram', speaker: 'gasket', quip: "That's what the front's FOR!", value: (p) => p.dashKills, min: 10, noise: 15, why: (p) => `${formatNumber(p.dashKills)} rammed to pieces` },
  { name: 'Crate Expectations', speaker: 'magpie', quip: 'A rival bidder! I respect it! I hate it!', value: (p) => p.caches, min: 2, noise: 2, why: (p) => `${formatNumber(p.caches)} gold crates grabbed` },
  { name: 'Shard Vacuum', speaker: 'wink', quip: 'Nature abhors a vacuum. I adore this one. 8/10.', value: (p) => p.gems, min: 60, noise: 120, why: (p) => `${formatNumber(p.gems)} shards swept up` },
  { name: 'Big Red Button', speaker: 'gauge', quip: 'It was not designed to be pressed that often.', value: (p) => p.ults, min: 2, noise: 2.5, why: (p) => `${formatNumber(p.ults)} ultimates fired` },
  { name: 'Rope Artist', speaker: 'static', quip: 'Same time! SAME TIME! You two PRACTISED!', value: (p) => p.tags, min: 2, noise: 1, why: (p) => `Part of ${times(p.tags, 'tag team', 'tag teams')}` },
  { name: 'Mad Scientist', speaker: 'gasket', quip: 'What did you DO to it? Do it AGAIN!', value: (p) => p.evolutions, min: 1, noise: 1.5, why: (p) => times(p.evolutions, 'weapon evolved', 'weapons evolved') },
  { name: 'Comeback Captain', speaker: 'gasket', quip: 'Good as new! There may be a few bolts left over!', value: (p) => p.downs, min: 2, noise: 2, why: (p) => `Went down ${formatNumber(p.downs)} times and kept coming back` },
  { name: 'Human Shield', speaker: 'static', quip: 'Took that one for the TEAM! And that one! And that one!', value: (p) => p.damageTaken, min: 80, noise: 90, why: (p) => `Soaked up ${formatNumber(p.damageTaken)} damage` },
  { name: 'Hard to Hit', speaker: 'nocturne', quip: 'they never saw you. nobody ever sees us.', value: (p) => p.hitsTaken, min: 0, noise: 4, low: true, why: (p) => (p.hitsTaken === 0 ? 'Never hit at all' : p.hitsTaken === 1 ? 'Only hit once' : `Only hit ${formatNumber(p.hitsTaken)} times`) },
  { name: 'Scenic Route', speaker: 'gauge', quip: 'I had to fetch the second map.', value: (p) => p.away, min: 0.12, noise: 0.12, why: (p) => `Off on their own for ${percent(p.away)} of the run` },
  { name: 'Squad Glue', speaker: 'rampart', quip: 'THAT is how you fly, my lambs! In a HUDDLE!', value: (p) => p.together, min: 0.3, noise: 0.25, why: (p) => `Beside a squadmate for ${percent(p.together)} of the run` },
];

/** For a pilot the numbers have nothing to say about. */
export const CONSOLATIONS: readonly Award[] = [
  { name: 'Good Sport', why: 'First in the queue for the next run', speaker: 'static', quip: "That's the SPIRIT, Captain!" },
  { name: 'Best Dressed', why: 'Not a paint chip out of place', speaker: 'loom', quip: 'Somebody had to look the part, darling.' },
  { name: 'Admiral\'s Favourite', why: 'As chosen by the Admiral', speaker: 'biscuit', quip: 'Mrrp. (Do not tell the others.)' },
  { name: 'Moral Support', why: 'It would not have been the same', speaker: 'gauge', quip: 'Morale was at 20%. It is now at 21%.' },
];

/**
 * One award per pilot, in pilot order. Each goes to the pilot it says the most about, compared with the
 * rest of the squad, so nobody sweeps the board and nobody leaves with nothing.
 */
export function squadAwards(team: readonly PilotFacts[]): Award[] {
  const out: (Award | null)[] = team.map(() => null);
  const mean = (def: AwardDef, but: number): number => team.reduce((a, p, i) => a + (i === but ? 0 : def.value(p)), 0) / Math.max(1, team.length - 1);
  const claims: { pid: number; def: AwardDef; lead: number }[] = [];
  team.forEach((p, pid) => {
    for (const def of AWARDS) {
      const v = def.value(p);
      const rest = mean(def, pid);
      if (v < def.min || (def.best && team.some((o, i) => i !== pid && def.value(o) >= v))) continue;
      const lead = def.low ? (rest + def.noise) / (v + def.noise) : (v + def.noise) / (rest + def.noise);
      if (lead > 1) claims.push({ pid, def, lead });
    }
  });
  claims.sort((a, b) => b.lead - a.lead);
  const given = new Set<AwardDef>();
  for (const { pid, def } of claims) {
    if (out[pid] || given.has(def)) continue;
    given.add(def);
    out[pid] = { name: def.name, why: def.why(team[pid]!), speaker: def.speaker, quip: def.quip };
  }
  let spare = 0;
  return out.map((a) => a ?? CONSOLATIONS[spare++ % CONSOLATIONS.length]!);
}
