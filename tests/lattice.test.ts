import { describe, expect, it } from 'vitest';
import { BOSS_SCHEDULE, ENEMIES, SPAWNABLE } from '../src/game/content/enemies';
import { Director } from '../src/game/director';
import { beamsOf } from '../src/game/enemyai';
import { makeRunConfig, UNDERSTUDY_RANK } from '../src/game/runconfig';
import { NEEDLER, PARASOL, POPPER, TETHER } from '../src/game/specialists';
import type { Enemy, EnemyKind } from '../src/game/types';
import { LOOM, METRONOME, gapDistance } from '../src/game/understudies';
import { World } from '../src/game/world';

const DT = 1 / 60;
const STILL = { mx: 0, my: 0, dash: false };

/** A quiet arena: a sturdy unarmed pilot, nothing spawning. */
function arena(): World {
  const w = new World(makeRunConfig({ seed: 9, rank: 10 }));
  w.players[0]!.build.weapons = [];
  w.director.update = () => {};
  w.signals.update = () => {};
  w.players[0]!.stats.maxHp = w.players[0]!.hp = 1e5;
  w.players[0]!.invuln = 0;
  return w;
}

function put(w: World, kind: EnemyKind, x: number, y: number, over: Partial<Enemy> = {}): Enemy {
  return Object.assign(w.spawnEnemy(kind, x, y)!, { spawnT: 0, ...over });
}

function run(w: World, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds * 60; i++) {
    w.update(DT, STILL);
    each?.();
  }
}

describe('Fuse Pod', () => {
  it('stops short of a pilot, goes off, and takes its neighbours along', () => {
    const w = arena();
    const pod = put(w, 'popper', 150, 0, { stateT: 0 });
    const pal = put(w, 'drifter', 400, 0, { speed: 0, mass: 1e9 });
    run(w, 1);
    expect(pod.state).toBe(1);
    expect(w.hazards).toHaveLength(1);
    expect(w.hazards[0]!.kind).toBe('popper');
    pal.x = pod.x + 60;
    run(w, POPPER.fuse);
    expect(pod.dead).toBe(true);
    expect(pal.dead).toBe(true);
    expect(w.players[0]!.hp).toBeLessThan(1e5);
  });

  it('sets off the next one when shot down', () => {
    const w = arena();
    const row = [0, 1, 2].map((i) => put(w, 'popper', 500 + i * 80, 0, { speed: 0, stateT: 9 }));
    w.update(DT, STILL);
    w.killEnemy(row[0]!, false, 0);
    run(w, POPPER.dropFuse * 3 + 0.2);
    expect(row.every((e) => e.dead)).toBe(true);
    // A lit pod already has its blast: shooting it does not add another.
    const lit = put(w, 'popper', 80, 0, { stateT: 0 });
    run(w, 0.1);
    w.killEnemy(lit, false, 0);
    expect(w.hazards).toHaveLength(1);
  });
});

describe('Parasol', () => {
  it('softens shots under its dome but not a dash, and never covers itself or a boss', () => {
    const w = arena();
    const dome = put(w, 'parasol', 400, 0, { speed: 0, hp: 1e6, maxHp: 1e6 });
    const inside = put(w, 'brute', 460, 0, { speed: 0, hp: 1e6, maxHp: 1e6 });
    const outside = put(w, 'brute', 400 + PARASOL.radius + 80, 0, { speed: 0, hp: 1e6, maxHp: 1e6 });
    const boss = put(w, 'warden', 400, 60, { speed: 0, hp: 1e6, maxHp: 1e6 });
    w.update(DT, STILL);
    const lose = (e: Enemy, dash = false) => {
      const before = e.hp;
      w.damageEnemy(e, 100, false, 0, 0, 0, dash, 0);
      return before - e.hp;
    };
    expect(lose(inside)).toBeCloseTo(100 * PARASOL.through);
    expect(lose(inside, true)).toBe(100);
    expect(lose(outside)).toBe(100);
    expect(lose(dome)).toBe(100);
    expect(lose(boss)).toBe(100);
    w.killEnemy(dome, false, 0);
    expect(lose(inside)).toBe(100);
    expect(w.events.some((e) => e.t === 'domebreak')).toBe(true);
  });
});

describe('Needler', () => {
  it('holds its line still before firing, so a sidestep always works', () => {
    const w = arena();
    const p = w.players[0]!;
    const e = put(w, 'needler', 400, 0, { stateT: 0 });
    run(w, NEEDLER.aim - NEEDLER.lock + 0.1);
    expect(beamsOf(w, e)[0]!.live).toBe(false);
    const aim = [e.aimX, e.aimY];
    p.y = 60;
    run(w, 0.6);
    expect([e.aimX, e.aimY]).toEqual(aim);
    expect(p.hp).toBe(1e5);
    // Standing still gets hit.
    run(w, NEEDLER.reload + NEEDLER.aim + 0.6);
    expect(p.hp).toBeLessThan(1e5);
    expect(w.runStats.hitsTaken).toBe(1);
  });

  it('never has more than two aiming at a lone pilot', () => {
    const w = arena();
    for (let i = 0; i < 9; i++) put(w, 'needler', 380 * Math.cos(i), 380 * Math.sin(i), { stateT: 0 });
    run(w, 5, () => expect(w.enemies.filter((e) => e.state === 1).length).toBeLessThanOrEqual(2));
  });
});

