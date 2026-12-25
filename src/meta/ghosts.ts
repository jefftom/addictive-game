import { clamp } from '../core/math';
import { TRIALS, TRIAL_IDS } from '../game/content/trials';
import type { ShipId, TrialId } from '../game/types';
import type { World } from '../game/world';
import { normalizePaceLine, type PaceLine } from './board';
import type { SaveData } from './save';

/**
 * Ghosts: a race with the pilot's own best attempt wherever every attempt meets the same storm, which is in the Trials
 * and in one day's Daily Run. Recorded and shown from outside the simulation, and kept on this device like the save.
 */
export interface GhostState {
  trials: Partial<Record<TrialId, string>>;
  daily: { date: string; pace: PaceLine } | null;
  /** What has introduced itself: the pale ship, and the number beside the count. */
  met: { ship: boolean; gap: boolean };
}

/** Where a trial ties everybody to one place, the ghost is a ship to see. In the open two flights part within seconds. */
const TIED: readonly TrialId[] = ['rings', 'ceasefire', 'duel'];
export const ghostFlies = (id: TrialId): boolean => TIED.includes(id);

/** Samples a second: enough for a curve, a dash included. */
export const GHOST_HZ = 6;
/** World units to a step, so that a sample's move fits a signed byte. */
const STEP = 2;
/** Two minutes, longer than any trial. */
export const GHOST_MAX = 120 * GHOST_HZ;
/** Bytes a sample: how far across, how far down, and how much was counted since the last one. */
const SIZE = 3;

/** What the attempt has to show so far, as a whole number that only grows. 0 where seconds are all there is. */
export function headway(world: World): number {
  const trial = world.trial;
  switch (trial?.def.id) {
    case undefined:
    case 'ceasefire':
      return 0;
    case 'rings':
      return world.signals.active?.progress ?? 0;
    case 'duel':
      return trial!.done ? 100 : world.boss ? Math.floor(100 * (1 - clamp(world.boss.hp / world.boss.maxHp, 0, 1))) : 0;
    default:
      return Math.floor(trial!.value);
  }
}

/** Follows a run and writes its path down. */
export class GhostTape {
  private readonly bytes: number[] = [];
  /** Where the written path is, in steps. What does not fit one sample is caught up in the next. */
  private x = 0;
  private y = 0;
  private n = 0;
  private last = { t: 0, x: 0, y: 0 };

  frame(world: World): void {
    const p = world.players[0]!;
    const { t, x, y } = this.last;
    while (this.bytes.length < GHOST_MAX * SIZE && world.time >= this.bytes.length / SIZE / GHOST_HZ) {
      const k = world.time > t ? clamp((this.bytes.length / SIZE / GHOST_HZ - t) / (world.time - t), 0, 1) : 1;
      this.sample((x + (p.x - x) * k) / STEP, (y + (p.y - y) * k) / STEP, headway(world));
    }
    this.last = { t: world.time, x: p.x, y: p.y };
  }

  private sample(x: number, y: number, n: number): void {
    const dx = clamp(Math.round(x - this.x), -128, 127);
    const dy = clamp(Math.round(y - this.y), -128, 127);
    const dn = clamp(n - this.n, 0, 255);
    this.x += dx;
    this.y += dy;
    this.n += dn;
    this.bytes.push(dx + 128, dy + 128, dn);
  }

  path(): string {
    let s = '';
    for (const b of this.bytes) s += String.fromCharCode(b);
    return btoa(s);
  }
}

export interface GhostPose {
  x: number;
  y: number;
  angle: number;
  /** World units a second. */
  speed: number;
}

/** A path read back. */
export class Ghost {
  private readonly xs: number[] = [];
  private readonly ys: number[] = [];
  private readonly angles: number[] = [];
  private readonly counts: number[] = [];
  /** `result`: seconds, for an attempt that made it to the finish. */
  constructor(readonly ship: ShipId, path: string, readonly result: number | null = null) {
    const s = atob(path);
    let x = 0, y = 0, n = 0;
    for (let i = 0; i + SIZE <= s.length; i += SIZE) {
      x += (s.charCodeAt(i) - 128) * STEP;
      y += (s.charCodeAt(i + 1) - 128) * STEP;
      n += s.charCodeAt(i + 2);
      this.xs.push(x);
      this.ys.push(y);
      this.counts.push(n);
    }
    // The nose points where the ship is going, and stays put while it hovers.
    let angle = -Math.PI / 2;
    for (let i = 0; i < this.xs.length; i++) {
      const j = Math.min(i + 1, this.xs.length - 1);
      const dx = this.xs[j]! - this.xs[Math.max(0, i - 1)]!, dy = this.ys[j]! - this.ys[Math.max(0, i - 1)]!;
      if (dx * dx + dy * dy > 100) angle = Math.atan2(dy, dx);
      this.angles.push(angle);
    }
  }

