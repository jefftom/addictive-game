import { describe, expect, it } from 'vitest';
import { botInput } from '../src/game/bot';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import { OVERBOARD } from '../src/game/overboard';
import type { GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { followCamera } from '../src/render/camera';
import { checkAchievements } from '../src/meta/achievements';
import { MomentTape } from '../src/meta/moments';
import { resultFromWorld } from '../src/meta/result';
import { defaultSave } from '../src/meta/save';
import { DT, botRngFor } from './helpers';

const still = { mx: 0, my: 0, dash: false };
const solo = (more: Partial<Parameters<typeof makeRunConfig>[0]> = {}): World => new World(makeRunConfig({ seed: 5, ...more }));
/** One blow too many, from the left. */
const wreck = (w: World, pid = 0): void => {
  const p = w.players[pid]!;
  p.invuln = p.dashT = 0;
  p.shieldReady = false;
  w.hurtPlayer(1e6, p.x - 10, p.y, pid, { kind: 'projectile' });
};
const fly = (w: World, seconds: number, input = still): GameEvent[] => {
  const seen: GameEvent[] = [];
  for (let i = 0; i < seconds * 60 && !w.gameOver; i++) {
    w.update(DT, input);
    seen.push(...w.events);
    w.events.length = 0;
  }
  return seen;
};
const empty = (w: World): void => { w.enemies.length = 0; w.bullets.length = 0; };

describe('Engine overboard', () => {
  it('the first killing blow costs the engine, not the run', () => {
    const w = solo();
    wreck(w);
    expect(w.gameOver).toBe(false);
    expect(w.defeat).toBeNull();
    expect([w.players[0]!.hp, w.isUp(w.players[0]!)]).toEqual([0, true]);
    expect(w.events.filter((e) => e.t === 'overboard')).toHaveLength(1);
    // Away from the blow, and it stays within a dash or two.
    expect(w.engine!.vx).toBeGreaterThan(0);
    fly(w, 2);
    expect(Math.hypot(w.engine!.x, w.engine!.y)).toBeLessThan(OVERBOARD.reach + 5);
  });

  it('caught in time, the run flies on with hot guns', () => {
    const w = solo();
    wreck(w);
    fly(w, 1);
    const p = w.players[0]!;
    [p.x, p.y] = [w.engine!.x, w.engine!.y];
    const caught = fly(w, 0.1).find((e) => e.t === 'caught');
    expect(caught).toMatchObject({ left: expect.closeTo(OVERBOARD.time - 1, 1) });
    expect(w.engine).toBeNull();
    expect(p.hp).toBeCloseTo(p.stats.maxHp * (OVERBOARD.hull + OVERBOARD.early * (OVERBOARD.time - 1)), 0);
    expect(p.invuln).toBeGreaterThan(2);
    expect(w.overdriveT).toBeGreaterThan(OVERBOARD.hot - 0.5);
    // It only happens once.
    wreck(w);
    expect(w.gameOver).toBe(true);
    expect(w.defeat).toMatchObject({ pid: 0, cause: { kind: 'projectile' } });
  });

  it('gone cold, the run ends as it would have, with the blow that did it on record', () => {
    const w = solo();
    wreck(w);
    empty(w);
    w.players[0]!.dashCharges = 0;
    const seen = fly(w, 10, { mx: -1, my: 0, dash: false });
    expect(w.time).toBeCloseTo(OVERBOARD.time, 0);
    expect(w.gameOver).toBe(true);
    expect(w.defeat).toEqual({ pid: 0, cause: { kind: 'projectile' } });
    expect(seen.filter((e) => e.t === 'death')).toHaveLength(1);
    expect(seen.filter((e) => e.t === 'cooling').length).toBeGreaterThanOrEqual(6);
    expect(w.runStats.catches).toBe(0);
  });

  it('meanwhile the guns are quiet, hits only shove, the combo holds and picks wait', () => {
    const w = solo();
    fly(w, 3);
    w.addCombo(30);
    w.pendingLevelUps = 1;
    wreck(w);
    const { combo } = w, hits = w.runStats.hitsTaken;
    w.projectiles.length = 0;
    w.events.length = 0;
    expect(w.hasPendingPicks()).toBe(false);
    const p = w.players[0]!;
    p.invuln = 0;
    const v = p.vx;
    w.hurtPlayer(50, p.x - 5, p.y);
    expect(p.vx).toBeGreaterThan(v + 200);
    expect(w.events.map((e) => e.t)).toEqual(['bump']);
    w.comboTimer = 0.1;
    fly(w, 1);
    expect(w.projectiles).toHaveLength(0);
    expect(w.runStats.hitsTaken).toBe(hits);
    expect(w.combo).toBeGreaterThanOrEqual(combo);
    [p.x, p.y] = [w.engine!.x, w.engine!.y];
    fly(w, 0.1);
    expect(w.hasPendingPicks()).toBe(true);
  });

  it('is thrown where the least is in the way', () => {
    const w = solo();
    fly(w, 4);
    empty(w);
    const p = w.players[0]!;
    // A crowd everywhere but straight up.
    for (let i = 0; i < 40; i++) {
      const a = -Math.PI / 2 + 0.5 + (i / 40) * (2 * Math.PI - 1);
      for (const r of [150, 300]) w.spawnEnemy('drifter', p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
    }
    wreck(w);
    expect(Math.atan2(w.engine!.vy, w.engine!.vx)).toBeCloseTo(-Math.PI / 2, 1);
  });

  it('comes after a second wind, and never in a squad or a trial', () => {
    const w = solo();
    w.players[0]!.stats.revives = 1;
    wreck(w);
    expect(w.engine).toBeNull();
    expect(w.players[0]!.hp).toBeGreaterThan(0);
    wreck(w);
    expect(w.engine).not.toBeNull();
    const squad = solo({ players: [{ ship: 'spark' }, { ship: 'vanguard' }] });
    wreck(squad);
    wreck(squad, 1);
    expect([squad.engine, squad.gameOver]).toEqual([null, true]);
    const trial = new World(makeTrialConfig('glass'));
    wreck(trial);
    expect([trial.engine, trial.gameOver]).toEqual([null, true]);
  });

  it('the view leans towards it without losing the ship, and comes back', () => {
    const w = solo();
    const p = w.players[0]!;
    wreck(w);
    const cam = { camX: p.x, camY: p.y };
    const look = (): void => { for (let i = 0; i < 120; i++) followCamera(cam, w, DT, 200, 400, 0); };
    p.vx = p.vy = 0;
    [w.engine!.x, w.engine!.y] = [p.x + 300, p.y - 9999];
    look();
    expect(cam.camX - p.x).toBeCloseTo(90, 0);
    expect(p.y - cam.camY).toBeCloseTo(180, 0);
    w.engine = null;
    look();
    expect(cam.camX).toBeCloseTo(p.x, 0);
  });

  it('a pilot who goes for it gets it back, and it makes the highlights', () => {
    const w = solo();
    const tape = new MomentTape(), rng = botRngFor(5, 0, false);
    let tick = 0;
    const step = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) {
        w.update(DT, botInput(w, rng, { skill: 0.6 }));
        tape.frame(w, ++tick);
        w.events.length = 0;
      }
    };
    step(20);
    wreck(w);
    step(5);
    expect(w.runStats.catches).toBe(1);
    expect(tape.reel(tick, null).map((m) => m.kind)).toContain('catch');
    const r = resultFromWorld(w);
    expect(checkAchievements(defaultSave(), r).map((a) => a.id)).not.toContain('goodcatch');
    expect(checkAchievements(defaultSave(), { ...r, victory: true }).map((a) => a.id)).toContain('goodcatch');
  });
});
