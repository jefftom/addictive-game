import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU, clamp } from '../core/math';
import { Rng } from '../core/rng';
import {
  BEACON, GATES, METEOR, SIGNALS, SIGNAL_BOSS_QUIET, SIGNAL_FIRST, SIGNAL_GAP, SIGNAL_IDS,
} from './content/signals';
import { POD } from './content/mates';
import type { Enemy, Signal, SignalId } from './types';
import { chargeUlt, ultNeed } from './ultimates';
import type { World } from './world';

/**
 * Mid-run signals: one short optional objective at a time, between capital ships.
 * Failing one costs nothing. They run on their own seeded stream, so the spawn
 * timeline (and a Daily Run's) never depends on how a signal went.
 */
export class Signals {
  active: Signal | null = null;
  private nextT = SIGNAL_FIRST;
  private bag: SignalId[] = [];
  private last: SignalId | null = null;
  /** Kills per second, smoothed over about 15 s; sets a fair Kill Order. */
  private rate = 1;
  private seenKills = 0;
  /** Pods seen so far, the one that was opened, and the last dash each pilot spent on it. */
  private pods = 0;
  private rescued = false;
  private readonly podDash: number[] = [];

  constructor(private readonly rng: Rng) {}

  update(world: World, dt: number): void {
    const kills = world.runStats.kills;
    this.rate += ((kills - this.seenKills) / dt - this.rate) * (dt / 15);
    this.seenKills = kills;

    const s = this.active;
    if (!s) {
      if (world.age >= this.nextT && this.clearSky(world)) this.start(world, this.podDue(world) ? 'pod' : this.draw(world.age));
      return;
    }
    s.t += dt;
    switch (s.id) {
      case 'beacon':
        this.beacon(world, s, dt);
        break;
      case 'hunt':
        s.progress = Math.min(s.goal, kills - s.base);
        if (s.progress >= s.goal) this.finish(world, s, true);
        else if (s.t >= s.limit) this.finish(world, s, false);
        break;
      case 'meteors':
        this.meteors(world, s, dt);
        break;
      case 'slipstream':
        this.slipstream(world, s);
        break;
      case 'courier':
        this.courier(world, s);
        break;
      case 'pod':
        this.pod(world, s);
        break;
    }
  }

  /** One pod a run, and a second chance if the first drifts off. */
  private podDue(world: World): boolean {
    return !!world.cfg.rescue && !this.rescued && this.pods < POD.tries && world.age >= POD.from + this.pods * POD.again;
  }

  /** Quiet around capital ships: never during one, nor right before one arrives, nor while the gates are open. */
  private clearSky(world: World): boolean {
    if (world.boss) {
      this.nextT = Math.max(this.nextT, world.age + 8);
      return false;
    }
    if (world.routes.gates.length > 0) {
      this.nextT = Math.max(this.nextT, world.age + 6);
      return false;
    }
    const next = world.nextBoss();
    return !next || (next.at - world.time) * world.pace > SIGNAL_BOSS_QUIET;
  }

  /** Shuffled bag: every signal comes up before any repeats, and never twice in a row. */
  private draw(time: number): SignalId {
    if (this.bag.length === 0) {
      this.bag = this.rng.shuffle([...SIGNAL_IDS]);
      if (this.bag[this.bag.length - 1] === this.last) this.bag.reverse();
    }
    for (let i = this.bag.length - 1; i >= 0; i--) {
      if (SIGNALS[this.bag[i]!].from <= time) return this.bag.splice(i, 1)[0]!;
    }
    return this.bag.pop()!;
  }

