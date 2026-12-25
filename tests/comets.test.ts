import { describe, expect, it } from 'vitest';
import { COMET } from '../src/game/content/comets';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { Comet, ControlInput, Enemy, EnemyKind, GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { Lessons } from '../src/meta/lessons';
import { resultFromWorld } from '../src/meta/result';
import { defaultSave } from '../src/meta/save';

const DT = 1 / 60;
const STILL: ControlInput = { mx: 0, my: 0, dash: false };
const RIGHT: ControlInput = { mx: 1, my: 0, dash: true };

/** An empty sky with the guns off: only what a test puts there. */
function sky(pilots = 1): World {
  const w = new World(makeRunConfig({ seed: 9, ship: 'spark', players: Array.from({ length: pilots }, () => ({ ship: 'spark' as const })) }));
  w.director.update = () => {};
  w.signals.update = () => {};
  for (const p of w.players) p.build.weapons = [];
  w.enemies.length = 0;
  return w;
}
function foe(w: World, kind: EnemyKind, x: number, y: number, hp?: number): Enemy {
  const e = w.spawnEnemy(kind, x, y)!;
  e.spawnT = 0;
  e.speed = 0;
  e.damage = 0;
  if (hp !== undefined) e.hp = e.maxHp = hp;
  return e;
}
const near = (w: World, gap = 60): Comet => {
  const p = w.players[0]!;
  const c = w.comets.add(p.x + gap, p.y, p.x + gap, p.y);
  c.vx = c.vy = 0;
  return c;
};
function run(w: World, ticks: number, input: (t: number) => ControlInput | ControlInput[] = () => STILL): GameEvent[] {
  const out: GameEvent[] = [];
  for (let t = 0; t < ticks; t++) {
    w.update(DT, input(t));
    out.push(...w.events);
    w.events.length = 0;
  }
  return out;
}
const of = <T extends GameEvent['t']>(evs: GameEvent[], t: T): Extract<GameEvent, { t: T }>[] => evs.filter((e): e is Extract<GameEvent, { t: T }> => e.t === t);

describe('stray comets', () => {
  it('are left alone by a pilot who only flies into them, and hurt nobody', () => {
    const w = sky();
    const c = near(w, 0);
    const evs = run(w, 60);
    expect(c.state).toBe('drift');
    expect(of(evs, 'hurt')).toEqual([]);
  });

  it('a dash sends one through the swarm, and it bends round to the next hull', () => {
    const w = sky();
    const p = w.players[0]!;
    near(w);
    // A line that turns a corner: a straight throw would miss the second half.
    for (let i = 0; i < 5; i++) foe(w, 'drifter', p.x + 220 + i * 60, p.y);
    for (let i = 0; i < 5; i++) foe(w, 'drifter', p.x + 480, p.y + 60 + i * 60);
    const evs = run(w, 120, (t) => (t === 0 ? RIGHT : STILL));
    expect(of(evs, 'comet')).toMatchObject([{ n: 1, pid: 0 }]);
    const [end] = of(evs, 'cometend');
    expect(end).toMatchObject({ n: 1, pid: 0 });
    expect(end!.kills).toBeGreaterThanOrEqual(8);
    expect(w.comets.list).toEqual([]);
    expect(resultFromWorld(w)).toMatchObject({ cometKills: end!.kills, volley: 1 });
  });

  it('gives the dash back', () => {
    const w = sky();
    const p = w.players[0]!;
    near(w);
    const full = p.dashCharges;
    run(w, 12, (t) => (t === 0 ? RIGHT : STILL));
    expect(p.dashCharges).toBe(full);
  });

  it('bounces off what it cannot break, comes back, and can be volleyed harder each time until it shatters', () => {
    const w = sky();
    const p = w.players[0]!;
    near(w);
    const wall = foe(w, 'brute', p.x + 420, p.y, 1e6);
    const lost: number[] = [];
    let hp = wall.hp;
    const evs = run(w, 900, () => {
      const c = w.comets.list[0];
      if (wall.hp < hp) {
        lost.push(hp - wall.hp);
        hp = wall.hp;
      }
      wall.x = p.x + 420;
      wall.y = p.y;
      const due = c && c.state !== 'fly' && Math.hypot(c.x - p.x, c.y - p.y) < 75;
      return due ? RIGHT : STILL;
    });
    expect(of(evs, 'comet').map((e) => e.n)).toEqual([1, 2, 3, 4, 5]);
    expect(of(evs, 'cometback')).toHaveLength(COMET.volleys - 1);
    expect(of(evs, 'cometend')).toMatchObject([{ n: 5 }]);
    expect(lost.length).toBe(5);
    expect(lost[3]!).toBeGreaterThan(lost[0]! * 2);
    expect(w.runStats.bestVolley).toBe(5);
    expect(of(evs, 'hurt')).toEqual([]);
  });

  it('takes a share of a captain, more with every hit', () => {
    const w = sky();
    const p = w.players[0]!;
    near(w);
    const boss = foe(w, 'warden', p.x + 300, p.y);
    const evs = run(w, 30, (t) => (t === 0 ? RIGHT : STILL));
    expect(of(evs, 'cometback')).toHaveLength(1);
    expect(boss.hp).toBeCloseTo(boss.maxHp * (1 - COMET.captain), 0);
  });

  it('missed on the way back, it cools down and drifts on', () => {
    const w = sky();
    const p = w.players[0]!;
    const c = near(w);
    foe(w, 'brute', p.x + 300, p.y, 1e6);
    const evs = run(w, 240, (t) => (t === 0 ? RIGHT : STILL));
    expect(of(evs, 'cometend')).toHaveLength(1);
    expect(c).toMatchObject({ state: 'drift', hits: 0, kills: 0 });
  });

  it('a squadmate can take the return', () => {
    const w = sky(2);
    const [a, b] = [w.players[0]!, w.players[1]!];
    b.x = a.x - 140;
    b.y = a.y;
    near(w);
    foe(w, 'brute', a.x + 360, a.y, 1e6);
    const evs = run(w, 200, (t) => {
      const c = w.comets.list[0];
      return [t === 0 ? RIGHT : STILL, c?.state === 'back' && Math.hypot(c.x - b.x, c.y - b.y) < 80 ? RIGHT : STILL];
    });
    expect(of(evs, 'comet').map((e) => e.pid).slice(0, 2)).toEqual([0, 1]);
  });

  it('drift by from the second minute on, the same ones for the same seed, and in no trial but the one about them', () => {
    const come = (): string[] => {
      const w = sky();
      w.players[0]!.hp = w.players[0]!.stats.maxHp = 1e9;
      const seen = new Map<number, string>();
      while (w.time < 180) {
        w.update(DT, STILL);
        for (const c of w.comets.list) if (!seen.has(c.id)) seen.set(c.id, `${w.time.toFixed(1)} ${c.x.toFixed(0)} ${c.y.toFixed(0)}`);
        w.events.length = 0;
      }
      return [...seen.values()];
    };
    const first = come();
    expect(first.length).toBeGreaterThanOrEqual(4);
    expect(Number(first[0]!.split(' ')[0])).toBeCloseTo(COMET.from, 0);
    expect(come()).toEqual(first);
    const t = new World(makeTrialConfig('contact'));
    for (let i = 0; i < 70 * 60 && !t.gameOver; i++) t.update(DT, STILL);
    expect(t.comets.list).toEqual([]);
    const alley = new World(makeTrialConfig('bowl'));
    for (let i = 0; i < 5 * 60; i++) alley.update(DT, STILL);
    expect(alley.comets.list.length).toBeGreaterThan(0);
    expect(alley.trial!.value).toBe(0);
  });

  it('the first one in reach comes with a line of advice, once', () => {
    const save = defaultSave();
    const w = sky();
    near(w, 200);
    const l = new Lessons(save);
    expect(l.next(w, 1)?.title).toBe('DASH INTO THE COMET');
    expect(l.over(w)).toBe(false);
    save.guide.seen['signal:comet'] = 1;
    expect(new Lessons(save).next(w, 1)).toBeNull();
  });
});
