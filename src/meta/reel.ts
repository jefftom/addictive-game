import type { Between } from '../game/between';
import { Replay, type RunLog } from '../game/replay';
import type { World } from '../game/world';
import type { Moment } from './moments';

/**
 * A run's highlights. The run is flown again out of sight from its recording,
 * a slice per frame, and a copy of the world is kept at the start of every
 * moment, so that each can then be watched at once and as often as you like.
 */
export class Reel {
  state: 'building' | 'ready' | 'failed' = 'building';
  readonly starts: Replay[] = [];
  private main: Replay;
  private readonly until: number;

  constructor(
    log: RunLog,
    readonly moments: readonly Moment[],
  ) {
    this.main = new Replay(log);
    this.until = Math.min(log.ticks, Math.max(0, ...moments.map((m) => m.to)));
    if (moments.length === 0) this.state = 'failed';
  }

  /** 0 to 1. */
  get progress(): number {
    return this.state === 'ready' ? 1 : this.until > 0 ? this.main.tick / this.until : 0;
  }

  /** Works for about `ms` milliseconds. */
  build(ms: number, now: () => number = () => performance.now()): void {
    if (this.state !== 'building') return;
    const stop = now() + ms;
    const { main, moments } = this;
    do {
      for (let i = 0; i < 20; i++) {
        while (this.starts.length < moments.length && moments[this.starts.length]!.from <= main.tick) this.starts.push(main.fork());
        if (main.tick >= this.until) {
          this.state = main.ok ? 'ready' : 'failed';
          return;
        }
        main.step();
        main.world.events.length = 0;
        main.world.hitstop = main.world.slowmoT = 0;
      }
      // What it shows would not be what happened.
      if (!main.ok) {
        this.state = 'failed';
        return;
      }
    } while (now() < stop);
  }
}

const DT = 1 / 60;
/** Ticks around the beat of a moment that play in slow motion, and how slow. */
const BEAT = 9;
const SLOW = 0.35;
/** Seconds the picture lingers after the ship is lost. */
const AFTERGLOW = 1.4;

/** Seconds of the run in front of a picture, and how slowly its beat goes by: long enough to press a button. */
export const PHOTO = { lead: 1.6, tail: 0.6, slow: 0.24, beat: 20 };
/** Ticks after the beat at which a picture looks best, where that is not at once: a big bang whites everything out first. */
const BLOOM: Partial<Record<Moment['kind'], number>> = { captain: 18, flash: 8, tag: 8, end: 10, evolve: 6, fusion: 6, won: 30 };

/** Plays a reel, one moment after another. */
export class ReelPlayer {
  index = 0;
  private replay: Replay;
  private acc = 0;
  private after = 0;

  /** `photo`: for taking a picture. It starts shortly before the beat, crawls past it and ends soon after. */
  constructor(readonly reel: Reel, readonly photo = false) {
    this.replay = reel.starts[0]!.fork();
  }

  get moment(): Moment {
    return this.reel.moments[this.index]!;
  }

  get world(): World {
    return this.replay.world;
  }

  /** Seconds this moment has been on screen. */
  age = 0;

  /** Seconds into the run. */
  get time(): number {
    return this.replay.world.time;
  }

  /** 0 to 1 through the moment on screen. */
  get progress(): number {
    const { from, to } = this.moment;
    return Math.min(1, (this.replay.tick - from) / Math.max(1, to - from));
  }

  /** Now is when the picture looks best. */
  get ripe(): boolean {
    const { at, kind } = this.moment;
    const wait = BLOOM[kind] ?? 0;
    return this.replay.tick + this.after / DT >= at + wait;
  }

  private get last(): number {
    const { at, to } = this.moment;
    return this.photo ? Math.min(to, at + PHOTO.tail / DT) : to;
  }

  /** The moment has been shown to its end. */
  get over(): boolean {
    return this.replay.tick >= this.last && (this.moment.kind !== 'end' || this.after >= AFTERGLOW);
  }

  /** Shows moment `i` from its start. False when there is no such moment. */
  cut(i: number): boolean {
    if (i < 0 || i >= this.reel.moments.length) return false;
    this.index = i;
    this.replay = this.reel.starts[i]!.fork();
    this.acc = this.after = this.age = 0;
    if (this.photo) {
      const { world } = this.replay;
      while (this.replay.tick < this.moment.at - PHOTO.lead / DT) {
        this.replay.step();
        world.events.length = 0;
        world.hitstop = world.slowmoT = 0;
      }
    }
    return true;
  }

  /** How far the picture has got from the last tick but one (0) to the last (1), for `Between.show`. */
  get part(): number {
    return this.acc / DT;
  }

  /** Advances by a frame and returns the seconds of the run that went by in it. Leaves the events for the caller. */
  frame(realDt: number, between?: Between): number {
    const w = this.replay.world;
    const { at } = this.moment;
    const to = this.last;
    this.age += realDt;
    if (this.replay.tick >= to) {
      this.after += realDt;
      return realDt * 0.3;
    }
    if (w.hitstop > 0) {
      w.hitstop -= realDt;
      return 0;
    }
    let scale = Math.abs(this.replay.tick - at) < (this.photo ? PHOTO.beat : BEAT) ? (this.photo ? PHOTO.slow : SLOW) : 1;
    if (w.slowmoT > 0) {
      scale = Math.min(scale, w.slowmoScale);
      w.slowmoT -= realDt;
      if (w.slowmoT <= 0) w.slowmoScale = 1;
    }
    this.acc += realDt * scale;
    for (let steps = 0; this.acc >= DT && steps < 5 && this.replay.tick < to; steps++) {
      between?.mark(w);
      this.replay.step();
      this.acc -= DT;
    }
    if (this.acc > DT) this.acc = 0;
    return realDt * scale;
  }
}
