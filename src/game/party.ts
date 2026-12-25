import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU, clamp, damp } from '../core/math';
import type { Rng } from '../core/rng';
import { ASSIST } from './content/coop';
import { BEAMS, CROWN, CUSHION, PARTY, PARTY_GAMES, PARTY_SHIP as SHIP, POTATO, SHARDS, SHOVE, TENNIS, type PartyDef } from './content/party';
import type { ControlInput, PartyCue, PartyId, Player } from './types';
import type { World } from './world';

export interface Contender {
  /** Seconds in the crown, or shards aboard. */
  score: number;
  /** Hits left, where hits are counted. */
  pips: number;
  out: boolean;
  outAt: number;
  /** Seconds without a grip on the ship. */
  reel: number;
  /** Who hit them last, and when. */
  by: number;
  byAt: number;
  /** Captains this dash has already hit (bits). */
  struck: number;
  /** Sent out by this captain. */
  kos: number;
  /** Where on the rim they ride once they are out (an angle). */
  rim: number;
  /** Seconds before the next hit can cost shards. */
  mercy: number;
  /** Helping hand: what is left of a shove. */
  taken: number;
}

export interface PartyShard { x: number; y: number; vx: number; vy: number; worth: number; age: number; lock: number }
/** A sweeping beam. `warm`: 0..1, it only burns at 1. `side`: pilots it is behind (bits), to notice who slipped through. */
export interface PartyArm { a: number; dir: 1 | -1; warm: number }
/** Thrown by somebody who is out. It shoves, and that is all it does. */
export interface PartyCushion { x: number; y: number; vx: number; vy: number; by: number; t: number }
export interface PartyComet { x: number; y: number; vx: number; vy: number; owner: number; heat: number }

const NO_INPUT: ControlInput = { mx: 0, my: 0, dash: false };

/**
 * One round of a party game, in place of the storm: two to four captains on a ring that fits the screen, guns cold,
 * everybody in the same hull. Steering and dashing is all there is. It moves the captains itself and ends the round.
 */
export class Party {
  readonly def: PartyDef;
  phase: 'ready' | 'play' | 'over' = 'ready';
  /** Seconds in this phase. */
  t = 0;
  ring: number = PARTY.ring;
  readonly crew: Contender[];
  winners: number[] = [];
  /** The end has been enjoyed for long enough. */
  done = false;

  /** Hot Engine: who has it, how long until it goes, how long it had, and who just got rid of it. */
  readonly engine = { holder: -1, left: 0, fuse: 1, from: -1, passT: 0, knockT: 0, n: 0 };
  readonly crown = { x: 0, y: 0, vx: 0, vy: 0, holder: -1, lock: 0, tight: 0 };
  shards: PartyShard[] = [];
  arms: PartyArm[] = [];
  comets: PartyComet[] = [];
  cushions: PartyCushion[] = [];
  private dropT = 0;
  private goldT: number = SHARDS.gold;
  private warned = false;

