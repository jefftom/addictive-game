import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { RULE } from './content/rules';
import { GAS, HOLE, LULL, SKY, THUNDER } from './content/weather';
import type { Enemy, Front, WeatherId } from './types';
import { hullScale, inReach } from './ultimates';
import type { PlayerState, World } from './world';

const FRONTS: readonly WeatherId[] = ['gas', 'sinkhole', 'thunder'];

/**
 * Local weather: past the first gate each sector's sky has something a pilot can turn on the swarm. Gas clouds
 * to light with a dash, sinkholes that swallow aliens and fling ships, lightning to catch. It keeps quiet while a
 * captain or a pair of gates wants the room, leaving it alone costs nothing, and it draws from its own seeded stream.
 */
export class Weather {
  readonly list: Front[] = [];
  /** Seconds each pilot still carries a caught charge. */
  readonly charge: number[] = [];
  private sparkT: number[] = [];
  private nextT = 0;
  private seq = 0;

  /** `front`: the house rule that brings all of it everywhere. */
  constructor(private readonly rng: Rng, private readonly front = false) {}

  update(world: World, dt: number): void {
    // A Trial flies under a clear sky.
    if (!world.trial) this.schedule(world);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]!;
      f.t += dt;
      const stays = f.id === 'gas' ? this.gas(world, f, dt) : f.id === 'sinkhole' ? this.hole(world, f, dt) : this.thunder(world, f);
      if (!stays) this.list.splice(i, 1);
    }
    for (const p of world.players) this.sparks(world, p, dt);
  }

  private schedule(world: World): void {
    const own = SKY[world.sector] ?? null;
    if (!own && !this.front) return;
    if (world.boss) {
      this.nextT = world.time + LULL.captain;
      // A captain needs no help from the floor.
      for (const f of this.list) if (f.id === 'sinkhole') f.t = Math.max(f.t, HOLE.life - 0.8);
      return;
    }
    if (world.routes.gates.length > 0) this.nextT = Math.max(this.nextT, world.time + LULL.gates);
    if (world.time < this.nextT) return;
    const id = this.front ? this.rng.pick(FRONTS) : own!;
    const [lo, hi] = id === 'gas' ? GAS.gap : id === 'sinkhole' ? HOLE.gap : THUNDER.gap;
    this.nextT = world.time + this.rng.range(lo, hi) * (this.front ? RULE.front.gap : 1) / world.brisk;
    if (id === 'gas' && this.list.filter((f) => f.id === 'gas').length >= GAS.most) return;
    this.enter(world, id);
  }

  /** Ahead of wherever the squad is going, inside the view. */
  private enter(world: World, id: WeatherId): void {
    const v = world.teamVelocity();
    const ahead = hypot(v.x, v.y) > 60;
    const a = ahead ? atan2(v.y, v.x) + this.rng.range(-0.8, 0.8) : this.rng.next() * TAU;
    if (id === 'thunder') {
      const up = world.players.filter((p) => world.isUp(p));
      if (up.length === 0) return;
      const p = this.rng.pick(up);
      const d = this.rng.range(THUNDER.near, THUNDER.far);
      this.add(world, id, p.x + p.vx * 0.9 + cos(a) * d, p.y + p.vy * 0.9 + sin(a) * d);
      return;
    }
    const c = world.teamCenter();
    const far = id === 'gas' ? 0.95 : 0.85;
    const reach = Math.min(world.effHalfW() / Math.max(0.01, Math.abs(cos(a))), world.effHalfH() / Math.max(0.01, Math.abs(sin(a)))) * far;
    const d = Math.max(260, reach);
    const f = this.add(world, id, c.x + v.x * 0.4 + cos(a) * d, c.y + v.y * 0.4 + sin(a) * d);
    if (id !== 'gas') return;
    const w = this.rng.next() * TAU;
    f.vx = cos(w) * GAS.drift;
    f.vy = sin(w) * GAS.drift;
  }

  add(world: World, id: WeatherId, x: number, y: number): Front {
    const f: Front = {
      id, n: ++this.seq, x, y, vx: 0, vy: 0, t: 0, r: id === 'gas' ? GAS.radius : id === 'sinkhole' ? HOLE.core : THUNDER.radius,
      lit: -1, pid: 0, kills: 0, struck: new Set(), tick: 0, close: [], slung: [],
    };
    this.list.push(f);
    world.events.push({ t: 'weather', id, x, y });
    return f;
  }

  private hit(world: World, f: Front, e: Enemy, base: number, dx: number, dy: number, knock: number): void {
    const [dmg, crit] = e.boss ? [e.maxHp * GAS.captain, false] as const : world.rollDamage(base * hullScale(world), f.pid);
    world.damageEnemy(e, dmg, crit, dx, dy, knock, false, f.pid);
    if (e.dead) this.count(world, f);
  }

  private count(world: World, f: Front): void {
    f.kills++;
    world.players[f.pid]!.run.weatherKills++;
  }

  // ── Garnet Nebula: gas ──

  private gas(world: World, f: Front, dt: number): boolean {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.lit >= 0) return this.burn(world, f, dt);
    if (f.t >= GAS.life) return false;
    if (f.t < GAS.in) return true;
    const p = world.players.find((q) => world.isUp(q) && q.dashT > 0 && hypot(q.x - f.x, q.y - f.y) < f.r);
    if (p) this.light(world, f, p.pid);
    return true;
  }

  private light(world: World, f: Front, pid: number): void {
    f.lit = 0;
    f.pid = pid;
    world.runStats.weather.gas++;
    world.events.push({ t: 'gaslit', x: f.x, y: f.y, r: GAS.draw, pid });
  }

  /** A breath in, which takes the swarm along, and then the flash. It lights whatever other cloud it reaches. */
  private burn(world: World, f: Front, dt: number): boolean {
    f.lit += dt;
    if (f.lit < GAS.breath) {
      if (world.freezeT > 0) return true;
      for (const e of inReach(world, f.x, f.y, GAS.draw)) {
        if (e.boss) continue;
        const dx = f.x - e.x;
        const dy = f.y - e.y;
        const d = hypot(dx, dy) || 1;
        const step = Math.min(d, (GAS.pull * dt) / Math.max(1, e.mass * 0.4));
        e.x += (dx / d) * step;
        e.y += (dy / d) * step;
      }
      return true;
    }
    for (const e of inReach(world, f.x, f.y, GAS.blast)) {
      const d = hypot(e.x - f.x, e.y - f.y) || 1;
      this.hit(world, f, e, GAS.damage, (e.x - f.x) / d, (e.y - f.y) / d, GAS.knock);
    }
    for (const o of this.list) {
      if (o.id !== 'gas' || o.lit >= 0 || o.t < GAS.in || hypot(o.x - f.x, o.y - f.y) > GAS.blast + o.r) continue;
      this.light(world, o, f.pid);
    }
    world.runStats.bestFlash = Math.max(world.runStats.bestFlash, f.kills);
    world.events.push({ t: 'gasend', x: f.x, y: f.y, r: GAS.blast, kills: f.kills, pid: f.pid });
    return false;
  }

  // ── Amethyst Abyss: sinkholes ──

  private hole(world: World, f: Front, dt: number): boolean {
    if (f.t >= HOLE.life) {
      for (const e of inReach(world, f.x, f.y, HOLE.burst)) {
        const d = hypot(e.x - f.x, e.y - f.y) || 1;
        this.hit(world, f, e, HOLE.burstDamage, (e.x - f.x) / d, (e.y - f.y) / d, 320);
      }
      world.events.push({ t: 'holeend', x: f.x, y: f.y, r: HOLE.burst, kills: f.kills });
      return false;
    }
    if (f.t < HOLE.in) return true;
    f.tick += dt;
    const bite = f.tick >= HOLE.every;
    if (bite) f.tick -= HOLE.every;
    // Whoever is closest led them here.
    let near = Infinity;
    for (const p of world.players) {
      if (!world.isUp(p)) continue;
      const d = hypot(p.x - f.x, p.y - f.y);
      if (d < near) {
        near = d;
        f.pid = p.pid;
      }
      this.tug(world, f, p, d, dt);
    }
    for (const e of inReach(world, f.x, f.y, HOLE.reach)) {
      if (e.boss) continue;
      const dx = f.x - e.x;
      const dy = f.y - e.y;
      const d = hypot(dx, dy) || 1;
      if (world.freezeT <= 0) {
        const step = (HOLE.pull * Math.max(0, 1 - d / HOLE.reach) * dt) / Math.max(1, e.mass * 0.5);
        const side = d < HOLE.core * 1.5 ? 0 : HOLE.swirl;
        e.x += ((dx - dy * side) / d) * Math.min(step, d);
        e.y += ((dy + dx * side) / d) * Math.min(step, d);
      }
      if (!bite || d > HOLE.core + e.r * 0.5) continue;
      this.hit(world, f, e, HOLE.damage, 0, 0, 0);
      if (e.dead) world.events.push({ t: 'swallow', x: f.x, y: f.y, n: f.kills });
    }
    return true;
  }

  private tug(world: World, f: Front, p: PlayerState, d: number, dt: number): void {
    f.slung[p.pid] = Math.max(0, (f.slung[p.pid] ?? 0) - dt);
    if (d < HOLE.reach && d > 1 && p.dashT <= 0) {
      const step = HOLE.tug * (1 - d / HOLE.reach) * dt;
      p.x += ((f.x - p.x) / d) * step;
      p.y += ((f.y - p.y) / d) * step;
    }
    if (d < HOLE.core + p.r * 0.5 && p.dashT <= 0) {
      f.close[p.pid] = false;
      world.hurtPlayer(HOLE.bite, f.x, f.y, p.pid, { kind: 'sinkhole' });
    } else if (d < HOLE.near && f.slung[p.pid] === 0) f.close[p.pid] = true;
    else if (d > HOLE.far && f.close[p.pid]) {
      f.close[p.pid] = false;
      f.slung[p.pid] = HOLE.slingWait;
      world.runStats.weather.sinkhole++;
      world.slipstream(p, HOLE.slingTime);
      world.events.push({ t: 'sling', x: p.x, y: p.y, pid: p.pid });
    }
  }

  // ── Gilded Throne: lightning ──

  private thunder(world: World, f: Front): boolean {
    if (f.t < THUNDER.fuse) return true;
    const caught = world.players.filter((p) => world.isUp(p) && hypot(p.x - f.x, p.y - f.y) < THUNDER.radius + p.r);
    f.pid = (caught[0] ?? world.players.find((p) => world.isUp(p)) ?? world.players[0]!).pid;
    world.events.push({ t: 'thunder', x: f.x, y: f.y, r: THUNDER.radius * THUNDER.blast, caught: caught.length > 0 });
    for (const p of caught) {
      this.charge[p.pid] = THUNDER.charge;
      this.sparkT[p.pid] = 0;
      world.runStats.weather.thunder++;
      world.events.push({ t: 'charged', x: p.x, y: p.y, pid: p.pid });
    }
    for (const e of inReach(world, f.x, f.y, THUNDER.radius * THUNDER.blast)) {
      const d = hypot(e.x - f.x, e.y - f.y) || 1;
      f.struck.add(e.id);
      this.hit(world, f, e, THUNDER.damage, (e.x - f.x) / d, (e.y - f.y) / d, 200);
    }
    this.chain(world, f, f.x, f.y, THUNDER.chainReach, THUNDER.chain, THUNDER.damage * 0.6);
    return false;
  }

  /** From (x, y) to the nearest alien, and on from there. */
  private chain(world: World, f: Front, x: number, y: number, reach: number, links: number, base: number): void {
    const points = [x, y];
    for (let k = 0; k < links; k++) {
      const e = world.nearestEnemy(points[points.length - 2]!, points[points.length - 1]!, reach, f.struck);
      if (!e) break;
      f.struck.add(e.id);
      points.push(e.x, e.y);
      this.hit(world, f, e, base, 0, 0, 0);
    }
    if (points.length > 2) world.events.push({ t: 'arc', points, evolved: true });
  }

  /** A charged ship throws sparks at whatever comes close. */
  private sparks(world: World, p: PlayerState, dt: number): void {
    const left = this.charge[p.pid] ?? 0;
    if (left <= 0) return;
    this.charge[p.pid] = world.isUp(p) ? Math.max(0, left - dt) : 0;
    this.sparkT[p.pid]! -= dt;
    if (this.sparkT[p.pid]! > 0 || !world.isUp(p)) return;
    this.sparkT[p.pid] = THUNDER.every;
    const points = [p.x, p.y];
    const used = new Set<number>();
    for (let k = 0; k < THUNDER.sparks; k++) {
      const e = world.nearestEnemy(points[points.length - 2]!, points[points.length - 1]!, k === 0 ? THUNDER.sparkReach : THUNDER.sparkReach * 0.6, used);
      if (!e) break;
      used.add(e.id);
      points.push(e.x, e.y);
      const [dmg, crit] = world.rollDamage(THUNDER.spark * hullScale(world), p.pid);
      world.damageEnemy(e, dmg, crit, 0, 0, 0, false, p.pid);
      if (e.dead) p.run.weatherKills++;
    }
    if (points.length > 2) world.events.push({ t: 'arc', points, evolved: true });
  }
}
