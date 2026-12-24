import { describe, expect, it } from 'vitest';
import { GATEWAY, OPEN_SPACE, ROUTES, ROUTE_IDS } from '../src/game/content/routes';
import { makeRunConfig, makeTrialConfig, type RunConfigInput } from '../src/game/runconfig';
import type { ControlInput, Enemy, GameEvent, RouteId } from '../src/game/types';
import { chargeUlt } from '../src/game/ultimates';
import { World } from '../src/game/world';
import { ACHIEVEMENTS } from '../src/meta/achievements';
import { GUIDE, guideFinds } from '../src/meta/guide';
import { defaultSave } from '../src/meta/save';

const DT = 1 / 60;
const still: ControlInput = { mx: 0, my: 0, dash: false };

function fly(cfg: Partial<RunConfigInput> = {}): World {
  const w = new World(makeRunConfig({ seed: 7, ...cfg }));
  for (const p of w.players) {
    p.build.weapons = [];
    p.stats.maxHp = p.hp = 9000;
  }
  return w;
}

function run(w: World, seconds: number, clear = true): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (clear) for (const e of w.enemies) if (!e.boss) e.dead = true;
    w.update(DT, still);
    out.push(...w.events);
    w.events.length = 0;
  }
  return out;
}

function fell(w: World): void {
  const e = w.spawnEnemy('warden', 500, 0)!;
  w.killEnemy(e);
}

/** Puts a run on a route without the trip. */
function on(id: RouteId | null, cfg?: Partial<RunConfigInput>): World {
  const w = fly(cfg);
  w.routes.active = id;
  return w;
}

