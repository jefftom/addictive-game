import { hypot } from '../core/dmath';
import type { Rng } from '../core/rng';
import { BOSS_SCHEDULE } from './content/enemies';
import { ROW } from './content/rules';
import type { EnemyKind, RunConfig } from './types';
import type { World } from './world';

/** Who is next, and how old the storm is when they come. */
interface Bout {
  cast: readonly { kind: EnemyKind; title: string }[];
  age: number;
  hull: number;
  sector: number;
}

/** Both captains of each gate, either one first, and the Overlord to finish. With Double Booking a gate's two come together. */
function lineUp(cfg: RunConfig, rng: Rng): Bout[] {
  const bouts: Bout[] = [];
  BOSS_SCHEDULE.forEach((s, gate) => {
    const pair = rng.chance(0.5) ? [s, s.understudy] : [s.understudy, s];
    const at = (i: number): Omit<Bout, 'cast'> => ({ age: ROW.ages[gate * 2 + i]!, hull: ROW.hull[gate * 2 + i]!, sector: gate });
    if (cfg.rules.includes('double')) bouts.push({ cast: pair, ...at(1) });
    else pair.forEach((who, i) => bouts.push({ cast: [who], ...at(i) }));
  });
  bouts.push({ cast: [{ kind: 'facetius', title: 'He Brought the Poem' }], age: ROW.ages[6]!, hull: ROW.hull[6]!, sector: 3 });
  return bouts;
}

/**
 * Captains' Row: every captain, one straight after another, against the clock. Replaces the director's
 * timetable; the storm is as old as the captain in it, and between two of them it ages in a hurry.
 */
export class Row {
  readonly bouts: readonly Bout[];
  /** Bouts won. */
  beaten = 0;
  /** On the run's clock: when the next captain is due, and when each one fell. */
  nextAt: number = ROW.first;
  readonly falls: number[] = [];
  /** A captain is out there now. */
  fighting = false;
  /** Seconds left to enjoy it once the last one is gone. */
  private bow = Infinity;

  constructor(cfg: RunConfig, rng: Rng) {
    this.bouts = lineUp(cfg, rng);
  }

  get done(): boolean {
    return this.beaten >= this.bouts.length;
  }

  /** Storm time. */
  age(t: number): number {
    const to = this.bout.age;
    if (this.fighting || this.done) return to;
    const from = this.beaten > 0 ? this.bouts[this.beaten - 1]!.age : to * 0.5;
    const k = 1 - Math.max(0, Math.min(1, (this.nextAt - t) / ROW.gap));
    return from + (to - from) * k;
  }

  private get bout(): Bout {
    return this.bouts[Math.min(this.beaten, this.bouts.length - 1)]!;
  }

  get sector(): number {
    return this.bout.sector;
  }

  /** How much of its usual hull the next captain brings. */
  get hull(): number {
    return this.bout.hull;
  }

  update(world: World, dt: number): void {
    if (this.done) {
      this.bow -= dt;
      for (const p of world.players) p.invuln = Math.max(p.invuln, 0.2);
      this.sweep(world, (ROW.bow - this.bow) * ROW.sweep);
      if (this.bow <= 0) world.gameOver = true;
      return;
    }
    if (!this.fighting) {
      if (world.time < this.nextAt) return;
      this.fighting = true;
      for (const { kind, title } of this.bouts[this.beaten]!.cast) world.director.spawnBoss(world, kind, title);
      return;
    }
    if (world.boss) return;
    this.fighting = false;
    this.falls.push(world.time);
    this.beaten++;
    world.events.push({ t: 'bout', n: this.beaten, of: this.bouts.length, at: world.time });
    if (this.done) {
      this.bow = ROW.bow;
      world.finishRow();
      return;
    }
    this.nextAt = world.time + ROW.gap;
    world.promote(ROW.spoils);
  }

  private sweep(world: World, reach: number): void {
    const c = world.teamCenter();
    for (const e of [...world.enemies]) if (!e.dead && hypot(e.x - c.x, e.y - c.y) < reach) world.killEnemy(e, false, Math.max(0, e.tgt));
  }
}
