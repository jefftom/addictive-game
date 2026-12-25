import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { botInput } from '../src/game/bot';
import { VICTORY_TIME } from '../src/game/content/enemies';
import { DAWN, dawnReach, untilDawn } from '../src/game/dawn';
import { OVERBOARD } from '../src/game/overboard';
import { Between } from '../src/game/between';
import { makeRunConfig, makeTrialConfig, type RunConfigInput } from '../src/game/runconfig';
import type { GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { MomentTape } from '../src/meta/moments';
import { DawnFx } from '../src/render/dawnfx';

const DT = 1 / 60;
const still = { mx: 0, my: 0, dash: false };

/** A run a moment before the light holds, with nothing left to pick. */
function late(over: Partial<RunConfigInput> = {}, before = 0.05): World {
  const w = new World(makeRunConfig({ seed: 4, ...over }));
  w.addXp = () => {};
  w.time = VICTORY_TIME / w.pace - before;
  w.director.update = () => {};
  w.signals.update = () => {};
  w.routes.update = () => {};
  for (const p of w.players) p.invuln = 0;
  return w;
}

function fly(w: World, seconds: number, seen: GameEvent[] = []): GameEvent[] {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    w.update(DT, still);
    seen.push(...w.events);
    w.events.length = 0;
  }
  return seen;
}

describe('the light holds', () => {
  it('rolls out from the ship and takes the swarm, but not the captains', () => {
    const w = late();
    const near = w.spawnEnemy('brute', 300, 0)!, far = w.spawnEnemy('brute', 0, 900)!, boss = w.spawnEnemy('warden', -500, 0)!;
    for (const e of [near, far, boss]) e.hp = e.maxHp = 1e9;
    const seen = fly(w, 0.1);
    expect(w.victory).toBe(true);
    expect(w.dawn).toBeGreaterThan(0);
    expect([w.hitstop, w.slowmoT]).toEqual([DAWN.hold, DAWN.after]);
    expect([near.dead, far.dead]).toEqual([false, false]);
    fly(w, 0.6, seen);
    expect([near.dead, far.dead]).toEqual([true, false]);
    expect(dawnReach(w)).toBeGreaterThan(300);
    fly(w, DAWN.for, seen);
    expect([far.dead, boss.dead]).toEqual([true, false]);
    expect(w.dawn).toBe(0);
    expect(dawnReach(w)).toBe(0);
    expect(seen.filter((ev) => ev.t === 'victory')).toHaveLength(1);
  });

  it('nobody is hurt in it, shots go out, and the last sector is left behind once it has settled', () => {
    const w = late(), p = w.players[0]!;
    fly(w, 0.1);
    const { sector } = w, { hp } = p;
    w.hurtPlayer(1e6, p.x, p.y, 0, { kind: 'projectile' });
    w.bullets.push({ x: 30, y: 0, vx: 0, vy: 0, r: 6, damage: 50, life: 9, dead: false } as unknown as World['bullets'][number]);
    fly(w, 0.5);
    expect(p.hp).toBe(hp);
    expect(w.bullets).toHaveLength(0);
    expect(w.sector).toBe(sector);
    fly(w, DAWN.for);
    expect(w.sector).toBe(sector + 1);
  });

  it('brings an engine home, and gets a captain who was down back up', () => {
    const solo = late(), p = solo.players[0]!;
    solo.hurtPlayer(1e6, p.x - 10, p.y, 0, { kind: 'projectile' });
    expect(solo.engine).not.toBeNull();
    fly(solo, 0.1);
    expect(solo.engine).toBeNull();
    expect(p.hp).toBe(p.stats.maxHp * OVERBOARD.hull);
    expect(solo.gameOver).toBe(false);

    const duo = late({ players: [{ ship: 'spark' }, { ship: 'bastion' }] });
    duo.players[1]!.x = 600;
    duo.hurtPlayer(1e6, 610, 0, 1, { kind: 'projectile' });
    expect(duo.players[1]!.downed).toBe(true);
    fly(duo, 0.1);
    expect(duo.players[1]!.downed).toBe(false);
    expect(duo.players[1]!.hp).toBeGreaterThan(0);
  });

  it('counts down on the pilot\'s own clock, and only where a storm is being outlasted', () => {
    expect(untilDawn(late({}, 9.5))).toBe(10);
    const quick = late({ house: ['coffee'] }, 9.5);
    expect(quick.pace).toBeGreaterThan(1);
    expect(untilDawn(quick)).toBe(10);
    fly(quick, 9.6);
    expect(quick.victory).toBe(true);
    expect(untilDawn(quick)).toBeNull();
    expect(untilDawn(new World(makeRunConfig({ seed: 1, house: ['row'] })))).toBeNull();
    expect(untilDawn(new World(makeTrialConfig('rings')))).toBeNull();
  });

  it('announces the last half minute once, and not to a run that is picked up after it began', () => {
    const fx = new DawnFx(), news = (list: (number | null)[]): number[] => list.flatMap((n) => (fx.update(DT, n) ? [n!] : []));
    expect(news([null, 32, 31, 31, 30, 30, 29, 28])).toEqual([30]);
    fx.clear();
    expect(news([25, 24, 23])).toEqual([]);
    fx.clear();
    expect(news([30, 29])).toEqual([]);
  });

  it('moves between two ticks like everything else', () => {
    const w = late(), b = new Between();
    fly(w, 0.1);
    b.mark(w);
    const from = w.dawn;
    w.update(DT, still);
    const to = w.dawn;
    expect(to).toBeLessThan(from);
    b.show(w, 0.5, () => expect(w.dawn).toBeCloseTo((from + to) / 2, 9));
    expect(w.dawn).toBe(to);
  });

  it('is the picture of the run, and what it takes along is not booked as a feat', () => {
    const w = late({}, 5), tape = new MomentTape();
    let tick = 0;
    const go = (n: number): void => {
      while (n-- > 0) {
        w.update(DT, still);
        tape.frame(w, tick++);
        w.events.length = 0;
      }
    };
    go(200);
    for (let i = 0; i < 80; i++) w.spawnEnemy('drifter', 700 * Math.cos(i), 700 * Math.sin(i));
    go(400);
    expect(w.runStats.kills).toBeGreaterThan(70);
    const best = tape.reel(tick, null);
    expect(best.map((m) => m.kind)).toContain('won');
    expect(best.map((m) => m.kind)).not.toContain('burst');
  });

  it('is the same light every time', () => {
    const run = (): unknown[] => {
      const w = new World(makeRunConfig({ seed: 11, rank: 12 })), rng = new Rng(2);
      w.time = 597;
      w.addXp = () => {};
      for (let i = 0; i < 500; i++) {
        w.update(DT, botInput(w, rng, { skill: 1 }));
        w.events.length = 0;
      }
      return [w.victory, w.score, w.runStats.kills, w.rng.next(), w.players[0]!.x];
    };
    expect(run()).toEqual(run());
  });
});
