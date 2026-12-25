import { cos, hypot, sin } from '../core/dmath';
import { TAU } from '../core/math';
import type { Rng } from '../core/rng';
import { LUNCH, LUNCHES, LUNCH_IDS } from './content/lunch';
import { RELIC_IDS } from './content/passives';
import { MAX_WEAPON_LEVEL } from './content/weapons';
import type { LunchBox, LunchId } from './types';
import { applyOffer } from './upgrades';
import type { PlayerState, World } from './world';

/**
 * Packed lunch. At launch a few boxes from the crew float round the ships: whoever flies into one has it for the whole
 * run, one each. What is packed comes from its own seeded stream, so the same seed always finds the same boxes.
 */
export class Lunches {
  boxes: LunchBox[] = [];
  /** Seconds since the boxes were put out. */
  t = 0;
  /** Everything eaten this run, in order. */
  readonly eaten: LunchId[] = [];
  private packed = false;

  constructor(private readonly rng: Rng, private readonly on: boolean) {}

  update(world: World, dt: number): void {
    if (!this.on) return;
    if (!this.packed) this.pack(world);
    if (this.boxes.length === 0) return;
    this.t += dt;
    if (this.t >= LUNCH.stay || world.boss) {
      this.clear(world);
      return;
    }
    if (this.t < LUNCH.ready) return;
    for (const p of world.players) {
      if (p.lunch || !world.isUp(p)) continue;
      const box = this.boxes.find((b) => hypot(b.x - p.x, b.y - p.y) <= LUNCH.radius + p.r);
      if (box) this.eat(world, p, box);
    }
    // One each.
    if (world.players.every((p) => p.lunch || !p.alive)) this.clear(world);
  }

  private clear(world: World): void {
    world.events.push({ t: 'lunchover', left: this.boxes });
    this.boxes = [];
  }

  private pack(world: World): void {
    this.packed = true;
    const c = world.teamCenter();
    const far = Math.min(LUNCH.far, Math.min(world.effHalfW(), world.effHalfH()) * LUNCH.side);
    const menu = this.rng.shuffle(LUNCH_IDS.filter((id) => !LUNCHES[id].relic || world.cfg.relicsEnabled)).slice(0, world.players.length + LUNCH.spare);
    // Left, above and right of a single ship, with the space below it free for whatever is written there. All the way round
    // a squad, but not as far down as the captains' own panels.
    this.boxes = menu.map((id, i) => {
      const a = TAU / 2 + (i / Math.max(4, menu.length)) * TAU;
      // Several captains start in a row, so the ring is as much wider as they are.
      const r = world.clearRadius(c.x, c.y, a, far + (world.players.length - 1) * LUNCH.squad);
      return { id, x: c.x + cos(a) * r, y: c.y + sin(a) * r * (sin(a) > 0 ? 0.5 : 1) };
    });
    world.events.push({ t: 'lunches', ids: menu });
  }

  private eat(world: World, p: PlayerState, box: LunchBox): void {
    const def = LUNCHES[box.id];
    this.boxes = this.boxes.filter((b) => b !== box);
    this.eaten.push(box.id);
    p.lunch = box.id;
    p.rerolls += def.rerolls ?? 0;
    p.jettisons += def.jettisons ?? 0;
    p.pendingCaches += def.caches ?? 0;
    const gun = p.build.weapons[0];
    if (gun && def.levels) gun.level = Math.min(MAX_WEAPON_LEVEL, gun.level + def.levels);
    if (def.relic) {
      const free = RELIC_IDS.filter((id) => !p.build.relics.includes(id));
      const id = free[this.rng.int(0, free.length - 1)];
      if (id) applyOffer(world, { kind: 'relic', id }, p.pid);
    }
    if (def.ult) p.ultCharge = Math.min(1, p.ultCharge + def.ult);
    if (def.mods) world.routes.pack(def.mods);
    world.refreshStats(p.pid);
    world.events.push({ t: 'lunch', id: box.id, x: box.x, y: box.y, pid: p.pid });
  }
}