describe('Tether Twins', () => {
  const pair = (w: World) => {
    const a = put(w, 'tether', 150, 0, { state: 1, stateT: 0.1, speed: 0 });
    const b = put(w, 'tether', -150, 0, { speed: 0, mate: a.id });
    a.mate = b.id;
    return [a, b] as const;
  };

  it('cut whoever stands between them, until one is gone', () => {
    const w = arena();
    const p = w.players[0]!;
    const [a, b] = pair(w);
    run(w, 0.05);
    expect(p.hp).toBe(1e5);
    run(w, 0.3);
    expect(p.hp).toBeLessThan(1e5);
    expect(beamsOf(w, a)).toHaveLength(1);
    expect(beamsOf(w, b)).toHaveLength(0);
    w.killEnemy(b, false, 0);
    run(w, TETHER.off + TETHER.warn + 0.2);
    expect(a.mate).toBe(-1);
    expect(beamsOf(w, a)).toHaveLength(0);
  });

  it('a dash through the beam is a perfect dash', () => {
    const w = arena();
    const [a] = pair(w);
    a.stateT = 0.01;
    w.players[0]!.y = -30;
    w.update(DT, { mx: 0, my: 1, dash: true });
    run(w, 0.2);
    expect(w.runStats.perfects).toBe(1);
    expect(w.runStats.hitsTaken).toBe(0);
  });

  it('always arrive as a linked pair', () => {
    const w = new World(makeRunConfig({ seed: 12, rank: 1 }));
    w.players[0]!.stats.maxHp = w.players[0]!.hp = 1e9;
    w.players[0]!.build.weapons = [];
    w.time = 500;
    let pairs = 0;
    for (let i = 0; i < 40 * 60 && pairs < 3; i++) {
      w.update(DT, STILL);
      for (const e of w.enemies) {
        if (e.kind !== 'tether' || e.mate < 0) continue;
        const o = w.enemies.find((x) => x.id === e.mate);
        if (o) expect(o.mate).toBe(e.id);
        pairs++;
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });
});

describe('Madame Loom', () => {
  it('announces her arms, sweeps them, and grows a fourth when hurt', () => {
    const w = arena();
    const e = put(w, 'loom', 200, 200, { stateT: 0, summonT: 99, fireT: 99, aimX: -1, angle: Math.atan2(-200, -200) - 0.5 });
    w.update(DT, STILL);
    expect(beamsOf(w, e)).toHaveLength(LOOM.arms);
    expect(beamsOf(w, e).every((b) => !b.live)).toBe(true);
    const from = e.angle;
    run(w, LOOM.warn);
    expect(e.angle).toBeCloseTo(from, 1);
    expect(beamsOf(w, e).every((b) => b.live)).toBe(true);
    run(w, LOOM.live * 0.9);
    expect(e.angle - from).toBeGreaterThan(1);
    expect(w.players[0]!.hp).toBeLessThan(1e5);
    e.hp = e.maxHp * 0.4;
    expect(beamsOf(w, e)).toHaveLength(LOOM.armsMad);
  });
});

describe('The Magpie', () => {
  it('swallows loose shards and gives them back with interest', () => {
    const w = arena();
    // Inside the range where a captain holds its own pace (further out it would give chase).
    const e = put(w, 'magpie', 400, 0, { stateT: 99, fireT: 99, speed: 0 });
    w.dropXp(460, 0, 40);
    run(w, 1);
    expect(w.pickups.filter((p) => p.kind === 'xp')).toHaveLength(0);
    expect(e.hoard).toBeCloseTo(40);
    const paid = () => w.pickups.reduce((n, p) => n + (p.kind === 'xp' && !p.dead ? p.value : 0), 0);
    w.killEnemy(e, false, 0);
    // Its own shards (body and boss bonus) plus one and a half times the loot.
    expect(paid()).toBeCloseTo(e.xp * 2 + 60, 0);
  });

  it('lays its eggs along the line it announced', () => {
    const w = arena();
    const e = put(w, 'magpie', -300, 0, { state: 1, stateT: 0.25, summonT: 1 });
    run(w, 1.2);
    const eggs = w.hazards.filter((h) => h.kind === 'egg');
    expect(eggs.length).toBeGreaterThan(3);
    for (const h of eggs) expect(Math.abs((h.x + 300) * e.aimY - h.y * e.aimX)).toBeLessThan(2);
  });

  it('spills shards for every sixth of its hull', () => {
    const w = arena();
    const e = put(w, 'magpie', 900, 0, { speed: 0, stateT: 99, fireT: 99 });
    const cores = () => w.pickups.filter((p) => p.kind === 'core').length;
    const lose = (share: number) => {
      e.heat = 0;
      e.hp = e.maxHp * (1 - share) + 1;
      w.damageEnemy(e, 2, false, 0, 0, 0, false, 0);
    };
    lose(0.1);
    expect(cores()).toBe(0);
    lose(1 / 6);
    lose(2 / 6);
    expect(cores()).toBe(2);
  });
});

describe('The Metronome', () => {
  it('leaves the announced gap open on every bar and marks the ground on every fourth beat', () => {
    const w = arena();
    const e = put(w, 'metronome', 1200, 0, { speed: 0, fireT: 0.01, summonT: 99, state: 0, aimX: 1 });
    let accents = 0;
    for (let beat = 0; beat < 8; beat++) {
      w.bullets.length = 0;
      const gap = { ...e };
      while (e.state === gap.state) w.update(DT, STILL);
      const beats = w.events.filter((ev) => ev.t === 'beat');
      const last = beats[beats.length - 1]!;
      if (last.t === 'beat' && last.accent) {
        accents++;
        expect(w.bullets).toHaveLength(0);
        expect(w.hazards.filter((h) => h.kind === 'beat').length).toBeGreaterThanOrEqual(5);
        continue;
      }
      expect(w.bullets.length).toBeGreaterThan(METRONOME.bullets / 2);
      expect(w.bullets.length).toBeLessThan(METRONOME.bullets);
      for (const b of w.bullets) expect(gapDistance(gap, Math.atan2(b.vy, b.vx))).toBeGreaterThan(METRONOME.gap / 2 - 1e-3);
    }
    expect(accents).toBe(2);
  });
});

describe('capital ship armour', () => {
  it('takes a steady burn in full and most of the sting out of a spike', () => {
    const w = arena();
    const e = put(w, 'warden', 900, 0, { speed: 0, fireT: 99, summonT: 99 });
    const max = e.maxHp;
    w.damageEnemy(e, max * 0.05, false, 0, 0, 0, false, 0);
    expect(e.hp / max).toBeCloseTo(0.95);
    w.damageEnemy(e, max * 10, false, 0, 0, 0, false, 0);
    expect(e.dead).toBe(true);
    const f = put(w, 'warden', 900, 0, { speed: 0, fireT: 99, summonT: 99 });
    let t = 0;
    // Four times the hull every second still takes a while; without armour it would be over in 0.25 s.
    while (!f.dead && t < 60) {
      w.damageEnemy(f, (f.maxHp * 4) / 60, false, 0, 0, 0, false, 0);
      w.update(DT, STILL);
      t += DT;
    }
    expect(t).toBeGreaterThan(1.3);
    const g = put(w, 'brute', 900, 0);
    w.damageEnemy(g, g.maxHp * 0.9, false, 0, 0, 0, false, 0);
    expect(g.hp / g.maxHp).toBeCloseTo(0.1);
  });
});

describe('casting', () => {
  const cast = (seed: number, rank: number) => {
    const d = new Director(makeRunConfig({ seed, rank }));
    return BOSS_SCHEDULE.map((_, i) => d.bossAt(i).kind);
  };

  it('keeps the usual captains until understudies unlock, then mixes both', () => {
    const keepers = BOSS_SCHEDULE.map((b) => b.kind);
    const met = new Set<EnemyKind>();
    for (let seed = 1; seed <= 60; seed++) {
      expect(cast(seed, UNDERSTUDY_RANK - 1)).toEqual(keepers);
      expect(cast(seed, UNDERSTUDY_RANK)).toEqual(cast(seed, UNDERSTUDY_RANK));
      for (const k of cast(seed, UNDERSTUDY_RANK)) met.add(k);
    }
    expect(met.size).toBe(6);
  });

  it('moves on to the next sector whoever held the gate', () => {
    const seed = Array.from({ length: 60 }, (_, i) => i + 1).find((s) => cast(s, 10)[0] === 'loom')!;
    const w = new World(makeRunConfig({ seed, rank: 10 }));
    w.players[0]!.stats.maxHp = w.players[0]!.hp = 1e9;
    w.time = 179.9;
    run(w, 1);
    expect(w.boss?.kind).toBe('loom');
    expect(w.sector).toBe(0);
    w.killEnemy(w.boss!, false, 0);
    run(w, 0.1);
    expect(w.sector).toBe(1);
  });

  it('introduces one new kind per stretch between bosses', () => {
    const late = SPAWNABLE.filter((k) => ENEMIES[k].unlockAt > 180).map((k) => ENEMIES[k].unlockAt);
    expect(late).toEqual([...late].sort((a, b) => a - b));
    expect(late).toHaveLength(4);
  });
});
