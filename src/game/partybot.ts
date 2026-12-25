import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU, clamp } from '../core/math';
import type { Rng } from '../core/rng';
import { BEAMS, PARTY_SHIP as SHIP, TENNIS } from './content/party';
import type { Party } from './party';
import type { ControlInput, Player } from './types';
import type { World } from './world';

/** How far a dash carries, glide included. */
const REACH = SHIP.dashSpeed * SHIP.dashTime + 25;

/**
 * A crew member in one of the empty seats. It looks up every so often, decides, and sticks with it until the next look:
 * a low skill looks less often, steers less straight and dashes at the wrong moment, but flies the same ship as everybody.
 */
export class PartyBrain {
  private look = 0;
  private mx = 0;
  private my = 0;
  private dash = false;
  /** Seconds before it is ready to dash again, on top of the ship's own wait. */
  private calm = 0;
  /** Lighthouse: beams it has made up its mind about (bits), and those it will miss. */
  private seen = 0;
  private missed = 0;

  constructor(
    private readonly rng: Rng,
    private readonly skill: number,
    /** 0 careful .. 1 dashes at anything that moves. */
    private readonly nerve = 0.5,
  ) {}

  input(world: World, pid: number, dt: number): ControlInput {
    const g = world.party!, p = world.players[pid]!;
    if (g.phase === 'ready') return { mx: 0, my: 0, dash: false };
    this.look -= dt;
    this.calm -= dt;
    if (!p.alive) return this.heckle(world, p);
    if (this.look <= 0) {
      const quick = g.id === 'beams' || g.id === 'dodge' ? 0.5 : 1;
      this.look = (0.34 - 0.27 * this.skill) * quick * this.rng.range(0.7, 1.3);
      this.mx = this.my = 0;
      this.dash = false;
      if (g.phase === 'over') this.cheer(g, p, world.time);
      else this.decide(world, g, p);
      this.steady();
    }
    const dash = this.dash && this.calm <= 0 && p.dashCharges >= 1;
    if (dash) {
      this.dash = false;
      this.calm = this.rng.range(0.1, 1.3) * (1.35 - this.nerve) * (1.3 - this.skill * 0.8);
    }
    return { mx: this.mx, my: this.my, dash };
  }

  /** Out: a cushion now and then at somebody who is not, and a stroll along the rim in between. */
  private heckle(world: World, p: Player): ControlInput {
    if (this.look <= 0) {
      this.look = this.rng.range(0.25, 0.6);
      const q = this.rng.pick([p, ...this.others(world, p)]);
      this.mx = q === p ? this.rng.range(-1, 1) : q.x - p.x;
      this.my = q === p ? this.rng.range(-1, 1) : q.y - p.y;
      this.steady();
      this.dash = q !== p;
    }
    const dash = this.dash && this.calm <= 0 && p.dashCharges >= 1;
    if (dash) this.calm = this.rng.range(0.6, 3) * (1.5 - this.nerve);
    return { mx: this.mx, my: this.my, dash };
  }

  /** A full stick in the chosen direction, more or less. */
  private steady(): void {
    const d = hypot(this.mx, this.my);
    if (d < 0.05) {
      this.mx = this.my = 0;
      return;
    }
    const a = atan2(this.my, this.mx) + this.rng.range(-1, 1) * (1 - this.skill) * 0.7;
    const k = Math.min(1, d);
    this.mx = cos(a) * k;
    this.my = sin(a) * k;
  }

  private cheer(g: Party, p: Player, time: number): void {
    if (!g.winners.includes(p.pid)) return;
    this.mx = cos(time * 9);
    this.my = sin(time * 9);
  }

  private pull(p: { x: number; y: number }, x: number, y: number, w: number): void {
    const dx = x - p.x, dy = y - p.y, d = hypot(dx, dy) || 1;
    this.mx += (dx / d) * w;
    this.my += (dy / d) * w;
  }

  /** Away from the rim, the harder the closer it is. */
  private inward(g: Party, p: Player, from: number, w: number): void {
    const d = hypot(p.x, p.y) || 1, k = (d / g.ring - from) / (1 - from);
    if (k <= 0) return;
    this.mx -= (p.x / d) * k * w;
    this.my -= (p.y / d) * k * w;
  }

  private others(world: World, p: Player): Player[] {
    return world.players.filter((q) => q.alive && q !== p);
  }

  private nearest(world: World, p: Player): Player | null {
    let best: Player | null = null, near = Infinity;
    for (const q of this.others(world, p)) {
      const d = hypot(q.x - p.x, q.y - p.y);
      if (d < near) {
        near = d;
        best = q;
      }
    }
    return best;
  }

  /** Points the ship at somebody who is moving and asks for a dash. */
  private strike(p: Player, q: Player): void {
    const d = hypot(q.x - p.x, q.y - p.y), lead = (d / SHIP.dashSpeed) * this.skill;
    this.mx = q.x + q.vx * lead - p.x;
    this.my = q.y + q.vy * lead - p.y;
    this.dash = true;
  }

