import { describe, expect, it } from 'vitest';
import { GAS, HOLE, SKY, THUNDER, WEATHER } from '../src/game/content/weather';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { ControlInput, Enemy, EnemyKind, GameEvent, WeatherId } from '../src/game/types';
import { World } from '../src/game/world';
import { GUIDE, guideFinds } from '../src/meta/guide';
import { Lessons } from '../src/meta/lessons';
import { resultFromWorld } from '../src/meta/result';
import { defaultSave } from '../src/meta/save';

const DT = 1 / 60;
const STILL: ControlInput = { mx: 0, my: 0, dash: false };

/** An empty sky with one unarmed pilot, or a squad. */
function sky(pilots = 1): World {
  const players = Array.from({ length: pilots }, () => ({ ship: 'spark' as const }));
  const w = new World(makeRunConfig({ seed: 5, ship: 'spark', ...(pilots > 1 ? { players } : {}) }));
  w.director.update = () => {};
  w.signals.update = () => {};
  for (const p of w.players) {
    p.build.weapons.length = 0;
    p.x = p.pid * 60;
    p.y = 0;
  }
  return w;
}

function put(w: World, kind: EnemyKind, x: number, y: number, hp = 10): Enemy {
  const e = w.spawnEnemy(kind, x, y)!;
  e.spawnT = 0;
  e.hp = e.maxHp = hp;
  e.speed = 0;
  return e;
}

function fly(w: World, seconds: number, input: ControlInput | ControlInput[] = STILL): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < seconds * 60 && !w.gameOver; i++) {
    w.update(DT, input);
    out.push(...w.events);
    w.events.length = 0;
  }
  return out;
}

const of = <T extends GameEvent['t']>(evs: GameEvent[], t: T): Extract<GameEvent, { t: T }>[] => evs.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);

function front(w: World, id: WeatherId, x: number, y: number, t = 2): ReturnType<World['weather']['add']> {
  const f = w.weather.add(w, id, x, y);
  f.vx = f.vy = 0;
  f.t = t;
  w.events.length = 0;
  return f;
}

describe('gas', () => {
  it('lights on a dash, draws the swarm in, and goes up without a scratch on the pilot', () => {
    const w = sky();
    front(w, 'gas', 100, 0);
    const far = Array.from({ length: 14 }, (_, i) => put(w, 'drifter', -200 + (i % 7) * 12, -40 + 12 * i));
    expect(of(fly(w, 0.5), 'gaslit')).toHaveLength(0);
    const hull = w.players[0]!.hp;
    const lit = fly(w, 0.1, { mx: 1, my: 0, dash: true });
    expect(of(lit, 'gaslit')).toHaveLength(1);
    const before = far.map((e) => e.x);
    const mid = fly(w, 0.3);
    expect(of(mid, 'gasend')).toHaveLength(0);
    expect(far.every((e, i) => e.x > before[i]!)).toBe(true);
    const end = of(fly(w, 0.5), 'gasend');
    expect(end[0]!.kills).toBe(14);
    expect(w.players[0]!.hp).toBe(hull);
    expect(w.players[0]!.run.weatherKills).toBe(14);
    expect(w.runStats.bestFlash).toBe(14);
    expect(w.weather.list).toEqual([]);
  });

  it('one cloud lights the next, and one nobody touches blows away', () => {
    const w = sky();
    front(w, 'gas', 0, 0);
    front(w, 'gas', GAS.blast + 60, 0);
    front(w, 'gas', 3000, 0, GAS.life - 0.2);
    const evs = fly(w, 2, { mx: 0, my: 1, dash: true });
    expect(of(evs, 'gaslit')).toHaveLength(2);
    expect(of(evs, 'gasend')).toHaveLength(2);
    expect(w.weather.list).toEqual([]);
  });
});