  start(world: World, id: SignalId): void {
    const def = SIGNALS[id];
    const c = world.teamCenter();
    const cx = c.x;
    const cy = c.y;
    const a = this.rng.next() * TAU;
    const s: Signal = {
      id, t: 0, limit: def.limit, progress: 0, goal: 1, x: cx, y: cy, r: 0,
      gates: [], base: world.runStats.kills, tick: 0, lit: false, hits: 0, targetId: -1,
    };
    this.last = id;
    this.active = s;
    switch (id) {
      case 'beacon':
        s.x = cx + cos(a) * BEACON.distance;
        s.y = cy + sin(a) * BEACON.distance;
        s.r = BEACON.radius;
        s.goal = BEACON.hold;
        break;
      case 'hunt': {
        // The order brings its own prey, so it can always be met.
        const n = this.wave(world, cx, cy, a, 16 + world.age / 14);
        s.goal = Math.round(clamp(this.rate * def.limit + n * 0.75, 14, 900));
        break;
      }
      case 'meteors':
        s.goal = def.limit;
        break;
      case 'pod':
        this.pods++;
        s.x = cx + cos(a) * POD.distance;
        s.y = cy + sin(a) * POD.distance;
        s.r = POD.radius;
        s.goal = POD.cracks + world.players.length - 1;
        break;
      case 'slipstream': {
        // A gentle S through open space, first gate ahead of the squad.
        const v = world.teamVelocity();
        let dir = hypot(v.x, v.y) > 40 ? atan2(v.y, v.x) : a;
        let x = cx;
        let y = cy;
        for (let i = 0; i < GATES.count; i++) {
          x += cos(dir) * GATES.spacing;
          y += sin(dir) * GATES.spacing;
          s.gates.push({ x, y });
          dir += this.rng.range(0.35, 0.95) * (this.rng.chance(0.5) ? 1 : -1);
        }
        s.goal = GATES.count;
        s.r = GATES.radius;
        s.x = s.gates[0]!.x;
        s.y = s.gates[0]!.y;
        break;
      }
      case 'courier': {
        const e = world.spawnEnemy('courier', cx + cos(a) * 420, cy + sin(a) * 420);
        if (!e) {
          this.active = null;
          this.nextT = world.age + 5;
          return;
        }
        // A squad brings several times the guns to one hull.
        e.hp = e.maxHp *= 1 + 0.8 * (world.players.length - 1);
        e.stateT = def.limit;
        e.state = this.rng.chance(0.5) ? 1 : -1;
        s.targetId = e.id;
        s.x = e.x;
        s.y = e.y;
        break;
      }
    }
    world.events.push({ t: 'signal', id, x: s.x, y: s.y });
  }

  /** A ring of extra hostiles closing on (x, y). Returns how many arrived. */
  private wave(world: World, x: number, y: number, offset: number, count: number): number {
    const n = Math.round(count * world.scaling.surge);
    const radius = Math.max(world.effHalfW(), world.effHalfH()) * 0.9 + 40;
    let spawned = 0;
    for (let i = 0; i < n; i++) {
      const a = offset + (i / n) * TAU;
      const r = world.clearRadius(x, y, a, radius);
      if (world.spawnEnemy(world.age > 60 && i % 2 === 0 ? 'swarmling' : 'drifter', x + cos(a) * r, y + sin(a) * r)) spawned++;
    }
    return spawned;
  }

  private beacon(world: World, s: Signal, dt: number): void {
    let inside = 0;
    for (const p of world.players) if (world.isUp(p) && hypot(p.x - s.x, p.y - s.y) <= s.r) inside++;
    if (inside > 0) {
      if (!s.lit) {
        s.lit = true;
        this.wave(world, s.x, s.y, this.rng.next() * TAU, 12 + world.age / 14);
        world.events.push({ t: 'signalstep', id: s.id, x: s.x, y: s.y, n: 0 });
      }
      s.progress += dt * (1 + 0.4 * (inside - 1));
      if (s.progress >= s.goal) this.finish(world, s, true);
    } else {
      s.progress = Math.max(0, s.progress - dt * 0.35);
      // Time only runs out on an empty circle.
      if (s.t >= s.limit) this.finish(world, s, false);
    }
  }

  private meteors(world: World, s: Signal, dt: number): void {
    s.progress = Math.min(s.goal, s.t);
    s.tick -= dt;
    // The last rocks land before the shower is called off.
    if (s.tick <= 0 && s.t < s.limit - METEOR.fuse) {
      s.tick += METEOR.every;
      const up = world.players.filter((p) => world.isUp(p));
      const p = up[Math.floor(this.rng.next() * up.length)] ?? world.players[0]!;
      const a = this.rng.next() * TAU;
      const d = Math.sqrt(this.rng.next()) * 330;
      world.addHazard({
        kind: 'meteor', x: p.x + p.vx * 0.6 + cos(a) * d, y: p.y + p.vy * 0.6 + sin(a) * d,
        r: METEOR.radius, fuse: METEOR.fuse, hurt: METEOR.hurt, damage: METEOR.damage * world.director.hpMult(world.time), owner: p.pid,
      });
    }
    if (s.t >= s.limit) this.finish(world, s, true);
  }

