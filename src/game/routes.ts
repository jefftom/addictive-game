import { atan2, cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { GATEWAY, OPEN_SPACE, ROUTES, ROUTE_IDS, type RouteMods } from './content/routes';
import { MODULES } from './content/modules';
import { METEOR } from './content/signals';
import type { PlayerState } from './world';
import type { ModuleId, RouteGate, RouteId } from './types';
import type { World } from './world';

/** Both sets of rules at once. */
function together(a: Readonly<RouteMods>, b: Partial<RouteMods>): Readonly<RouteMods> {
  const out = { ...a };
  for (const k of Object.keys(b) as (keyof RouteMods)[]) out[k] = k === 'rocks' ? Math.max(a[k], b[k]!) : a[k] * b[k]!;
  return out;
}

/**
 * The way on. When a captain falls two gates open; flying through one sets the rules until the next captain
 * falls, and flying on changes nothing. Gates come from their own seeded stream.
 */
export class Routes {
  gates: RouteGate[] = [];
  /** Seconds since the gates opened. */
  t = 0;
  active: RouteId | null = null;
  /** Every route flown this run, in order. */
  readonly flown: RouteId[] = [];
  private wait = 0;
  private rockT = 0;
  private bag: RouteId[] = [];
  /** The rules off and on each route, with the fitted modules worked in. */
  private open: Readonly<RouteMods>;
  private rules: Record<RouteId, Readonly<RouteMods>>;

  constructor(private readonly rng: Rng, private readonly on: boolean, modules: readonly ModuleId[] = []) {
    const extra = modules.flatMap((id) => MODULES[id].mods ?? []);
    const fit = (own: Readonly<RouteMods>): Readonly<RouteMods> => extra.reduce(together, own);
    this.open = fit(OPEN_SPACE);
    this.rules = Object.fromEntries(ROUTE_IDS.map((id) => [id, fit(ROUTES[id].mods)])) as Record<RouteId, Readonly<RouteMods>>;
  }

  get mods(): Readonly<RouteMods> {
    return this.active ? this.rules[this.active] : this.open;
  }

  /** Something that goes for the whole run, on every route and off them. */
  pack(mods: Partial<RouteMods>): void {
    this.open = together(this.open, mods);
    this.rules = Object.fromEntries(ROUTE_IDS.map((id) => [id, together(this.rules[id], mods)])) as Record<RouteId, Readonly<RouteMods>>;
  }

  /** The last captain in the sky is gone: its road ends here. */
  captainDown(): void {
    if (!this.on) return;
    this.active = null;
    this.wait = GATEWAY.delay;
  }

  update(world: World, dt: number): void {
    if (world.boss) {
      this.gates = [];
      this.wait = 0;
    }
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.openGates(world);
    }
    if (this.gates.length > 0) this.watch(world, dt);
    if (this.mods.rocks > 0) this.rocks(world, dt);
  }

  private openGates(world: World): void {
    const c = world.teamCenter();
    const v = world.teamVelocity();
    // Left and right on a wide view, upper right and lower left on a tall one: both in sight, clear of the thumbs.
    const hw = world.effHalfW();
    const hh = world.effHalfH();
    const tall = hh > hw;
    const cx = c.x + v.x * 0.4;
    const cy = c.y + v.y * 0.4;
    const reach = Math.min(GATEWAY.far, (tall ? hh : hw) * GATEWAY.side);
    this.t = 0;
    this.gates = [0, 1].map((i) => {
      const a = (tall ? -1.15 : 0) + i * Math.PI;
      const r = world.clearRadius(cx, cy, a, reach);
      return { id: this.draw(), x: cx + cos(a) * r, y: cy + sin(a) * r };
    });
    world.events.push({ t: 'routes', ids: this.gates.map((g) => g.id) });
  }

  /** Shuffled bag: all eight come by before any repeats, and a pair is never twice the same. */
  private draw(): RouteId {
    if (this.bag.length === 0) this.bag = this.rng.shuffle([...ROUTE_IDS]);
    return this.bag.pop()!;
  }

  private watch(world: World, dt: number): void {
    this.t += dt;
    if (this.t >= GATEWAY.stay) {
      this.gates = [];
      return;
    }
    if (this.t < GATEWAY.ready) return;
    for (const p of world.players) {
      if (!world.isUp(p)) continue;
      const g = this.gates.find((o) => hypot(o.x - p.x, o.y - p.y) <= GATEWAY.radius + p.r);
      if (g) {
        this.take(world, p, g);
        return;
      }
    }
  }

  private take(world: World, p: PlayerState, g: RouteGate): void {
    this.gates = [];
    this.active = g.id;
    this.rockT = 2;
    this.flown.push(g.id);
    world.slipstream(p, GATEWAY.boost);
    // The jump shoves the crowd back: choosing is never a trap.
    world.addRing(g.x, g.y, 380, 0.5, 40, 620, false, ROUTES[g.id].color, 0, p.pid);
    world.events.push({ t: 'route', id: g.id, x: g.x, y: g.y, pid: p.pid });
  }

  private rocks(world: World, dt: number): void {
    // A Meteor Shower brings its own.
    if (world.signals.active?.id === 'meteors') return;
    this.rockT -= dt;
    if (this.rockT > 0) return;
    this.rockT += this.mods.rocks;
    const up = world.players.filter((p) => world.isUp(p));
    const p = up[Math.floor(this.rng.next() * up.length)];
    if (!p) return;
    // Ahead of the pilot more often than behind: rocks are there to be steered round.
    const a = hypot(p.vx, p.vy) > 40 ? atan2(p.vy, p.vx) + this.rng.range(-1.2, 1.2) : this.rng.next() * TAU;
    const d = this.rng.range(60, 340);
    world.addHazard({
      kind: 'meteor', x: p.x + p.vx * 0.5 + cos(a) * d, y: p.y + p.vy * 0.5 + sin(a) * d,
      r: METEOR.radius, fuse: METEOR.fuse, hurt: METEOR.hurt, damage: METEOR.damage * world.director.hpMult(world.time), owner: p.pid,
    });
  }
}
