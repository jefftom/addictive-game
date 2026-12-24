import { deepCopy } from '../core/copy';
import type { ControlInput, RunConfig } from './types';
import { applyOffer, generateOffers, jettison, type Offer } from './upgrades';
import { World, type PickRequest, type WorldOptions } from './world';

/**
 * A run as what the players did. The simulation is deterministic, so the same
 * config, the same input on every tick and the same choices between ticks give
 * the same run again, to the last bit.
 */

const DT = 1 / 60;
/** Ticks between two checks that a replay is still the run it was recorded from. */
export const CHECK_EVERY = 600;

/** What reaches the world from outside, apart from the pilots' input. */
export type Act =
  | { t: 'view'; halfW: number; halfH: number }
  /** The next pick is opened and its cards are dealt. */
  | { t: 'open' }
  | { t: 'reroll' }
  | { t: 'toss'; i: number }
  | { t: 'take'; i: number };

/** One pilot's input, stored only where it changes. */
class Track {
  private at: number[] = [];
  private mx: number[] = [];
  private my: number[] = [];
  private bits: number[] = [];

  push(tick: number, c: ControlInput): void {
    const n = this.at.length - 1;
    const bits = (c.dash ? 1 : 0) | (c.ult ? 2 : 0);
    if (n >= 0 && this.mx[n] === c.mx && this.my[n] === c.my && this.bits[n] === bits) return;
    this.at.push(tick);
    this.mx.push(c.mx);
    this.my.push(c.my);
    this.bits.push(bits);
  }

  /** The input on `tick`. `hint` is where the last lookup ended: replays only move forward. */
  read(tick: number, hint: number): { input: ControlInput; hint: number } {
    let i = hint;
    while (i + 1 < this.at.length && this.at[i + 1]! <= tick) i++;
    const bits = this.bits[i] ?? 0;
    return { input: { mx: this.mx[i] ?? 0, my: this.my[i] ?? 0, dash: (bits & 1) > 0, ult: (bits & 2) > 0 }, hint: i };
  }
}

/** A number that differs when two worlds do. Cheap: positions, health, counts and totals, not every field. */
export function fingerprint(w: World): number {
  let h = 0x811c9dc5;
  const mix = (v: number): void => {
    h = Math.imul(h ^ (v | 0), 0x01000193);
    h = Math.imul(h ^ (((v % 1) * 1e9) | 0), 0x01000193);
  };
  mix(w.time);
  mix(w.score);
  mix(w.xp);
  mix(w.level);
  mix(w.combo);
  mix(w.runStats.kills);
  mix(w.enemies.length);
  mix(w.bullets.length);
  mix(w.pickups.length);
  for (const p of w.players) {
    mix(p.x);
    mix(p.y);
    mix(p.hp);
    mix(p.ultCharge);
  }
  return h >>> 0;
}

/** Written during a run: call each method where the app does the same thing to its world. */
export class RunLog {
  ticks = 0;
  readonly acts: { at: number; act: Act }[] = [];
  readonly checks: number[] = [];
  readonly tracks: Track[];
  /** Fingerprint of the world the recording ended with. */
  end: number | null = null;

  constructor(
    readonly cfg: RunConfig,
    readonly opts: WorldOptions = {},
  ) {
    this.tracks = cfg.players.map(() => new Track());
  }

  /** Advances `w` by one tick and remembers with what. */
  tick(w: World, input: ControlInput | ControlInput[]): void {
    if (Array.isArray(input)) for (const [pid, t] of this.tracks.entries()) t.push(this.ticks, input[pid]!);
    else this.tracks[0]!.push(this.ticks, input);
    w.update(DT, input);
    this.ticks++;
    if (this.ticks % CHECK_EVERY === 0) this.checks.push(fingerprint(w));
  }

  act(act: Act): void {
    this.acts.push({ at: this.ticks, act });
  }

  /** The run is over: the last tick is checked too. */
  close(w: World): void {
    this.end = fingerprint(w);
  }
}

export class Replay {
  tick = 0;
  /** False once it has drifted from the recorded run: nothing after that is what happened. */
  ok = true;
  private next = 0;
  private hints: number[];
  private pick: PickRequest | null = null;
  private offers: Offer[] = [];

  constructor(
    readonly log: RunLog,
    readonly world: World = new World(log.cfg, log.opts),
  ) {
    this.hints = log.tracks.map(() => 0);
  }

  get done(): boolean {
    return this.tick >= this.log.ticks;
  }

  /** Plays one tick, with whatever was chosen just before it. */
  step(): void {
    if (this.done) return;
    const { log, world: w } = this;
    for (let e = log.acts[this.next]; e && e.at <= this.tick; e = log.acts[++this.next]) this.act(e.act);
    const inputs = log.tracks.map((t, i) => {
      const r = t.read(this.tick, this.hints[i]!);
      this.hints[i] = r.hint;
      return r.input;
    });
    w.update(DT, w.coop ? inputs : inputs[0]!);
    this.tick++;
    if (this.tick % CHECK_EVERY === 0 && fingerprint(w) !== log.checks[this.tick / CHECK_EVERY - 1]) this.ok = false;
    if (this.done && log.end !== null && fingerprint(w) !== log.end) this.ok = false;
  }

  /** A second replay that carries on from here on its own. */
  fork(): Replay {
    const out = new Replay(this.log, deepCopy(this.world));
    out.tick = this.tick;
    out.ok = this.ok;
    out.next = this.next;
    out.hints = [...this.hints];
    out.pick = this.pick;
    out.offers = this.offers;
    return out;
  }

  private act(a: Act): void {
    const w = this.world;
    if (a.t === 'view') {
      w.viewHalfW = a.halfW;
      w.viewHalfH = a.halfH;
      return;
    }
    if (a.t === 'open') {
      this.pick = w.beginPick();
      this.offers = this.pick ? generateOffers(w, 3, this.pick.cache, this.pick.pid) : [];
      return;
    }
    const r = this.pick;
    if (!r) return;
    if (a.t === 'reroll') {
      w.players[r.pid]!.rerolls--;
      this.offers = generateOffers(w, 3, r.cache, r.pid);
    } else if (a.t === 'toss') {
      this.offers = jettison(w, this.offers, a.i, r.cache, r.pid) ?? this.offers;
    } else {
      const offer = this.offers[a.i];
      if (offer) applyOffer(w, offer, r.pid);
    }
  }
}