  private slipstream(world: World, s: Signal): void {
    const gate = s.gates[s.progress]!;
    for (const p of world.players) {
      if (!world.isUp(p) || hypot(p.x - gate.x, p.y - gate.y) > s.r + p.r) continue;
      s.progress++;
      world.slipstream(p, GATES.boostTime);
      world.events.push({ t: 'signalstep', id: s.id, x: gate.x, y: gate.y, n: s.progress });
      if (s.progress >= s.goal) {
        this.finish(world, s, true);
        return;
      }
      // Each gate buys the time to reach the next.
      s.limit = s.t + GATES.perGate;
      s.x = s.gates[s.progress]!.x;
      s.y = s.gates[s.progress]!.y;
      return;
    }
    if (s.t >= s.limit) this.finish(world, s, false);
  }

  /** Every dash through the crystal cracks it once. The first crack wakes the neighbourhood. */
  private pod(world: World, s: Signal): void {
    for (const p of world.players) {
      if (!world.isUp(p) || p.dashT <= 0 || this.podDash[p.pid] === p.dashId) continue;
      if (hypot(p.x - s.x, p.y - s.y) > s.r + p.r + 8) continue;
      this.podDash[p.pid] = p.dashId;
      s.progress++;
      s.limit = Math.max(s.limit, s.t + POD.perCrack);
      if (!s.lit) {
        s.lit = true;
        this.wave(world, s.x, s.y, this.rng.next() * TAU, 10 + world.age / 16);
      }
      world.events.push({ t: 'signalstep', id: s.id, x: s.x, y: s.y, n: s.progress });
      if (s.progress >= s.goal) {
        this.rescued = true;
        s.targetId = p.pid;
        this.finish(world, s, true);
        return;
      }
    }
    if (s.t >= s.limit) this.finish(world, s, false);
  }

  private courier(world: World, s: Signal): void {
    let e: Enemy | null = null;
    for (const o of world.enemies) if (o.id === s.targetId) e = o;
    if (e && !e.dead) {
      s.x = e.x;
      s.y = e.y;
      s.progress = 1 - e.hp / e.maxHp;
      return;
    }
    // Shot down (hull gone) or out of range.
    this.finish(world, s, s.lit);
  }

  /** The world reports the courier's death here, so a kill and an escape never look alike. */
  courierDown(id: number): void {
    if (this.active?.targetId === id) this.active.lit = true;
  }

  /** A pilot was caught by a meteor. */
  struck(): void {
    if (this.active?.id === 'meteors') this.active.hits++;
  }

  private finish(world: World, s: Signal, ok: boolean): void {
    this.active = null;
    this.nextT = world.age + SIGNAL_GAP;
    if (ok) {
      world.runStats.signals++;
      if (!world.runStats.answered.includes(s.id)) world.runStats.answered.push(s.id);
      this.reward(world, s);
      world.addScore(Math.round(400 * (1 + world.age / 60) * world.scoreMult()));
    }
    world.events.push({ t: 'signalend', id: s.id, ok, x: s.x, y: s.y });
  }

  private reward(world: World, s: Signal): void {
    const c = world.teamCenter();
    const x = c.x;
    const y = c.y;
    switch (s.id) {
      case 'beacon':
        world.dropPickup('cache', s.x, s.y, 1);
        break;
      case 'hunt':
        world.overdriveT = Math.max(world.overdriveT, 8);
        for (let i = 0; i < 3; i++) world.dropPickup('core', x, y, 2);
        for (const p of world.players) chargeUlt(world, p, ultNeed(world) * 0.25);
        break;
      case 'meteors':
        for (const p of world.players) if (world.isUp(p)) world.heal(s.hits === 0 ? 30 : 15, p.pid);
        for (let i = 0; i < (s.hits === 0 ? 4 : 2); i++) world.dropPickup('core', x, y, 2);
        break;
      case 'slipstream':
        world.magnetizeAll();
        world.events.push({ t: 'magnet' });
        for (let i = 0; i < 3; i++) world.dropPickup('core', x, y, 2);
        for (let i = 0; i < 6; i++) world.dropXp(x, y, (world.xpNext * 0.4) / 6);
        break;
      case 'courier':
        // Its own hold spills where it was shot down (World.killEnemy).
        break;
      case 'pod':
        if (world.cfg.rescue) world.addMate(world.cfg.rescue, s.x, s.y, s.targetId);
        for (let i = 0; i < 3; i++) world.dropPickup('core', s.x, s.y, 2);
        break;
    }
  }
}
