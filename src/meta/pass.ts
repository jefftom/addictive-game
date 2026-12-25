import type { Rng } from '../core/rng';
import { PLAYER_COLORS, PLAYER_MARKS } from '../game/content/coop';
import { TRIALS } from '../game/content/trials';
import { makeTurnConfig } from '../game/runconfig';
import type { RunConfig, TrialId } from '../game/types';
import type { World } from '../game/world';
import { CALL_SIGNS, cleanName } from './captains';
import { Ghost } from './ghosts';

/** Two to eight people and one device. Everybody flies the same 45 seconds, one after the other. */
export const PASS = { min: 2, max: 8, seconds: 45, choice: 3, rounds: [1, 3, 5] } as const;

/** One colour and mark for each seat; the first four are the pilots' own. */
export const PASS_COLORS = [...PLAYER_COLORS, '#ff9f6b', '#c79bff', '#ffd86b', '#ff8fb8'] as const;
export const PASS_MARKS = [...PLAYER_MARKS, '★', '♥', '✚', '♣'] as const;

/** What can come up. Not the duel, which a first-timer spends on losing to a captain, nor the cease-fire, which two good pilots both survive. */
export const PASS_GAMES: readonly TrialId[] = ['contact', 'derby', 'rocks', 'bowl', 'chain', 'repo', 'glass', 'rings'];

/** How one person's 45 seconds went. */
export interface Turn {
  who: number;
  /** What they counted, or how long it took or lasted. */
  value: number;
  /** Went all the way round, where that is the point. */
  done: boolean;
  /** Where they flew, for whoever comes after them. */
  path: string;
}

/** Higher is better, whatever is being counted: a finished course beats any that is not, and then the faster one. */
export const worth = (t: Pick<Turn, 'value' | 'done'>): number => (t.done ? 1e6 - t.value : t.value);

export class PassGame {
  /** Points so far, by person. */
  readonly totals: number[];
  round = 1;
  /** What is flown this round, and in which order. */
  game: TrialId;
  order: number[];
  /** Turns flown this round. */
  turns: Turn[] = [];
  /** Between two rounds: what whoever is last can pick from. */
  offers: TrialId[] = [];
  private seed: number;
  private played: TrialId[] = [];

  constructor(readonly names: readonly string[], readonly rounds: number, private readonly rng: Rng) {
    this.totals = names.map(() => 0);
    this.order = rng.shuffle(names.map((_, i) => i));
    this.game = rng.pick(PASS_GAMES);
    this.seed = rng.int(1, 0x7fffffff);
  }

  /** The same people, from the start. */
  again(): PassGame {
    return new PassGame(this.names, this.rounds, this.rng);
  }

  /** Whose turn it is; null once everybody has flown. */
  get up(): number | null {
    return this.order[this.turns.length] ?? null;
  }

  /** The turn to beat. Whoever got there first keeps the lead in a tie. */
  get lead(): Turn | null {
    return this.turns.reduce<Turn | null>((best, t) => (!best || worth(t) > worth(best) ? t : best), null);
  }

  /** The last of several rounds counts twice, so that nobody is out of it before it. */
  get double(): boolean {
    return this.rounds > 1 && this.round === this.rounds;
  }

  config(): RunConfig {
    return makeTurnConfig(this.game, this.seed, PASS.seconds);
  }

  /** The leader's flight, to fly against. */
  ghost(): Ghost | null {
    const { lead } = this;
    return lead && new Ghost(TRIALS[this.game].ship, lead.path, lead.done ? lead.value : null);
  }

  book(world: World, path: string): Turn {
    const { value, done, passed } = world.trial!, course = TRIALS[this.game].goal === 'fastest';
    const turn: Turn = { who: this.up!, value: course && !done ? passed : value, done, path };
    this.turns.push(turn);
    if (this.up === null) this.score();
    return turn;
  }

  /** A point for everybody who was beaten. */
  get points(): number[] {
    const by = this.names.map(() => 0);
    for (const t of this.turns) by[t.who] = this.turns.filter((o) => worth(o) < worth(t)).length * (this.double ? 2 : 1);
    return by;
  }

  private score(): void {
    this.points.forEach((n, i) => (this.totals[i]! += n));
    this.played.push(this.game);
    if (this.over) return;
    // No game comes back while there are others left to choose from.
    if (PASS_GAMES.length - this.played.length < PASS.choice) this.played = [this.game];
    this.offers = this.rng.shuffle(PASS_GAMES.filter((g) => !this.played.includes(g))).slice(0, PASS.choice);
  }

  get over(): boolean {
    return this.up === null && this.round >= this.rounds;
  }

  /** Everybody by points, the best first; who flew earlier this round breaks a tie. */
  get table(): number[] {
    return [...this.order].sort((a, b) => this.totals[b]! - this.totals[a]!);
  }

  /** Whoever is last picks what comes next. */
  get picker(): number {
    return this.table.at(-1)!;
  }

  get champions(): number[] {
    const top = Math.max(...this.totals);
    return this.over ? this.table.filter((i) => this.totals[i] === top) : [];
  }

  /** On to the next round. The leader goes first and whoever is last goes last, knowing what there is to beat. */
  pick(game: TrialId): void {
    if (this.up !== null || this.over || !this.offers.includes(game)) return;
    this.order = this.table;
    this.game = game;
    this.seed = this.rng.int(1, 0x7fffffff);
    this.round++;
    this.turns = [];
    this.offers = [];
  }
}

/** Names for the table: as they are, and somebody's call-sign where one is missing. Nobody is called the same as anybody else. */
export function seatNames(raw: readonly string[]): string[] {
  const out: string[] = [];
  for (const name of raw.slice(0, PASS.max)) {
    const wanted = cleanName(name);
    const taken = (n: string): boolean => out.some((o) => o.toLowerCase() === n.toLowerCase());
    const free = CALL_SIGNS.find((n) => !taken(n) && !raw.some((r) => cleanName(r).toLowerCase() === n.toLowerCase()))!;
    out.push(wanted && !taken(wanted) ? wanted : wanted ? again(wanted, taken) : free);
  }
  return out;
}

/** The second Sam is "Sam 2". */
function again(name: string, taken: (n: string) => boolean): string {
  for (let i = 2; ; i++) {
    const n = `${name.slice(0, 10).trim()} ${i}`;
    if (!taken(n)) return n;
  }
}