  private decide(world: World, g: Party, p: Player): void {
    switch (g.id) {
      case 'shove':
        return this.shove(world, g, p);
      case 'potato':
        return this.potato(world, g, p);
      case 'crown':
        return this.crown(world, g, p);
      case 'shards':
        return this.shards(world, g, p);
      case 'beams':
        return this.beams(g, p);
      case 'dodge':
        return this.tennis(world, g, p);
    }
  }

  private shove(world: World, g: Party, p: Player): void {
    let best: Player | null = null, cost = Infinity;
    for (const q of this.others(world, p)) {
      const c = hypot(q.x - p.x, q.y - p.y) + (g.ring - hypot(q.x, q.y)) * 0.7 * this.skill;
      if (c < cost) {
        cost = c;
        best = q;
      }
    }
    if (best) {
      const qr = hypot(best.x, best.y) || 1, ox = best.x / qr, oy = best.y / qr;
      const dx = best.x - p.x, dy = best.y - p.y, d = hypot(dx, dy) || 1;
      // Between them and the middle, so that the push goes over the edge.
      this.pull(p, best.x - ox * 60, best.y - oy * 60, 1);
      const outward = (dx * ox + dy * oy) / d;
      const ex = p.x + (dx / d) * REACH, ey = p.y + (dy / d) * REACH;
      const safe = hypot(ex, ey) < g.ring * 0.96 || this.rng.chance((1 - this.skill) * 0.12);
      if (d < REACH && safe && (outward > -0.2 || this.rng.chance(0.15 + 0.25 * this.nerve))) this.strike(p, best);
    }
    if (!this.dash) this.inward(g, p, 0.62, 2.6);
  }

  private flee(g: Party, p: Player, from: Player, close: number): void {
    const dx = p.x - from.x, dy = p.y - from.y, d = hypot(dx, dy) || 1;
    this.mx += dx / d;
    this.my += dy / d;
    // Along the rim instead of into it.
    const r = hypot(p.x, p.y) || 1, side = p.x * dy - p.y * dx >= 0 ? 1 : -1, k = clamp((r / g.ring - 0.5) * 2, 0, 1);
    this.mx += (-p.y / r) * side * k * 1.2;
    this.my += (p.x / r) * side * k * 1.2;
    this.inward(g, p, 0.72, 1.8);
    if (d < close && this.rng.chance(0.25 + 0.6 * this.skill)) this.dash = true;
  }

  private potato(world: World, g: Party, p: Player): void {
    const e = g.engine;
    if (e.holder < 0) {
      this.pull(p, 0, 0, 0.4);
      return;
    }
    if (e.holder !== p.pid) {
      const h = world.players[e.holder]!;
      const d = hypot(h.x - p.x, h.y - p.y);
      if (d > 270) this.pull(p, -h.x, -h.y, 0.6);
      else this.flee(g, p, h, 95);
      return;
    }
    let best: Player | null = null, near = Infinity;
    for (const q of this.others(world, p)) {
      const d = hypot(q.x - p.x, q.y - p.y) + (q.pid === e.from && e.passT > 0 ? 200 : 0);
      if (d < near) {
        near = d;
        best = q;
      }
    }
    if (!best) return;
    if (near < REACH * 0.95) this.strike(p, best);
    else this.pull(p, best.x + best.vx * 0.25 * this.skill, best.y + best.vy * 0.25 * this.skill, 1);
  }

  private crown(world: World, g: Party, p: Player): void {
    const k = g.crown;
    if (k.holder === p.pid) {
      const q = this.nearest(world, p);
      if (q) this.flee(g, p, q, 100);
      return;
    }
    if (k.holder < 0) {
      this.pull(p, k.x + k.vx * 0.2, k.y + k.vy * 0.2, 1);
      if (hypot(k.x - p.x, k.y - p.y) > 110 && this.rng.chance(0.3 * this.nerve)) this.dash = true;
      return;
    }
    const h = world.players[k.holder]!;
    if (hypot(h.x - p.x, h.y - p.y) < REACH * 0.95 && (k.tight <= 0.15 || this.rng.chance(0.3 * (1 - this.skill)))) this.strike(p, h);
    else this.pull(p, h.x + h.vx * 0.3 * this.skill, h.y + h.vy * 0.3 * this.skill, 1);
  }