describe('sinkholes', () => {
  it('swallow aliens, leave captains alone, and close by themselves', () => {
    const w = sky();
    w.players[0]!.x = -600;
    front(w, 'sinkhole', 0, 0);
    for (let i = 0; i < 8; i++) put(w, 'drifter', 120 + i * 6, 0, 20);
    const evs = fly(w, 6);
    expect(of(evs, 'swallow')).toHaveLength(8);
    const [pulled, free] = [true, false].map((hole) => {
      const v = sky();
      v.players[0]!.x = -600;
      if (hole) front(v, 'sinkhole', 0, 0);
      const boss = put(v, 'warden', 150, 60, 1e6);
      fly(v, 3);
      return boss.x;
    });
    expect(pulled).toBe(free);
    expect(of(fly(w, HOLE.life), 'holeend')).toHaveLength(1);
    expect(w.weather.list).toEqual([]);
  });

  it('bite whoever sits in the middle, but a dash goes straight across', () => {
    const w = sky();
    const p = w.players[0]!;
    front(w, 'sinkhole', 0, 0);
    p.invuln = 0;
    expect(of(fly(w, 0.2), 'hurt')).toHaveLength(1);
    expect(p.hp).toBeCloseTo(p.stats.maxHp - HOLE.bite, 0);
    const q = sky();
    q.players[0]!.x = -70;
    front(q, 'sinkhole', 0, 0);
    expect(of(fly(q, 0.16, { mx: 1, my: 0, dash: true }), 'hurt')).toHaveLength(0);
  });

  it('fling a pilot who skims past, once at a time', () => {
    const w = sky();
    const p = w.players[0]!;
    front(w, 'sinkhole', 0, -100);
    p.x = -260;
    const evs = fly(w, 4, { mx: 1, my: 0.12, dash: false });
    expect(of(evs, 'hurt')).toEqual([]);
    expect(of(evs, 'sling')).toHaveLength(1);
    expect(w.runStats.weather.sinkhole).toBe(1);
  });
});

describe('lightning', () => {
  it('hurts no pilot; one in the ring carries the charge and throws sparks', () => {
    const w = sky(2);
    const [a, b] = w.players as [typeof w.players[0], typeof w.players[0]];
    a!.x = 0;
    b!.x = 400;
    front(w, 'thunder', 0, 0, 0);
    const near = put(w, 'drifter', 100, 0, 5);
    const evs = fly(w, THUNDER.fuse + 0.1, [STILL, STILL]);
    expect(of(evs, 'thunder')).toHaveLength(1);
    expect(of(evs, 'charged').map((e) => e.pid)).toEqual([0]);
    expect(near.dead).toBe(true);
    expect([a!.hp, b!.hp]).toEqual([a!.stats.maxHp, b!.stats.maxHp]);
    put(w, 'drifter', -200, 0, 5);
    fly(w, 0.5, [STILL, STILL]);
    expect(w.enemies).toHaveLength(0);
    fly(w, THUNDER.charge, [STILL, STILL]);
    expect(w.weather.charge[0]).toBe(0);
    const later = put(w, 'drifter', -200, 0, 5);
    fly(w, 1, [STILL, STILL]);
    expect(later.dead).toBe(false);
  });
});

describe('the sky', () => {
  it('is clear in the first sector and brings each later one its own, the same for the same seed', () => {
    const met = (sector: number): string[] => {
      const w = sky();
      w.sector = sector;
      const evs: string[] = [];
      for (let i = 0; i < 60; i++) for (const e of of(fly(w, 1), 'weather')) evs.push(`${e.id} ${e.x.toFixed(1)} ${e.y.toFixed(1)}`);
      return evs;
    };
    expect(met(0)).toEqual([]);
    SKY.forEach((id, i) => {
      if (!id) return;
      const got = met(i);
      expect(got.length).toBeGreaterThanOrEqual(2);
      expect(got.every((s) => s.startsWith(id))).toBe(true);
      expect(met(i)).toEqual(got);
    });
  });

  it('keeps quiet for a captain and for open gates, and in Trials', () => {
    const w = sky();
    w.sector = 3;
    put(w, 'warden', 2000, 0, 1e6);
    expect(of(fly(w, 20), 'weather')).toEqual([]);
    const g = sky();
    g.sector = 3;
    g.routes.gates.push({ id: 'rubble', x: 9000, y: 0 });
    g.routes.update = () => {};
    expect(of(fly(g, 20), 'weather')).toEqual([]);
    const t = new World(makeTrialConfig('glass'));
    t.sector = 3;
    expect(of(fly(t, 20), 'weather')).toEqual([]);
  });

  it('is explained once, then remembered by the guide, the result and the achievement', () => {
    const save = defaultSave();
    const w = sky();
    front(w, 'thunder', 100, 0, 0);
    const l = new Lessons(save);
    expect(l.next(w, 1)?.key).toBe('weather:thunder');
    expect(l.over(w)).toBe(false);
    w.weather.list.length = 0;
    expect(l.over(w)).toBe(true);
    expect(guideFinds(w)).not.toHaveProperty('weather:thunder');
    w.runStats.weather = { gas: 1, sinkhole: 2, thunder: 1 };
    expect(guideFinds(w)).toMatchObject({ 'weather:gas': 1, 'weather:sinkhole': 1, 'weather:thunder': 1 });
    expect(resultFromWorld(w).weathers).toBe(3);
    for (const id of Object.keys(WEATHER)) expect(GUIDE.some((e) => e.key === `weather:${id}`)).toBe(true);
  });
});
