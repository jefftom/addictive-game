import { hypot } from '../core/dmath';
import { clamp } from '../core/math';
import { TAG } from './content/ults';
import { inReach, strike } from './ultimates';
import type { PlayerState, World } from './world';

/**
 * Two captains who fire their ultimates together are tied by a burning rope for a few seconds: it cuts what it is
 * swung through and swallows shots, and lets go with a blast between them. A third and fourth captain can join,
 * and from three on the rope closes into a ring. Solo runs never get here.
 */
export class TagTeam {
  /** Pids on the rope, in the order they joined; empty when nothing is up. */
  members: number[] = [];
  t = 0;
  /** Aliens destroyed since it went up. */
  kills = 0;
  private tick = 0;
  private turn = 0;

  /** Somebody fired a moment ago and is still waiting for company. */
  calling(world: World, but: number): PlayerState | null {
    for (const q of world.players) if (q.pid !== but && world.isUp(q) && world.time - q.ultAt <= TAG.window) return q;
    return null;
  }

  /** Called as a pilot fires. */
  fired(world: World, p: PlayerState): void {
    const q = this.calling(world, p.pid);
    p.ultAt = world.time;
    if (!q) return;
    if (this.t <= 0) {
      this.members = [];
      this.kills = 0;
      this.tick = 0;
    }
    for (const one of [q, p]) {
      if (this.members.includes(one.pid)) continue;
      this.members.push(one.pid);
      one.run.tags++;
    }
    this.t = TAG.duration;
    for (const pid of this.members) world.players[pid]!.invuln = Math.max(world.players[pid]!.invuln, TAG.invuln);
    world.events.push({ t: 'tagteam', pids: [...this.members] });
  }

  /** Pairs of pilots with rope between them. */
  ropes(): [number, number][] {
    const m = this.members;
    const out: [number, number][] = [];
    if (this.t <= 0) return out;
    for (let i = 1; i < m.length; i++) out.push([m[i - 1]!, m[i]!]);
    if (m.length > 2) out.push([m[m.length - 1]!, m[0]!]);
    return out;
  }

  update(world: World, dt: number): void {
    if (this.t <= 0) return;
    this.members = this.members.filter((pid) => world.isUp(world.players[pid]!));
    if (this.members.length < 2) {
      this.t = 0;
      world.events.push({ t: 'tagend', x: 0, y: 0, r: 0, kills: this.kills });
      this.members = [];
      return;
    }
    for (const [i, j] of this.ropes()) {
      const a = world.players[i]!;
      const b = world.players[j]!;
      for (const s of world.bullets) if (!s.dead && gap(a, b, s.x, s.y) < TAG.reach + s.r) s.dead = true;
      this.haul(world, a, b, dt);
    }
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick += TAG.every;
      this.turn++;
      const struck = new Set<number>();
      for (const [i, j] of this.ropes()) {
        const a = world.players[i]!;
        const b = world.players[j]!;
        const half = hypot(b.x - a.x, b.y - a.y) / 2;
        for (const e of inReach(world, (a.x + b.x) / 2, (a.y + b.y) / 2, half + TAG.reach)) {
          if (struck.has(e.id) || gap(a, b, e.x, e.y) > TAG.reach + e.r) continue;
          struck.add(e.id);
          this.hit(world, this.turn % 2 ? a : b, e, TAG.damage, 0, 0, 0);
        }
      }
    }
    this.t -= dt;
    if (this.t > 0) return;
    // Lets go: a blast in the middle of everybody who held on.
    const team = this.members.map((pid) => world.players[pid]!);
    const x = team.reduce((s, p) => s + p.x, 0) / team.length;
    const y = team.reduce((s, p) => s + p.y, 0) / team.length;
    const r = TAG.blast + TAG.blastEach * team.length;
    for (const e of inReach(world, x, y, r)) {
      const d = hypot(e.x - x, e.y - y) || 1;
      this.hit(world, team[e.id % team.length]!, e, TAG.blastDamage, (e.x - x) / d, (e.y - y) / d, 520);
    }
    for (const s of world.bullets) if (hypot(s.x - x, s.y - y) < r) s.dead = true;
    world.events.push({ t: 'tagend', x, y, r, kills: this.kills });
    this.members = [];
  }

  private haul(world: World, a: PlayerState, b: PlayerState, dt: number): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy || 1;
    for (const e of world.enemies) {
      if (e.dead || e.boss) continue;
      const k = ((e.x - a.x) * dx + (e.y - a.y) * dy) / len;
      if (k < 0.2 || k > 0.8) continue;
      const ox = a.x + dx * k - e.x;
      const oy = a.y + dy * k - e.y;
      const d = hypot(ox, oy);
      if (d > TAG.haul || d < 4) continue;
      const step = Math.min(d, (TAG.pull * dt) / Math.sqrt(clamp(e.mass, 0.6, 6)));
      e.x += (ox / d) * step;
      e.y += (oy / d) * step;
    }
  }

  private hit(world: World, by: PlayerState, e: Parameters<typeof strike>[2], base: number, dx: number, dy: number, knock: number): void {
    strike(world, by, e, base, dx, dy, knock);
    if (e.dead) this.kills++;
  }
}

/** Distance from a point to the rope between two ships. */
function gap(a: PlayerState, b: PlayerState, x: number, y: number): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return hypot(x - a.x - dx * k, y - a.y - dy * k);
}
