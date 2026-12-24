import { describe, expect, it } from 'vitest';
import { TAG } from '../src/game/content/ults';
import { makeRunConfig } from '../src/game/runconfig';
import type { ControlInput, GameEvent } from '../src/game/types';
import { startUlt } from '../src/game/ultimates';
import { World } from '../src/game/world';
import { checkAchievements } from '../src/meta/achievements';
import { MomentTape } from '../src/meta/moments';
import { resultFromWorld } from '../src/meta/result';
import { defaultSave } from '../src/meta/save';
import { DT } from './helpers';

const still: ControlInput = { mx: 0, my: 0, dash: false };

/** A squad in a row, 400 apart, with Time Out aboard: the one ultimate that hurts nobody by itself. */
function squad(n: number): World {
  const w = new World(makeRunConfig({ seed: 11, players: Array.from({ length: n }, () => ({ ship: 'phantom' as const })) }));
  w.director.update = () => {};
  w.signals.update = () => {};
  w.enemies.length = 0;
  w.players.forEach((p, i) => {
    p.x = i * 400;
    p.y = 0;
    p.build.weapons = [];
  });
  return w;
}
const fire = (w: World, pid: number): void => startUlt(w, w.players[pid]!);
function step(w: World, seconds: number): GameEvent[] {
  const seen: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.update(DT, w.players.map(() => still));
    seen.push(...w.events);
    w.events.length = 0;
  }
  return seen;
}
const target = (w: World, x: number, y: number, hp = 1e6): World['enemies'][0] => {
  const e = w.spawnEnemy('drifter', x, y)!;
  e.spawnT = 0;
  e.hp = e.maxHp = hp;
  e.speed = 0;
  return e;
};

describe('tag team', () => {
  it('needs a second captain, and needs them soon', () => {
    const w = squad(2);
    fire(w, 0);
    expect(w.tag.calling(w, 1)).toBe(w.players[0]);
    // Nobody can answer their own call.
    expect(w.tag.calling(w, 0)).toBeNull();
    step(w, TAG.window + 0.3);
    fire(w, 1);
    expect(w.tag.ropes()).toEqual([]);

    const v = squad(2);
    fire(v, 0);
    step(v, TAG.window - 0.3);
    fire(v, 1);
    expect(v.tag.ropes()).toEqual([[0, 1]]);
    expect(v.players.map((p) => p.run.tags)).toEqual([1, 1]);
    expect(v.events.some((e) => e.t === 'tagteam' && e.pids.join() === '0,1')).toBe(true);
  });

  it('never happens to a captain flying alone', () => {
    const w = new World(makeRunConfig({ seed: 11 }));
    startUlt(w, w.players[0]!);
    startUlt(w, w.players[0]!);
    expect([w.tag.t, w.players[0]!.ultAt]).toEqual([0, -99]);
  });

  it('cuts what it touches, leaves the rest alone and swallows shots', () => {
    const w = squad(2);
    const [on, off, near] = [target(w, 200, 0), target(w, 200, 260), target(w, 40, 90)];
    w.fireBullet(150, 5, 0, 0, 10);
    w.fireBullet(150, 140, 0, 0, 10);
    fire(w, 0);
    fire(w, 1);
    step(w, 1);
    expect(on.hp).toBeLessThan(on.maxHp);
    expect([off.hp, off.y]).toEqual([off.maxHp, 260]);
    // Aliens beside a ship are not dragged onto it.
    expect(near.y).toBe(90);
    expect(w.bullets.filter((b) => !b.dead)).toHaveLength(1);
  });

  it('hauls in what is close to its middle', () => {
    const w = squad(2);
    const e = target(w, 200, 150);
    fire(w, 0);
    fire(w, 1);
    step(w, 1.2);
    expect(Math.abs(e.y)).toBeLessThan(TAG.reach);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('lets go with a blast between the ships, and says how many it took', () => {
    const w = squad(2);
    for (let i = 0; i < 6; i++) target(w, 160 + i * 16, 0, 1);
    const far = target(w, 200, 250);
    fire(w, 0);
    fire(w, 1);
    const before = step(w, TAG.duration - 0.2);
    expect(before.some((e) => e.t === 'tagend')).toBe(false);
    expect(far.hp).toBe(far.maxHp);
    const end = step(w, 0.4).find((e) => e.t === 'tagend');
    expect(end).toMatchObject({ kills: 6, r: TAG.blast + 2 * TAG.blastEach });
    expect(far.hp).toBeLessThan(far.maxHp);
    expect(w.tag.ropes()).toEqual([]);
  });

  it('three captains close the ring, and a late one starts the clock again', () => {
    const w = squad(4);
    fire(w, 2);
    fire(w, 0);
    step(w, 1.5);
    fire(w, 1);
    expect(w.tag.ropes()).toEqual([[2, 0], [0, 1], [1, 2]]);
    expect(w.tag.t).toBe(TAG.duration);
    step(w, 0.5);
    fire(w, 3);
    expect(w.tag.ropes()).toHaveLength(4);
    expect(w.players.map((p) => p.run.tags)).toEqual([1, 1, 1, 1]);
  });

  it('tears when a captain on it goes down', () => {
    const w = squad(2);
    fire(w, 0);
    fire(w, 1);
    const p = w.players[1]!;
    p.invuln = 0;
    p.hp = 1;
    w.hurtPlayer(9999, p.x + 1, p.y, 1);
    expect(p.downed).toBe(true);
    const seen = step(w, 0.1);
    expect(seen.find((e) => e.t === 'tagend')).toMatchObject({ r: 0 });
    expect(w.tag.ropes()).toEqual([]);
  });

  it('is remembered: an achievement, and a highlight when it was a good one', () => {
    const w = squad(2);
    const tape = new MomentTape();
    for (let i = 0; i < 20; i++) target(w, 110 + i * 9, 0, 1);
    fire(w, 0);
    fire(w, 1);
    let tick = 0;
    for (let i = 0; i < 60 * (TAG.duration + 3); i++) {
      w.update(DT, w.players.map(() => still));
      tape.frame(w, ++tick);
      w.events.length = 0;
    }
    expect(tape.reel(tick, null).map((m) => m.title)).toContain('Tag team: 20 roped in');
    const r = resultFromWorld(w);
    expect(r.tags).toBe(1);
    expect(checkAchievements(defaultSave(), r).map((a) => a.id)).toContain('tagteam');
  });
});
