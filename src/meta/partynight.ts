import { Rng } from '../core/rng';
import { MAX_PLAYERS } from '../game/content/coop';
import { CREW_LEVELS } from '../game/content/party';
import { PartyBrain } from '../game/partybot';
import { makePartyConfig } from '../game/runconfig';
import type { ControlInput, PartyId, PlayerConfig } from '../game/types';
import { World } from '../game/world';
import { PARTY_TALK } from '../story/party';
import { PartyMatch, nerveOf, seatCrew, type Seat } from './party';

export interface PartySetup {
  /** The people playing, in pilot order. */
  people: readonly (PlayerConfig & { name?: string })[];
  games: readonly PartyId[];
  /** Captains of the crew take the seats that are left. */
  crew: boolean;
  /** CREW_LEVELS. */
  level: number;
  seed: number;
  /** Nobody is at the controls: the crew flies every ship. */
  autoplay?: boolean;
  /** The two people share a touch screen, face to face. */
  across?: boolean;
}

/** A match and the round on the ring: who sits where, who flies what, and what the captains make of it. */
export class PartyNight {
  readonly match: PartyMatch;
  world!: World;
  /** Rivals sent out so far, by seat. */
  readonly kos: number[];
  private readonly rng: Rng;
  private brains: (PartyBrain | null)[] = [];
  /** What has been said tonight, so nobody repeats themselves before they must. */
  private readonly said = new Set<string>();

  constructor(private readonly setup: PartySetup, seats?: readonly Seat[]) {
    this.rng = new Rng(setup.seed);
    const { people } = setup;
    const guests = people.map((p, i) => ({ ship: p.ship, name: people.length === 1 ? 'You' : p.name ?? `P${i + 1}` }));
    this.match = new PartyMatch(seats ?? seatCrew(guests, setup.crew ? MAX_PLAYERS : people.length, this.rng), setup.games, this.rng);
    this.kos = this.match.seats.map(() => 0);
  }

  /** The same table, from the start. */
  again(): PartyNight {
    return new PartyNight({ ...this.setup, seed: this.seed() }, this.match.seats);
  }

  get people(): number {
    return this.setup.people.length;
  }

  get across(): boolean {
    return !!this.setup.across;
  }

  get names(): string[] {
    return this.match.seats.map((s) => s.name.toUpperCase());
  }

  /** Everybody to the ring for the game that is up. */
  open(): World {
    const { people, level, autoplay } = this.setup;
    const { seats, game } = this.match;
    this.world = new World(makePartyConfig(game, this.seed(), seats.map((s, pid) => people[pid] ?? { ship: s.ship }), this.across));
    this.brains = seats.map((s) => (s.crew || autoplay ? new PartyBrain(new Rng(this.seed()), CREW_LEVELS[level]!.skill, nerveOf(s.crew)) : null));
    return this.world;
  }

  private seed(): number {
    return this.rng.int(0, 0x7fffffff);
  }

  tick(dt: number, read: (pid: number) => ControlInput): void {
    this.world.update(dt, this.brains.map((b, pid) => (b ? b.input(this.world, pid, dt) : read(pid))));
  }

  /** The round is over: stars are handed out. */
  close(): PartyId {
    const played = this.match.game, { crew, winners } = this.world.party!;
    crew.forEach((c, pid) => (this.kos[pid]! += c.kos));
    this.match.award(winners);
    return played;
  }

  /** A captain on the round that was: a winner if one of them won it, or somebody who did not. */
  talk(): { crew: string; text: string } | null {
    const { seats, last, over, champions } = this.match;
    const captains = seats.flatMap((s, pid) => (s.crew ? [{ crew: s.crew, pid }] : []));
    if (captains.length === 0) return null;
    const cup = captains.find((c) => champions.includes(c.pid));
    if (over && cup) return { crew: cup.crew, text: PARTY_TALK[cup.crew]!.cup };
    const winners = captains.filter((c) => last.includes(c.pid));
    const from = winners.length > 0 ? winners : captains;
    const lines = from.flatMap(({ crew }) => PARTY_TALK[crew]![winners.length > 0 ? 'won' : 'lost'].map((text) => ({ crew, text })));
    const fresh = lines.filter((l) => !this.said.has(l.text));
    const line = this.rng.pick(fresh.length > 0 ? fresh : lines);
    this.said.add(line.text);
    return line;
  }
}