  constructor(
    world: World,
    id: PartyId,
    private readonly rng: Rng,
  ) {
    this.def = PARTY_GAMES[id];
    const n = world.players.length;
    const turn = rng.next() * TAU;
    this.crew = world.players.map((p, i) => {
      const a = world.cfg.across ? ENDS[i]! : turn + (i / n) * TAU;
      p.x = cos(a) * PARTY.spots;
      p.y = sin(a) * PARTY.spots;
      p.facingX = -cos(a);
      p.facingY = -sin(a);
      p.ball = null;
      p.invuln = 0;
      p.dashCharges = p.stats.dashCharges = 1;
      p.stats.dashCooldown = SHIP.recharge;
      const { assist } = world.cfg.players[i]!;
      return { score: 0, pips: PARTY.pips + (assist ?? 0), out: false, outAt: 0, reel: 0, by: -1, byAt: -9, struck: 0, kos: 0, rim: 0, mercy: 0, taken: ASSIST[assist ?? 0]!.taken };
    });
    if (id === 'shards') for (let i = 0; i < SHARDS.start; i++) this.drop(1);
    if (id === 'dodge') {
      const count = n > 3 ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const a = turn + ((i + 0.5) / count) * TAU;
        this.comets.push({ x: cos(a) * 60, y: sin(a) * 60, vx: 0, vy: 0, owner: -1, heat: 0 });
      }
    }
  }

  get id(): PartyId {
    return this.def.id;
  }

  /** Seconds left, where the clock decides. */
  get left(): number {
    return Math.max(0, this.def.limit - (this.phase === 'play' ? this.t : this.phase === 'ready' ? 0 : this.def.limit));
  }

  /** How close it is, 0..1: the music follows this. */
  get heat(): number {
    if (this.phase !== 'play') return this.phase === 'over' ? 1 : 0.2;
    const n = this.crew.length;
    const gone = this.crew.filter((c) => c.out).length / Math.max(1, n - 1);
    const lead = this.id === 'crown' ? Math.max(...this.crew.map((c) => c.score)) / CROWN.goal : 0;
    const fuse = this.engine.holder >= 0 ? 1 - this.engine.left / this.engine.fuse : 0;
    return clamp(0.35 + 0.35 * Math.max(gone, lead, this.id === 'shards' ? this.t / this.def.limit : 0) + 0.3 * fuse + Math.min(0.3, this.t / 120), 0, 1);
  }

  update(world: World, dt: number, input: ControlInput | readonly ControlInput[]): void {
    this.t += dt;
    const inputs = Array.isArray(input) ? (input as readonly ControlInput[]) : [input as ControlInput];
    if (this.phase === 'ready') {
      const was = Math.ceil(PARTY.ready - this.t + dt - 1e-6), now = Math.ceil(PARTY.ready - this.t - 1e-6);
      if (now < was && now > 0) this.cue(world, 'count', 0, 0, -1, -1, now);
      for (const p of world.players) this.look(p, inputs[p.pid] ?? NO_INPUT);
      if (this.t >= PARTY.ready) {
        this.phase = 'play';
        this.t = 0;
        this.cue(world, 'count', 0, 0, -1, -1, 0);
        if (this.id === 'potato') this.light(world);
      }
      return;
    }
    for (const p of world.players) {
      if (p.alive) this.fly(world, p, inputs[p.pid] ?? NO_INPUT, dt);
      else this.heckle(world, p, inputs[p.pid] ?? NO_INPUT, dt);
    }
    this.contacts(world);
    this.pelt(world, dt);
    if (this.phase === 'over') {
      this.edge(world, false);
      if (this.t >= PARTY.outro) this.done = true;
      return;
    }
    switch (this.id) {
      case 'shove':
        this.ring = shrink(this.t, SHOVE.from, SHOVE.to, SHOVE.small);
        break;
      case 'potato':
        this.burnDown(world, dt);
        break;
      case 'crown':
        this.reign(world, dt);
        break;
      case 'shards':
        this.rain(world, dt);
        break;
      case 'beams':
        this.sweep(world, dt);
        break;
      case 'dodge':
        this.ring = shrink(this.t, TENNIS.from, TENNIS.to, TENNIS.small);
        this.rally(world, dt);
        break;
    }
    this.edge(world, this.id === 'shove');
    this.referee(world);
  }

  // ───────────────────────── flying ─────────────────────────

  private look(p: Player, input: ControlInput): void {
    const mag = hypot(input.mx, input.my);
    if (mag <= 0.15) return;
    p.facingX = input.mx / mag;
    p.facingY = input.my / mag;
  }

  private speedOf(p: Player): number {
    if (this.id === 'potato' && this.engine.holder === p.pid) return SHIP.speed * POTATO.speed;
    if (this.id === 'crown' && this.crown.holder === p.pid) return SHIP.speed * CROWN.speed;
    return SHIP.speed;
  }

  private fly(world: World, p: Player, input: ControlInput, dt: number): void {
    const c = this.crew[p.pid]!;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    p.dashBuffer = input.dash ? 0.15 : p.dashBuffer - dt;
    if (p.dashCharges < 1) {
      p.dashRecharge -= dt;
      if (p.dashRecharge <= 0) {
        p.dashCharges = 1;
        p.dashRecharge = 0;
      }
    }
    if (c.mercy > 0) c.mercy -= dt;
    if (c.reel > 0) {
      c.reel -= dt;
      // Spinning, and hardly steering.
      const s = sin(13 * dt), k = cos(13 * dt), fx = p.facingX;
      p.facingX = fx * k - p.facingY * s;
      p.facingY = fx * s + p.facingY * k;
      const drag = damp(SHIP.slide, dt), speed = this.speedOf(p) * 0.4;
      p.vx += (input.mx * speed - p.vx) * drag;
      p.vy += (input.my * speed - p.vy) * drag;
    } else {
      this.look(p, input);
      if (p.dashBuffer > 0 && p.dashT <= 0 && p.dashCharges >= 1) {
        p.dashDirX = p.facingX;
        p.dashDirY = p.facingY;
        p.dashT = SHIP.dashTime;
        p.dashCharges = 0;
        p.dashRecharge = SHIP.recharge;
        p.dashBuffer = 0;
        c.struck = 0;
        world.events.push({ t: 'dash', x: p.x, y: p.y, dx: p.dashDirX, dy: p.dashDirY, pid: p.pid });
      }
      if (p.dashT > 0) {
        p.vx = p.dashDirX * SHIP.dashSpeed;
        p.vy = p.dashDirY * SHIP.dashSpeed;
        p.dashT -= dt;
        if (p.dashT <= 0) {
          p.vx *= SHIP.glide;
          p.vy *= SHIP.glide;
          p.invuln = Math.max(p.invuln, SHIP.after);
        }
      } else {
        const speed = this.speedOf(p), k = damp(SHIP.grip, dt);
        p.vx += (input.mx * speed - p.vx) * k;
        p.vy += (input.my * speed - p.vy) * k;
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  /** Captains bounce off each other, and a dash sends the other one flying. */
  private contacts(world: World): void {
    const ps = world.players;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i]!, b = ps[j]!;
        if (!a.alive || !b.alive) continue;
        let dx = b.x - a.x, dy = b.y - a.y;
        const d = hypot(dx, dy), reach = SHIP.hull * 2;
        if (d >= reach) continue;
        if (d > 0.01) {
          dx /= d;
          dy /= d;
        } else {
          dx = 1;
          dy = 0;
        }
        const push = (reach - d) / 2;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        if (this.phase === 'play' && this.id === 'potato') this.handOver(world, a, b);
        const ad = a.dashT > 0, bd = b.dashT > 0;
        if (ad && bd) {
          const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
          this.throwBack(a, -dx, -dy, SHIP.shove * 0.8, b.pid, world.time);
          this.throwBack(b, dx, dy, SHIP.shove * 0.8, a.pid, world.time);
          this.cue(world, 'clash', x, y, b.pid, a.pid, 0);
          this.unseat(world, a, -dx, -dy);
          this.unseat(world, b, dx, dy);
        } else if (ad) this.ram(world, a, b, dx, dy);
        else if (bd) this.ram(world, b, a, -dx, -dy);
        else {
          // Bumper cars: what they closed with, they part with.
          const close = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
          if (close <= 0) continue;
          const kick = Math.max(close, 60) * 0.9;
          a.vx -= dx * kick;
          a.vy -= dy * kick;
          b.vx += dx * kick;
          b.vy += dy * kick;
          if (close > 90) this.cue(world, 'nudge', (a.x + b.x) / 2, (a.y + b.y) / 2, b.pid, a.pid, close);
        }
      }
    }
  }

  private ram(world: World, by: Player, to: Player, nx: number, ny: number): void {
    const c = this.crew[by.pid]!;
    if (c.struck & (1 << to.pid)) return;
    c.struck |= 1 << to.pid;
    let dx = by.dashDirX * 0.7 + nx * 0.3, dy = by.dashDirY * 0.7 + ny * 0.3;
    const d = hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    this.throwBack(to, dx, dy, SHIP.shove * this.crew[to.pid]!.taken, by.pid, world.time);
    // The one who hit stops where it hit.
    by.dashT = 0;
    by.vx = by.dashDirX * SHIP.dashSpeed * SHIP.recoil;
    by.vy = by.dashDirY * SHIP.dashSpeed * SHIP.recoil;
    by.invuln = Math.max(by.invuln, SHIP.after);
    this.cue(world, 'hit', to.x, to.y, to.pid, by.pid, 0);
    this.unseat(world, to, dx, dy);
  }

  private throwBack(p: Player, dx: number, dy: number, speed: number, by: number, now: number): void {
    const c = this.crew[p.pid]!;
    p.dashT = 0;
    p.vx = dx * speed;
    p.vy = dy * speed;
    c.reel = SHIP.reel;
    c.by = by;
    c.byAt = now;
  }

  /** What a hit costs, besides the ground. */
  private unseat(world: World, p: Player, dx: number, dy: number): void {
    if (this.phase !== 'play') return;
    if (this.id === 'crown' && this.crown.holder === p.pid) {
      const k = this.crown;
      if (k.tight > 0) return;
      k.holder = -1;
      k.lock = CROWN.lock;
      k.x = p.x;
      k.y = p.y;
      k.vx = dx * CROWN.pop + this.rng.range(-90, 90);
      k.vy = dy * CROWN.pop + this.rng.range(-90, 90);
      this.cue(world, 'loose', k.x, k.y, p.pid, this.crew[p.pid]!.by, 0);
    } else if (this.id === 'shards') this.spill(world, p);
  }

  /** The rim: a wall in most games, a long way down in one. */
  private edge(world: World, open: boolean): void {
    for (const p of world.players) {
      if (!p.alive) continue;
      const d = hypot(p.x, p.y);
      if (open) {
        if (d > this.ring + 6) this.knockOut(world, p, this.lastHit(p.pid, world.time));
        continue;
      }
      // After the round nobody falls off any more.
      const wall = this.id === 'shove' ? this.ring : this.ring - p.r;
      if (d > wall) bounce(p, p.x / d, p.y / d, wall, 0.7);
      if (this.id === 'beams' && d < BEAMS.hub + p.r) {
        const nx = d > 0.01 ? p.x / d : 1, ny = d > 0.01 ? p.y / d : 0;
        p.x = nx * (BEAMS.hub + p.r);
        p.y = ny * (BEAMS.hub + p.r);
        const v = p.vx * nx + p.vy * ny;
        if (v < 0) {
          p.vx -= nx * v;
          p.vy -= ny * v;
        }
      }
    }
  }

  /** Whose fault it was, if anybody's. */
  private lastHit(pid: number, now: number): number {
    const c = this.crew[pid]!;
    return now - c.byAt < 2.2 ? c.by : -1;
  }

  private knockOut(world: World, p: Player, by: number): void {
    const c = this.crew[p.pid]!;
    if (c.out) return;
    c.out = true;
    c.outAt = this.t;
    p.alive = false;
    p.dashT = 0;
    p.dashCharges = 0;
    p.dashRecharge = CUSHION.wait * 0.7;
    world.players[p.pid]!.stats.dashCooldown = CUSHION.wait;
    c.rim = atan2(p.y, p.x);
    if (by >= 0 && by !== p.pid) this.crew[by]!.kos++;
    this.cue(world, 'out', p.x, p.y, p.pid, by, this.crew.filter((q) => !q.out).length);
  }

  // ───────────────────────── out, but not gone ─────────────────────────

  private heckle(world: World, p: Player, input: ControlInput, dt: number): void {
    const c = this.crew[p.pid]!, R = Math.min(this.ring + 26, PARTY.ring + 8);
    const ox = cos(c.rim), oy = sin(c.rim), ride = (input.my * ox - input.mx * oy) * CUSHION.ride;
    c.rim += (ride / R) * dt;
    p.vx = -oy * ride;
    p.vy = ox * ride;
    p.x = cos(c.rim) * R;
    p.y = sin(c.rim) * R;
    // Whoever steers inwards aims there; otherwise it is thrown straight across.
    const mag = hypot(input.mx, input.my), aims = mag > 0.15 && input.mx * ox + input.my * oy < -0.1 * mag;
    p.facingX = aims ? input.mx / mag : -ox;
    p.facingY = aims ? input.my / mag : -oy;
    if (p.dashRecharge > 0) p.dashRecharge -= dt;
    else p.dashCharges = 1;
    p.dashBuffer = input.dash ? 0.15 : p.dashBuffer - dt;
    if (this.phase !== 'play' || p.dashBuffer <= 0 || p.dashCharges < 1) return;
    p.dashBuffer = 0;
    p.dashCharges = 0;
    p.dashRecharge = CUSHION.wait;
    this.cushions.push({ x: p.x, y: p.y, vx: p.facingX * CUSHION.speed, vy: p.facingY * CUSHION.speed, by: p.pid, t: 0 });
    this.cue(world, 'toss', p.x, p.y, p.pid, -1, 0);
  }

  private pelt(world: World, dt: number): void {
    for (const s of this.cushions) {
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (this.phase !== 'play') continue;
      for (const p of world.players) {
        if (!p.alive || hypot(p.x - s.x, p.y - s.y) > SHIP.hull + CUSHION.r) continue;
        s.t = CUSHION.life;
        if (p.dashT > 0 || p.invuln > 0) {
          this.cue(world, 'bat', s.x, s.y, p.pid, s.by, 0);
          break;
        }
        const c = this.crew[p.pid]!;
        this.throwBack(p, s.vx / CUSHION.speed, s.vy / CUSHION.speed, CUSHION.shove * c.taken, s.by, world.time);
        c.reel = CUSHION.reel;
        this.cue(world, 'thump', s.x, s.y, p.pid, s.by, 0);
        break;
      }
    }
    this.cushions = this.cushions.filter((s) => s.t < CUSHION.life && (s.t < 0.5 || hypot(s.x, s.y) < PARTY.ring + 40));
  }

  // ───────────────────────── Hot Engine ─────────────────────────

  private standing(world: World): Player[] {
    return world.players.filter((p) => p.alive);
  }

  private light(world: World): void {
    const e = this.engine, up = this.standing(world);
    if (up.length < 2) return;
    const [lo, hi] = POTATO.fuse;
    e.fuse = e.left = Math.max(5, this.rng.range(lo, hi) - POTATO.shorter * e.n);
    e.n++;
    e.holder = up[this.rng.int(0, up.length - 1)]!.pid;
    e.from = -1;
    e.passT = POTATO.back;
    e.knockT = 0;
    const p = world.players[e.holder]!;
    this.cue(world, 'pass', p.x, p.y, e.holder, -1, 0);
  }

  private handOver(world: World, a: Player, b: Player): void {
    const e = this.engine;
    const from = e.holder === a.pid ? a : e.holder === b.pid ? b : null;
    if (!from) return;
    const to = from === a ? b : a;
    if (to.pid === e.from && e.passT > 0) return;
    e.holder = to.pid;
    e.from = from.pid;
    e.passT = POTATO.back;
    const c = this.crew[to.pid]!;
    c.reel = Math.max(c.reel, POTATO.stun);
    c.by = from.pid;
    c.byAt = world.time;
    this.cue(world, 'pass', to.x, to.y, to.pid, from.pid, 0);
  }

  private burnDown(world: World, dt: number): void {
    const e = this.engine;
    if (e.passT > 0) e.passT -= dt;
    if (e.holder < 0) {
      e.left -= dt;
      if (e.left <= 0) this.light(world);
      return;
    }
    const p = world.players[e.holder]!;
    e.left -= dt;
    e.knockT -= dt;
    if (e.knockT <= 0) {
      e.knockT = clamp(e.left / 9, 0.1, 0.8);
      this.cue(world, 'tick', p.x, p.y, p.pid, -1, 1 - e.left / e.fuse);
    }
    if (e.left > 0) return;
    this.cue(world, 'boom', p.x, p.y, p.pid, e.from, 0);
    e.holder = -1;
    e.left = POTATO.pause;
    this.knockOut(world, p, this.lastHit(p.pid, world.time));
    for (const q of world.players) {
      const dx = q.x - p.x, dy = q.y - p.y, d = hypot(dx, dy) || 1;
      if (q.alive && d < POTATO.blast) this.throwBack(q, dx / d, dy / d, SHIP.shove * (1.1 - d / POTATO.blast), p.pid, -9);
    }
  }

  // ───────────────────────── Crown Duty ─────────────────────────

  private reign(world: World, dt: number): void {
    const k = this.crown;
    if (k.lock > 0) k.lock -= dt;
    if (k.holder >= 0) {
      const p = world.players[k.holder]!, c = this.crew[k.holder]!;
      if (k.tight > 0) k.tight -= dt;
      k.x = p.x;
      k.y = p.y;
      c.score += dt;
      if (!this.warned && c.score > CROWN.goal - 3) {
        this.warned = true;
        this.cue(world, 'last', p.x, p.y, p.pid, -1, CROWN.goal - c.score);
      }
      return;
    }
    const drag = damp(CROWN.drag, dt);
    k.vx -= k.vx * drag;
    k.vy -= k.vy * drag;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    const d = hypot(k.x, k.y), wall = this.ring - CROWN.r;
    if (d > wall) bounce(k, k.x / d, k.y / d, wall, 0.8);
    if (k.lock > 0) return;
    let best: Player | null = null, near = SHIP.hull + CROWN.r;
    for (const p of world.players) {
      const r = hypot(p.x - k.x, p.y - k.y);
      if (p.alive && this.crew[p.pid]!.reel <= 0 && r < near) {
        near = r;
        best = p;
      }
    }
    if (!best) return;
    k.holder = best.pid;
    k.tight = CROWN.tight;
    this.cue(world, 'crown', best.x, best.y, best.pid, -1, 0);
  }

  // ───────────────────────── Shard Rush ─────────────────────────

  private drop(worth: number): void {
    const a = this.rng.next() * TAU, r = Math.sqrt(this.rng.next()) * (PARTY.ring - 34);
    this.shards.push({ x: cos(a) * r, y: sin(a) * r, vx: 0, vy: 0, worth, age: 0, lock: 0 });
  }

  private rain(world: World, dt: number): void {
    const rush = this.left < SHARDS.rush;
    if (rush && !this.warned) {
      this.warned = true;
      this.cue(world, 'last', 0, 0, -1, -1, this.left);
    }
    this.dropT -= dt;
    this.goldT -= dt;
    if (this.dropT <= 0 && this.shards.length < SHARDS.max) {
      this.dropT = 1 / (SHARDS.rate * (rush ? 2 : 1));
      this.drop(1);
    }
    if (this.goldT <= 0) {
      this.goldT = SHARDS.gold;
      this.drop(SHARDS.goldWorth);
    }
    const drag = damp(4, dt);
    let gone = false;
    for (const s of this.shards) {
      s.age += dt;
      if (s.lock > 0) s.lock -= dt;
      s.vx -= s.vx * drag;
      s.vy -= s.vy * drag;
      let best: Player | null = null, near: number = SHARDS.pull;
      if (s.lock <= 0) for (const p of world.players) {
        const d = hypot(p.x - s.x, p.y - s.y);
        if (d < near && this.crew[p.pid]!.reel <= 0) {
          near = d;
          best = p;
        }
      }
      if (best) {
        const pull = 9 * dt;
        s.x += (best.x - s.x) * pull;
        s.y += (best.y - s.y) * pull;
        if (near < SHIP.hull + SHARDS.r) {
          this.crew[best.pid]!.score += s.worth;
          this.cue(world, 'grab', s.x, s.y, best.pid, -1, s.worth);
          s.worth = 0;
          gone = true;
          continue;
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const d = hypot(s.x, s.y), wall = this.ring - SHARDS.r;
      if (d > wall) bounce(s, s.x / d, s.y / d, wall, 0.7);
    }
    if (gone) this.shards = this.shards.filter((s) => s.worth > 0);
  }

  private spill(world: World, p: Player): void {
    const c = this.crew[p.pid]!;
    const n = Math.min(c.score, clamp(Math.ceil(c.score * SHARDS.spill * c.taken), SHARDS.least, SHARDS.most));
    if (n <= 0 || c.mercy > 0) return;
    c.mercy = SHARDS.mercy;
    c.score -= n;
    const turn = this.rng.next() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU, v = this.rng.range(180, 420);
      this.shards.push({ x: p.x, y: p.y, vx: cos(a) * v, vy: sin(a) * v, worth: 1, age: 0, lock: SHARDS.lock });
    }
    this.cue(world, 'spill', p.x, p.y, p.pid, c.by, n);
  }

  // ───────────────────────── Lighthouse ─────────────────────────

  /** Radians per second, by now. */
  get spin(): number {
    return Math.min(BEAMS.fast, BEAMS.slow + BEAMS.up * this.t);
  }

  private sweep(world: World, dt: number): void {
    const next = this.arms.length;
    if (next < BEAMS.at.length && this.t >= BEAMS.at[next]!) {
      // Pairs that turn together stand opposite each other.
      const pair = this.arms[next - 2];
      const a = pair ? pair.a + Math.PI : this.emptiest(world);
      this.arms.push({ a, dir: next % 2 ? -1 : 1, warm: 0 });
      this.cue(world, 'arm', 0, 0, -1, -1, next + 1);
    }
    const step = this.spin * dt;
    for (const arm of this.arms) {
      if (arm.warm < 1) {
        arm.warm = Math.min(1, arm.warm + dt / BEAMS.warm);
        continue;
      }
      arm.a += arm.dir * step;
      const cx = cos(arm.a), cy = sin(arm.a);
      for (const p of world.players) {
        if (!p.alive || p.x * cx + p.y * cy <= 0) continue;
        const off = p.y * cx - p.x * cy;
        if (Math.abs(off) > BEAMS.half + BEAMS.ship) continue;
        const c = this.crew[p.pid]!;
        if (p.dashT > 0 || p.invuln > 0) {
          if (p.dashT > 0 && !(c.struck & 16)) {
            c.struck |= 16;
            this.cue(world, 'slip', p.x, p.y, p.pid, -1, 0);
          }
          continue;
        }
        this.burn(world, p, 'burn', -1, -cy * arm.dir, cx * arm.dir);
      }
    }
  }

  /** The middle of the widest gap between captains, so that no beam switches on over somebody. */
  private emptiest(world: World): number {
    let best = 0, room = -1;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, cx = cos(a), cy = sin(a);
      let near = Infinity;
      for (const p of world.players) if (p.alive) near = Math.min(near, p.x * cx + p.y * cy > 0 ? Math.abs(p.y * cx - p.x * cy) : hypot(p.x, p.y));
      if (near > room) {
        room = near;
        best = a;
      }
    }
    return best;
  }

  private burn(world: World, p: Player, cue: 'burn' | 'splat', by: number, dx: number, dy: number): void {
    const c = this.crew[p.pid]!;
    c.pips--;
    p.hurtT = 0.3;
    this.throwBack(p, dx, dy, TENNIS.knock * c.taken, by, world.time);
    p.invuln = PARTY.burnt;
    this.cue(world, cue, p.x, p.y, p.pid, by, c.pips);
    if (c.pips <= 0) this.knockOut(world, p, by);
  }

  // ───────────────────────── Comet Tennis ─────────────────────────

  private rally(world: World, dt: number): void {
    for (const s of this.comets) {
      if (s.heat > 0) {
        s.heat -= dt;
        if (s.heat <= 0) s.owner = -1;
      } else {
        const v = hypot(s.vx, s.vy);
        const k = damp(v > TENNIS.calm ? 2.2 : 0.8, dt);
        const to = v > 1 ? TENNIS.calm / v : 0;
        s.vx += (s.vx * to - s.vx) * k;
        s.vy += (s.vy * to - s.vy) * k;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const d = hypot(s.x, s.y), wall = this.ring - TENNIS.r;
      if (d > wall) bounce(s, s.x / d, s.y / d, wall, TENNIS.wall);
      for (const p of world.players) {
        if (!p.alive) continue;
        const dx = s.x - p.x, dy = s.y - p.y, r = hypot(dx, dy) || 1;
        if (r > TENNIS.r + SHIP.hull) continue;
        if (p.dashT > 0) {
          if (s.owner === p.pid && s.heat > TENNIS.hot - 0.25) continue;
          this.serve(world, p, s);
        } else if (s.heat > 0 && s.owner !== p.pid) {
          if (p.invuln > 0) continue;
          const v = hypot(s.vx, s.vy) || 1;
          this.burn(world, p, 'splat', s.owner, s.vx / v, s.vy / v);
          s.vx *= -0.25;
          s.vy *= -0.25;
          s.heat = 0;
          s.owner = -1;
        } else if (s.heat <= 0) {
          // Nudged along, like a ball at your feet.
          s.x = p.x + (dx / r) * (TENNIS.r + SHIP.hull);
          s.y = p.y + (dy / r) * (TENNIS.r + SHIP.hull);
          const along = Math.max(0, (p.vx * dx + p.vy * dy) / r);
          s.vx = s.vx * 0.6 + (dx / r) * along * 0.9;
          s.vy = s.vy * 0.6 + (dy / r) * along * 0.9;
        }
      }
    }
    // Two comets never sit on top of each other.
    for (let i = 0; i < this.comets.length; i++) for (let j = i + 1; j < this.comets.length; j++) {
      const a = this.comets[i]!, b = this.comets[j]!, dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy) || 1;
      if (d >= TENNIS.r * 2) continue;
      const push = (TENNIS.r * 2 - d) / 2;
      a.x -= (dx / d) * push;
      a.y -= (dy / d) * push;
      b.x += (dx / d) * push;
      b.y += (dy / d) * push;
    }
  }

  private serve(world: World, p: Player, s: PartyComet): void {
    const back = s.heat > 0 && s.owner >= 0 && s.owner !== p.pid;
    let dx = p.dashDirX, dy = p.dashDirY;
    // Straight at whoever is roughly ahead: a comet is thrown with a whole ship, not with a mouse.
    let best = 1 - TENNIS.cone * TENNIS.cone * 0.5;
    for (const q of world.players) {
      if (!q.alive || q === p) continue;
      const qx = q.x - s.x, qy = q.y - s.y, d = hypot(qx, qy) || 1;
      const dot = (qx / d) * p.dashDirX + (qy / d) * p.dashDirY;
      if (dot > best) {
        best = dot;
        dx = qx / d;
        dy = qy / d;
      }
    }
    const v = back ? Math.min(TENNIS.fast, Math.max(TENNIS.launch, hypot(s.vx, s.vy) * TENNIS.back)) : TENNIS.launch;
    s.vx = dx * v;
    s.vy = dy * v;
    s.x += dx * 12;
    s.y += dy * 12;
    s.owner = p.pid;
    s.heat = TENNIS.hot;
    p.dashT = 0;
    p.vx = p.dashDirX * SHIP.dashSpeed * SHIP.recoil;
    p.vy = p.dashDirY * SHIP.dashSpeed * SHIP.recoil;
    p.invuln = Math.max(p.invuln, 0.2);
    this.cue(world, back ? 'return' : 'launch', s.x, s.y, p.pid, -1, v);
  }

  // ───────────────────────── the end ─────────────────────────

  private referee(world: World): void {
    const time = this.t >= this.def.limit;
    if (this.def.last) {
      const up = this.crew.filter((c) => !c.out).length;
      if (up > 1 && !time) return;
      if (up > 0) {
        // Out of time: whoever has the most left.
        const most = Math.max(...this.crew.map((c) => (c.out ? -1 : c.pips)));
        this.end(world, (c) => !c.out && c.pips === most);
      } else {
        const last = Math.max(...this.crew.map((c) => c.outAt));
        this.end(world, (c) => c.outAt === last);
      }
      return;
    }
    const top = Math.max(...this.crew.map((c) => c.score));
    if (time || (this.id === 'crown' && top >= CROWN.goal)) this.end(world, (c) => c.score === top);
  }

  private end(world: World, won: (c: Contender) => boolean): void {
    this.phase = 'over';
    this.t = 0;
    this.winners = this.crew.flatMap((c, i) => (won(c) ? [i] : []));
    this.engine.holder = -1;
    for (const pid of this.winners) {
      const p = world.players[pid]!;
      this.cue(world, 'win', p.x, p.y, pid, -1, this.winners.length);
    }
  }

  private cue(world: World, e: PartyCue, x: number, y: number, pid: number, by: number, n: number): void {
    world.events.push({ t: 'party', e, x, y, pid, by, n });
  }
}

/** Face to face: bottom and top for the two at the screen, the sides for the crew. */
const ENDS = [TAU / 4, -TAU / 4, 0, TAU / 2];

const shrink = (t: number, from: number, to: number, small: number): number => PARTY.ring + (small - PARTY.ring) * clamp((t - from) / (to - from), 0, 1);

/** Back inside a round wall, with `keep` of the speed it hit it with. */
function bounce(o: { x: number; y: number; vx: number; vy: number }, nx: number, ny: number, wall: number, keep: number): void {
  o.x = nx * wall;
  o.y = ny * wall;
  const v = o.vx * nx + o.vy * ny;
  if (v <= 0) return;
  o.vx -= nx * v * (1 + keep);
  o.vy -= ny * v * (1 + keep);
}