describe('routes', () => {
  it('two different gates open a moment after a captain falls, in view and clear of the pilot', () => {
    const w = fly();
    expect(run(w, 1).some((e) => e.t === 'routes')).toBe(false);
    fell(w);
    expect(run(w, GATEWAY.delay - 0.2).some((e) => e.t === 'routes')).toBe(false);
    const opened = run(w, 0.4).find((e) => e.t === 'routes');
    expect(opened?.t === 'routes' && new Set(opened.ids).size).toBe(2);
    const p = w.players[0]!;
    for (const g of w.routes.gates) {
      expect(Math.hypot(g.x - p.x, g.y - p.y)).toBeGreaterThan(GATEWAY.radius + 100);
      expect(Math.abs(g.x - p.x)).toBeLessThan(w.viewHalfW - GATEWAY.radius);
      expect(Math.abs(g.y - p.y)).toBeLessThan(w.viewHalfH - GATEWAY.radius);
    }
  });

  it('a phone gets them one above the other, not side by side', () => {
    const w = fly();
    [w.viewHalfW, w.viewHalfH] = [300, 640];
    fell(w);
    run(w, GATEWAY.delay + 0.2);
    const [a, b] = w.routes.gates;
    expect(a!.y).toBeLessThan(0);
    expect(b!.y).toBeGreaterThan(0);
    for (const g of w.routes.gates) expect(Math.abs(g.x)).toBeLessThan(300 - GATEWAY.radius);
  });

  it('flying through one sets its rules until the next captain falls', () => {
    const w = fly();
    fell(w);
    run(w, GATEWAY.delay + GATEWAY.ready + 0.2);
    const g = w.routes.gates[1]!;
    w.players[0]!.x = g.x;
    w.players[0]!.y = g.y;
    expect(run(w, 0.1)).toContainEqual(expect.objectContaining({ t: 'route', id: g.id, pid: 0 }));
    expect(w.routes.gates).toHaveLength(0);
    expect(w.routes.mods).toBe(ROUTES[g.id].mods);
    run(w, 5);
    expect(w.routes.active).toBe(g.id);
    fell(w);
    expect(w.routes.mods).toBe(OPEN_SPACE);
    run(w, GATEWAY.delay + 0.2);
    const next = w.routes.gates.map((x) => x.id);
    expect(next).toHaveLength(2);
    expect(next).not.toContain(g.id);
    expect(w.routes.flown).toEqual([g.id]);
  });

  it('flying on changes nothing: the gates close by themselves, or when the next captain arrives', () => {
    const w = fly();
    fell(w);
    run(w, GATEWAY.delay + GATEWAY.stay + 0.2);
    expect(w.routes.gates).toHaveLength(0);
    expect(w.routes.active).toBeNull();
    fell(w);
    run(w, GATEWAY.delay + 0.5);
    expect(w.routes.gates).toHaveLength(2);
    w.spawnEnemy('hydra', 500, 0);
    run(w, 0.1);
    expect(w.routes.gates).toHaveLength(0);
  });

  it('two captains at once: only the last one opens the way', () => {
    const w = fly();
    const other = w.spawnEnemy('hydra', -500, 0)!;
    fell(w);
    run(w, GATEWAY.delay + 0.5);
    expect(w.routes.gates).toHaveLength(0);
    w.killEnemy(other);
    run(w, GATEWAY.delay + 0.2);
    expect(w.routes.gates).toHaveLength(2);
  });

  it('stays out of the Daily and of trials, where everyone meets the same storm', () => {
    const daily = fly({ daily: 'glass' });
    fell(daily);
    run(daily, GATEWAY.delay + 1);
    expect(daily.routes.gates).toHaveLength(0);
    expect(makeTrialConfig('duel').routes).toBe(false);
  });

  it('a squad flies one route: the first pilot through decides', () => {
    const w = fly({ players: [{ ship: 'spark' }, { ship: 'spark' }] });
    fell(w);
    run(w, GATEWAY.delay + GATEWAY.ready + 0.2);
    const g = w.routes.gates[0]!;
    w.players[1]!.x = g.x;
    w.players[1]!.y = g.y;
    expect(run(w, 0.1)).toContainEqual(expect.objectContaining({ t: 'route', id: g.id, pid: 1 }));
  });

  it('no signal calls while the gates are open, nor the moment one is flown', () => {
    const w = fly();
    w.time = 100;
    fell(w);
    const ev = run(w, GATEWAY.delay + GATEWAY.stay);
    const open = ev.findIndex((e) => e.t === 'routes');
    expect(open).toBeGreaterThanOrEqual(0);
    expect(ev.slice(open).some((e) => e.t === 'signal')).toBe(false);
  });

  it('every route both pays and costs, and changes nothing it does not mention', () => {
    for (const id of ROUTE_IDS) {
      const { mods, pay, price } = ROUTES[id];
      const changed = Object.keys(mods).filter((k) => mods[k as keyof typeof mods] !== OPEN_SPACE[k as keyof typeof mods]);
      expect(changed.length, id).toBeGreaterThanOrEqual(1);
      expect(changed.length, id).toBeLessThanOrEqual(2);
      expect(pay.length, id).toBeLessThanOrEqual(32);
      expect(price.length, id).toBeLessThanOrEqual(32);
    }
  });

  it('the rules do what the gate says', () => {
    const foe = (id: RouteId | null): Enemy => on(id).spawnEnemy('drifter', 300, 0)!;
    expect(foe('yard').hp / foe(null).hp).toBeCloseTo(1.25);
    expect(foe('tailwind').speed / foe(null).speed).toBeCloseTo(1.15);
    expect(on('tailwind').moveSpeed() / on(null).moveSpeed()).toBeCloseTo(1.25);
    expect(on('thinice').rollDamage(100)[0] / on(null).rollDamage(100)[0]).toBeCloseTo(1.4);

    const hurt = (id: RouteId | null): number => {
      const w = on(id);
      const p = w.players[0]!;
      p.invuln = 0;
      p.stats.armor = 0;
      w.hurtPlayer(20, 50, 0);
      return 9000 - p.hp;
    };
    expect(hurt('thinice') / hurt(null)).toBeCloseTo(1.4);

    const shot = (id: RouteId | null): number => {
      const w = on(id);
      w.fireBullet(0, 0, 0, 100, 5);
      return w.bullets[0]!.vx;
    };
    expect(shot('livewire') / shot(null)).toBeCloseTo(1.4);

    const charge = (id: RouteId | null): number => {
      const w = on(id);
      chargeUlt(w, w.players[0]!, 1);
      return w.players[0]!.ultCharge;
    };
    expect(charge('livewire') / charge(null)).toBeCloseTo(1.6);

    const points = (id: RouteId | null): number => {
      const w = on(id);
      w.killEnemy(w.spawnEnemy('brute', 300, 0)!);
      return w.score;
    };
    expect(points('rush') / points(null)).toBeCloseTo(1.6, 1);
    expect(points('quiet') / points(null)).toBeCloseTo(0.6, 1);

    const shards = (id: RouteId | null): number => {
      const w = on(id);
      w.addXp(2);
      return w.xp;
    };
    expect(shards('rubble') / shards(null)).toBeCloseTo(1.4);
  });

  it('Rush Hour is crowded, Quiet Lane is not, and the Officers’ Mess sends twice the elites', () => {
    const count = (id: RouteId | null, elite: boolean): number => {
      const w = on(id);
      w.time = 60;
      // Only the director's own spawns count.
      w.signals.update = () => {};
      let n = 0;
      const seen = new Set<number>();
      for (let i = 0; i < 110 * 60; i++) {
        w.update(DT, still);
        w.events.length = 0;
        w.routes.active = id;
        for (const e of w.enemies) {
          if (!seen.has(e.id) && (!elite || e.elite)) n++;
          seen.add(e.id);
          e.dead = true;
        }
      }
      return n;
    };
    const base = count(null, false);
    expect(count('rush', false)).toBeGreaterThan(base * 1.15);
    expect(count('quiet', false)).toBeLessThan(base * 0.85);
    expect(count('mess', true)).toBeGreaterThanOrEqual(2 * count(null, true) - 1);
  });

  it('rocks fall in the Rubble Belt and hurt whoever stands under one', () => {
    const w = on('rubble');
    let rocks = 0;
    for (let i = 0; i < 20 * 60; i++) {
      for (const e of w.enemies) e.dead = true;
      const before = w.hazards.length;
      w.update(DT, still);
      if (w.hazards.length > before) rocks++;
      w.routes.active = 'rubble';
    }
    expect(rocks).toBeGreaterThanOrEqual(13);
    expect(rocks).toBeLessThanOrEqual(16);
  });

  it('the Field Guide lists every route flown, and all eight earn an achievement', () => {
    const w = fly();
    w.routes.flown.push('yard', 'quiet');
    expect(guideFinds(w)).toMatchObject({ 'route:yard': 1, 'route:quiet': 1 });
    expect(GUIDE.filter((g) => g.group === 'route')).toHaveLength(ROUTE_IDS.length);
    const save = defaultSave();
    const def = ACHIEVEMENTS.find((a) => a.id === 'routes8')!;
    for (const id of ROUTE_IDS) {
      expect(def.check(save, null)).toBe(false);
      save.guide.seen[`route:${id}`] = 1;
    }
    expect(def.check(save, null)).toBe(true);
  });
});