  /** Seconds it was up. */
  get length(): number {
    return Math.max(0, this.xs.length - 1) / GHOST_HZ;
  }

  /** Where it was at `t`; at the end of its path from then on. */
  at(t: number): GhostPose {
    const f = clamp(t * GHOST_HZ, 0, Math.max(0, this.xs.length - 1));
    const i = Math.min(Math.floor(f), Math.max(0, this.xs.length - 2)), k = f - i;
    const on = (a: number[], j: number): number => a[clamp(j, 0, a.length - 1)] ?? 0;
    // Catmull-Rom: six points a second would show as corners.
    const curve = (a: number[]): number => {
      const [p0, p1, p2, p3] = [on(a, i - 1), on(a, i), on(a, i + 1), on(a, i + 2)];
      return p1 + 0.5 * k * (p2 - p0 + k * (2 * p0 - 5 * p1 + 4 * p2 - p3 + k * (3 * (p1 - p2) + p3 - p0)));
    };
    const a0 = on(this.angles, i), turn = on(this.angles, i + 1) - a0;
    return {
      x: curve(this.xs),
      y: curve(this.ys),
      angle: a0 + (turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI) * k,
      speed: Math.hypot(on(this.xs, i + 1) - on(this.xs, i), on(this.ys, i + 1) - on(this.ys, i)) * GHOST_HZ,
    };
  }

  /** What it had counted by `t`. */
  count(t: number): number {
    return this.counts[clamp(Math.floor(t * GHOST_HZ), 0, this.counts.length - 1)] ?? 0;
  }

  /** Seconds until it had counted `n`, or null if it never did. */
  reached(n: number): number | null {
    const i = this.counts.findIndex((c) => c >= n);
    if (i < 0) return null;
    if (i === 0) return 0;
    // Somewhere between two samples.
    return (i - 1 + (n - this.counts[i - 1]!) / (this.counts[i]! - this.counts[i - 1]!)) / GHOST_HZ;
  }
}

/** The live comparison with a ghost, for the trial's top line. */
export interface GhostGap {
  /** Ahead of the ghost (negative = behind): seconds in a race, otherwise whatever is counted. */
  by: number;
  seconds: boolean;
}

const REFRESH = 0.4;

export class GhostRace {
  gap: GhostGap | null = null;
  private seen = 0;
  private wait = 0;

  constructor(readonly ghost: Ghost) {}

  frame(world: World, dt: number): void {
    const def = world.trial?.def;
    if (!def || def.goal === 'longest') return;
    const n = headway(world);
    this.wait -= dt;
    if (def.goal === 'fastest') {
      // A split, taken at each gate and at each percent of hull, and left standing until the next.
      if (n <= this.seen || this.wait > 0) return;
      this.seen = n;
      this.wait = REFRESH;
      const then = this.ghost.reached(n);
      this.gap = then === null ? null : { by: Math.round((then - world.time) * 10) / 10, seconds: true };
    } else if (this.wait <= 0) {
      this.wait = REFRESH;
      const by = n - this.ghost.count(world.time);
      this.gap = n > 0 || by < 0 ? { by, seconds: false } : null;
    }
  }
}

export function trialGhost(save: SaveData, id: TrialId): Ghost | null {
  const path = save.ghosts.trials[id];
  const def = TRIALS[id];
  return path ? new Ghost(def.ship, path, def.goal === 'fastest' ? save.trials[id]?.best ?? null : null) : null;
}

/** Yesterday's storm was another storm. */
export const dailyPace = (save: SaveData, date: string): PaceLine | null => (save.ghosts.daily?.date === date ? save.ghosts.daily.pace : null);

export function normalizeGhosts(raw: unknown): GhostState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { trials?: Record<string, unknown>; daily?: Partial<NonNullable<GhostState['daily']>> | null; met?: Partial<GhostState['met']> };
  const path = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= GHOST_MAX * 4 && v.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
  const trials: GhostState['trials'] = {};
  for (const id of TRIAL_IDS) if (path(r.trials?.[id])) trials[id] = r.trials![id] as string;
  const d = r.daily;
  const pace = normalizePaceLine(d?.pace);
  return { trials, daily: pace && typeof d?.date === 'string' ? { date: d.date, pace } : null, met: { ship: r.met?.ship === true, gap: r.met?.gap === true } };
}