  private shards(world: World, g: Party, p: Player): void {
    let rich: Player | null = null, loot = 4;
    for (const q of this.others(world, p)) {
      const { score, mercy } = g.crew[q.pid]!;
      if (score <= loot || mercy > 0 || hypot(q.x - p.x, q.y - p.y) > REACH * 0.8) continue;
      loot = score;
      rich = q;
    }
    if (rich && this.calm <= 0 && this.rng.chance(0.1 + 0.4 * this.nerve)) {
      this.strike(p, rich);
      return;
    }
    let bx = 0, by = 0, best = 0;
    for (const s of g.shards) {
      let worth = 0;
      // A heap is worth more than its nearest shard.
      for (const o of g.shards) if (Math.abs(o.x - s.x) < 55 && Math.abs(o.y - s.y) < 55) worth += o.worth;
      const v = (s.worth + worth * 0.5 * this.skill) / (hypot(s.x - p.x, s.y - p.y) + 45);
      if (v > best) {
        best = v;
        bx = s.x;
        by = s.y;
      }
    }
    if (best > 0) this.pull(p, bx, by, 1);
    if (hypot(bx - p.x, by - p.y) > 150 && this.rng.chance(0.25 * this.nerve)) this.dash = true;
  }

  private beams(g: Party, p: Player): void {
    const r = hypot(p.x, p.y) || 1, th = atan2(p.y, p.x), spin = g.spin;
    let soon = Infinity, against = 0;
    for (const [i, arm] of g.arms.entries()) {
      if (arm.warm < 0.6) continue;
      // How far the beam still has to turn to get here.
      const gap = ((((th - arm.a) * arm.dir) % TAU) + TAU) % TAU, far = gap * r, bit = 1 << i;
      if (far > 210) {
        this.seen &= ~bit;
        this.missed &= ~bit;
        continue;
      }
      if (!(this.seen & bit)) {
        this.seen |= bit;
        if (!this.rng.chance(0.6 + 0.385 * this.skill)) this.missed |= bit;
      }
      if (far < soon) {
        soon = far;
        against = -arm.dir;
      }
      if (this.missed & bit) continue;
      if (far < 45 + spin * r * 0.1 + this.rng.range(0, 45)) {
        this.mx = (-p.y / r) * -arm.dir - (p.x / r) * (r / g.ring - 0.55);
        this.my = (p.x / r) * -arm.dir - (p.y / r) * (r / g.ring - 0.55);
        this.calm = 0;
        this.dash = p.dashCharges >= 1;
        // No dash left: run with it for a moment.
        if (!this.dash) {
          this.mx = (-p.y / r) * arm.dir;
          this.my = (p.x / r) * arm.dir;
        }
        return;
      }
    }
    // Out where there is room, drifting towards the next beam so that it is over sooner.
    this.mx = -(p.x / r) * (r / (g.ring * 0.62) - 1) * 2 + (-p.y / r) * against * 0.25;
    this.my = -(p.y / r) * (r / (g.ring * 0.62) - 1) * 2 + (p.x / r) * against * 0.25;
    if (r < BEAMS.hub + 40) this.pull(p, p.x * 2, p.y * 2, 1);
  }

  private tennis(world: World, g: Party, p: Player): void {
    for (const s of g.comets) {
      if (s.heat <= 0 || s.owner === p.pid) continue;
      const dx = p.x - s.x, dy = p.y - s.y, v2 = s.vx * s.vx + s.vy * s.vy || 1;
      const when = (dx * s.vx + dy * s.vy) / v2;
      if (when <= 0 || when > 0.55) continue;
      const mx = dx - s.vx * when, my = dy - s.vy * when, miss = hypot(mx, my);
      if (miss > TENNIS.r + SHIP.hull + 14) continue;
      const d = hypot(dx, dy) || 1;
      if (when < 0.24 && p.dashCharges >= 1 && this.rng.chance(0.15 + 0.6 * this.skill)) {
        this.mx = -dx / d;
        this.my = -dy / d;
        this.calm = 0;
        this.dash = true;
        return;
      }
      if (miss > 1) {
        this.mx = mx / miss;
        this.my = my / miss;
      } else {
        this.mx = -s.vy;
        this.my = s.vx;
      }
      return;
    }
    let ball = g.comets[0]!, near = Infinity;
    for (const s of g.comets) {
      const d = hypot(s.x - p.x, s.y - p.y) + (s.heat > 0 ? 260 : 0);
      if (d < near) {
        near = d;
        ball = s;
      }
    }
    const q = this.nearest(world, p);
    if (!q || ball.heat > 0) {
      this.inward(g, p, 0.5, 1.5);
      return;
    }
    const tx = q.x - ball.x, ty = q.y - ball.y, td = hypot(tx, ty) || 1;
    const bx = ball.x - p.x, by = ball.y - p.y, bd = hypot(bx, by) || 1;
    const aligned = (tx * bx + ty * by) / (td * bd);
    if (bd < REACH * 0.8 && aligned > 0.8 - 0.35 * this.nerve) {
      this.mx = bx;
      this.my = by;
      this.dash = true;
      return;
    }
    // Round to the far side of it first.
    this.pull(p, ball.x - (tx / td) * 62, ball.y - (ty / td) * 62, 1);
    if (aligned < 0 && bd < 70) {
      const side = bx * ty - by * tx >= 0 ? 1 : -1;
      this.mx += (-by / bd) * side;
      this.my += (bx / bd) * side;
    }
    this.inward(g, p, 0.85, 1);
  }
}

