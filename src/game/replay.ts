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

/** Steps of a stick from the middle to the rim. Finer than any thumb, and one of them fits in a byte. */
const STEPS = 127;
const fine = (v: number): number => Math.round(Math.max(-1, Math.min(1, v)) * STEPS);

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

  /** Bytes per change: how many ticks later, which buttons and which axes moved, and where those are now. */
  pack(): string {
    const out: number[] = [];
    let at = 0, mx = 0, my = 0;
    for (let i = 0; i < this.at.length; i++) {
      let later = this.at[i]! - at;
      for (at = this.at[i]!; later > 127; later >>>= 7) out.push((later & 127) | 128);
      const x = fine(this.mx[i]!), y = fine(this.my[i]!);
      out.push(later, this.bits[i]! | (x !== mx ? 4 : 0) | (y !== my ? 8 : 0));
      if (x !== mx) out.push((mx = x) & 255);
      if (y !== my) out.push((my = y) & 255);
    }
    let s = '';
    for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.slice(i, i + 4096));
    return btoa(s);
  }

  static unpack(packed: string): Track {
    const s = atob(packed), t = new Track();
    let i = 0, at = 0, mx = 0, my = 0;
    const axis = (): number => (s.charCodeAt(i++) << 24) >> 24;
    while (i < s.length) {
      for (let shift = 0, b = 128; b & 128; shift += 7) {
        b = s.charCodeAt(i++);
        at += (b & 127) << shift;
      }
      const b = s.charCodeAt(i++);
      if (b & 4) mx = axis();
      if (b & 8) my = axis();
      t.at.push(at);
      t.mx.push(mx / STEPS);
      t.my.push(my / STEPS);
      t.bits.push(b & 3);
    }
    return t;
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

  /** Advances `w` by one tick and remembers with what: the world gets exactly what can be written down. */
  tick(w: World, raw: ControlInput | ControlInput[]): void {
    // Adding 0 keeps a minus zero out, which no byte can hold.
    const even = (c: ControlInput): ControlInput => ({ ...c, mx: fine(c.mx) / STEPS + 0, my: fine(c.my) / STEPS + 0 });
    const input = Array.isArray(raw) ? raw.map(even) : even(raw);
    if (Array.isArray(input)) for (const [pid, t] of this.tracks.entries()) t.push(this.ticks, input[pid]!);
    else this.tracks[0]!.push(this.ticks, input);
    w.update(DT, input);
    this.ticks++;
    if (this.ticks % CHECK_EVERY === 0) this.checks.push(fingerprint(w));
  }

  act(act: Act): void {
    this.acts.push({ at: this.ticks, act });
  }

  /** The run so far as text. A pick that is still open is left out: whoever carries on is dealt the same cards again. */
  pack(w: World): string {
    const { cfg, opts, ticks, checks } = this;
    const taken = this.acts.map((e) => e.act.t).lastIndexOf('take');
    const acts = this.acts.filter((e, i) => e.at < ticks || i <= taken || e.act.t === 'view').map((e) => [e.at, e.act]);
    return JSON.stringify({ cfg, opts, ticks, checks, acts, tracks: this.tracks.map((t) => t.pack()), end: fingerprint(w) });
  }

  /** Throws when `packed` is not a run. The end is only there to be checked: the run goes on from it. */
  static unpack(packed: string): RunLog {
    const { cfg, opts, ticks, checks, acts, tracks, end } = JSON.parse(packed) as Pick<RunLog, 'cfg' | 'opts' | 'ticks' | 'end'> & { checks: number[]; acts: [number, Act][]; tracks: string[] };
    const log = new RunLog(cfg, opts);
    if (!(ticks > 0) || typeof end !== 'number' || tracks.length !== cfg.players.length) throw new Error('not a run');
    log.ticks = ticks;
    log.end = end;
    log.checks.push(...checks);
    for (const [at, act] of acts) log.acts.push({ at, act });
    log.tracks.splice(0, tracks.length, ...tracks.map((t) => Track.unpack(t)));
    return log;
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
    if (this.done && log.end !== null && !this.waiting && fingerprint(w) !== log.end) this.ok = false;
  }

  /** Something was still chosen after the last tick. */
  private get waiting(): boolean {
    return this.next < this.log.acts.length;
  }

  /** Once done: what was chosen after the last tick too, for a run that goes on from here. */
  settle(): void {
    const { log, world: w } = this;
    while (this.waiting) this.act(log.acts[this.next++]!.act);
    if (log.end !== null && fingerprint(w) !== log.end) this.ok = false;
    log.end = null;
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
