import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU, clamp } from '../core/math';
import type { Rng } from '../core/rng';
import { COMET } from './content/comets';
import { RULE } from './content/rules';
import type { Comet, Enemy } from './types';
import { hullScale, inReach } from './ultimates';
import type { PlayerState, World } from './world';

/** Turned less than this away from the dash, the last thing it bounced off is still the target. */
const AIM_BACK = 0.5;
const AIM_CAPTAIN = 0.92;

/**
 * Stray comets: something to dash into that is not an enemy. A dash sends one through the swarm; what it
 * cannot break sends it back to the pilot, who may hit it again, harder. They never hurt a pilot, ignoring
 * them costs nothing, and they run on their own seeded stream.
 */
export class Comets {
  readonly list: Comet[] = [];
  private nextT: number;
  private seq = 0;
  private captain = false;

  /** `season`: the house rule that brings them all the time. */
  constructor(private readonly rng: Rng, private readonly season = false, pace = 1) {
    this.nextT = (season ? RULE.comets.from : COMET.from) / pace;
  }

  update(world: World, dt: number): void {
    // A Trial sends its own, if it has any.
    if (!world.trial) this.schedule(world);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]!;
      if (this.step(world, c, dt)) continue;
      this.list.splice(i, 1);
    }
  }

  private schedule(world: World): void {
    // A captain brings one along soon: that is when a volley is worth the most.
    if (!!world.boss !== this.captain) {
      this.captain = !this.captain;
      if (this.captain) this.nextT = Math.min(this.nextT, world.time + 7);
    }
    if (world.time < this.nextT) return;
    const [lo, hi] = this.captain ? COMET.captainGap : COMET.gap;
    this.nextT = world.time + this.rng.range(lo, hi) * (this.season ? RULE.comets.gap : 1) / world.brisk;
    if (this.list.length < (this.season ? RULE.comets.most : COMET.most)) this.enter(world);
  }

  /** From just out of sight, ahead of wherever the squad is going, on a course past its nose. */
  private enter(world: World): void {
    const v = world.teamVelocity();
    const a = hypot(v.x, v.y) > 60 ? atan2(v.y, v.x) + this.rng.range(-0.5, 0.5) : this.rng.next() * TAU;
    const at = world.teamCenter();
    const dx = cos(a);
    const dy = sin(a);
    const edge = Math.min(world.effHalfW() / Math.max(0.01, Math.abs(dx)), world.effHalfH() / Math.max(0.01, Math.abs(dy))) + 50;
    const off = this.rng.range(-110, 110);
    this.add(at.x + dx * edge, at.y + dy * edge, at.x - dy * off, at.y + dx * off);
  }

  /** A comet at (x, y), drifting toward (tx, ty). */
  add(x: number, y: number, tx: number, ty: number): Comet {
    const d = hypot(tx - x, ty - y) || 1;
    const c: Comet = {
      id: ++this.seq, x, y, vx: ((tx - x) / d) * COMET.drift, vy: ((ty - y) / d) * COMET.drift,
      state: 'drift', t: 0, hits: 0, kills: 0, pid: -1, dash: -1, foe: null, struck: new Set(),
    };
    this.list.push(c);
    return c;
  }

  /** False once it is gone. */
  private step(world: World, c: Comet, dt: number): boolean {
    c.t += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (c.state !== 'fly') {
      const p = world.players.find((q) => world.isUp(q) && q.dashT > 0 && q.dashId !== c.dash && hypot(q.x - c.x, q.y - c.y) < COMET.radius + q.r + COMET.grace);
      if (p) {
        this.launch(world, c, p);
        return true;
      }
    }
    if (c.state === 'drift') {
      const at = world.teamCenter();
      return c.t < COMET.life && hypot(c.x - at.x, c.y - at.y) < 1500;
    }
    if (c.state === 'back') {
      this.comeBack(world, c, dt);
      return true;
    }
    this.curve(world, c, dt);
    if (!this.plough(world, c)) return false;
    if (c.t < COMET.flight) return true;
    this.shatter(world, c);
    return false;
  }

  private launch(world: World, c: Comet, p: PlayerState): void {
    let dx = p.dashDirX;
    let dy = p.dashDirY;
    const aim = (e: Enemy | null, cone: number): boolean => {
      if (!e || e.dead) return false;
      const d = hypot(e.x - c.x, e.y - c.y) || 1;
      const ex = (e.x - c.x) / d;
      const ey = (e.y - c.y) / d;
      if (ex * p.dashDirX + ey * p.dashDirY < cone || d > 900) return false;
      dx = ex;
      dy = ey;
      return true;
    };
    if (!aim(c.foe, AIM_BACK)) aim(world.boss, AIM_CAPTAIN);
    c.hits++;
    c.pid = p.pid;
    c.dash = p.dashId;
    c.foe = null;
    c.struck.clear();
    c.state = 'fly';
    c.t = 0;
    world.hitstop = Math.max(world.hitstop, world.coop ? 0.03 : 0.05);
    const speed = COMET.speed + COMET.faster * (c.hits - 1);
    c.vx = dx * speed;
    c.vy = dy * speed;
    if (c.hits === 1) world.runStats.comets++;
    world.runStats.bestVolley = Math.max(world.runStats.bestVolley, c.hits);
    // The dash it took comes back, so a volley never leaves a pilot standing.
    world.returnDash(p);
    world.events.push({ t: 'comet', x: c.x, y: c.y, dx, dy, n: c.hits, pid: p.pid });
  }

  private hit(world: World, c: Comet, e: Enemy, base: number, dx: number, dy: number, knock: number): void {
    const [dmg, crit] = e.boss ? [e.maxHp * COMET.captain * c.hits, false] as const : world.rollDamage(base * hullScale(world), c.pid);
    world.damageEnemy(e, dmg, crit, dx, dy, knock, false, c.pid);
    if (!e.dead) return;
    c.kills++;
    world.players[c.pid]!.run.cometKills++;
  }

  /** A pilot keeps the swarm behind them, so a throw bends round into it, one hull after the next. */
  private curve(world: World, c: Comet, dt: number): void {
    const speed = hypot(c.vx, c.vy) || 1;
    const vx = c.vx / speed;
    const vy = c.vy / speed;
    const buf = world.queryBuf;
    const n = world.grid.query(c.x, c.y, COMET.sight, buf);
    let best = Infinity;
    let tx = 0;
    let ty = 0;
    for (let k = 0; k < n; k++) {
      const e = world.enemies[buf[k]!]!;
      if (e.dead || c.struck.has(e.id)) continue;
      const dx = e.x - c.x;
      const dy = e.y - c.y;
      const d = hypot(dx, dy) || 1;
      if (d > COMET.sight) continue;
      // Near and ahead beats near and behind.
      const score = d * (1.7 - (dx * vx + dy * vy) / d);
      if (score >= best) continue;
      best = score;
      tx = dx / d;
      ty = dy / d;
    }
    if (best === Infinity) return;
    const side = vx * ty - vy * tx;
    const ahead = vx * tx + vy * ty;
    const a = clamp(atan2(side, ahead), -COMET.bend * dt, COMET.bend * dt);
    const ca = cos(a);
    const sa = sin(a);
    c.vx = (vx * ca - vy * sa) * speed;
    c.vy = (vx * sa + vy * ca) * speed;
  }

  /** Through whatever breaks, and off whatever does not. False once it has shattered. */
  private plough(world: World, c: Comet): boolean {
    const v = hypot(c.vx, c.vy) || 1;
    for (const e of inReach(world, c.x, c.y, COMET.radius + COMET.reach)) {
      if (e.dead || c.struck.has(e.id)) continue;
      c.struck.add(e.id);
      this.hit(world, c, e, COMET.damage * (1 + COMET.harder * (c.hits - 1)), c.vx / v, c.vy / v, 260);
      if (e.dead) {
        world.events.push({ t: 'cometkill', x: e.x, y: e.y, n: c.kills });
        continue;
      }
      if (c.hits >= COMET.volleys) {
        this.shatter(world, c);
        return false;
      }
      this.bounce(world, c, e);
      return true;
    }
    return true;
  }

  private bounce(world: World, c: Comet, e: Enemy): void {
    const p = world.players[c.pid]!;
    const d = hypot(p.x - c.x, p.y - c.y) || 1;
    const speed = COMET.back + COMET.backFaster * c.hits;
    c.state = 'back';
    c.t = 0;
    c.foe = e;
    c.vx = ((p.x - c.x) / d) * speed;
    c.vy = ((p.y - c.y) / d) * speed;
    world.events.push({ t: 'cometback', x: c.x, y: c.y, n: c.hits, pid: c.pid });
  }

  /** Bends toward whoever threw it; missed, it cools down and drifts on for anyone to try again. */
  private comeBack(world: World, c: Comet, dt: number): void {
    const p = world.players[c.pid]!;
    const speed = hypot(c.vx, c.vy) || 1;
    const d = hypot(p.x - c.x, p.y - c.y) || 1;
    const k = Math.min(1, COMET.turn * dt);
    const nx = c.vx / speed + ((p.x - c.x) / d - c.vx / speed) * k;
    const ny = c.vy / speed + ((p.y - c.y) / d - c.vy / speed) * k;
    const m = hypot(nx, ny) || 1;
    c.vx = (nx / m) * speed;
    c.vy = (ny / m) * speed;
    if (c.t < COMET.wait) return;
    this.report(world, c);
    c.state = 'drift';
    c.t = COMET.life - 6;
    c.vx *= COMET.drift / speed;
    c.vy *= COMET.drift / speed;
    c.hits = c.kills = 0;
    c.foe = null;
  }

  private shatter(world: World, c: Comet): void {
    for (const e of inReach(world, c.x, c.y, COMET.burst)) {
      const d = hypot(e.x - c.x, e.y - c.y) || 1;
      this.hit(world, c, e, COMET.burstDamage, (e.x - c.x) / d, (e.y - c.y) / d, 340);
    }
    world.events.push({ t: 'cometburst', x: c.x, y: c.y, r: COMET.burst });
    this.report(world, c);
  }

  /** What one comet did, from the first throw on. */
  private report(world: World, c: Comet): void {
    world.runStats.bestStrike = Math.max(world.runStats.bestStrike, c.kills);
    world.events.push({ t: 'cometend', x: c.x, y: c.y, kills: c.kills, n: c.hits, pid: c.pid });
  }
}
