import { describe, expect, it } from 'vitest';
import { makeRunConfig, makeTrialConfig, type RunConfigInput } from '../src/game/runconfig';
import { TRIAL_IDS } from '../src/game/content/trials';
import { PARADE, SHAPES } from '../src/game/parade';
import type { Enemy, GameEvent, ShapeId } from '../src/game/types';
import { World } from '../src/game/world';

const DT = 1 / 60;
const IDLE = { mx: 0, my: 0, dash: false };
const start = (input: Partial<RunConfigInput> = {}): World => new World(makeRunConfig({ seed: 5, rank: 1, ...input }));
const marching = (w: World): Enemy[] => w.enemies.filter((e) => e.parade > 0 && !e.dead);
/** Flies on without a scratch and without a gun until `until`, or until a parade sets off. */
const fly = (w: World, until: number): GameEvent[] => {
  const seen: GameEvent[] = [];
  while (w.time < until) {
    for (const p of w.players) {
      p.invuln = 1;
      p.build.weapons = [];
    }
    w.update(DT, w.players.map(() => IDLE));
    seen.push(...w.events);
    w.events.length = 0;
    w.pendingLevelUps = 0;
  }
  return seen;
};
const wipe = (w: World): GameEvent[] => {
  for (const e of marching(w)) w.killEnemy(e);
  return w.events.filter((e) => e.t === 'parade');
};

describe('parades', () => {
  it('have places for seven to ten, clear of each other', () => {
    for (const [id, { at }] of Object.entries(SHAPES)) {
      expect(at.length, id).toBeGreaterThanOrEqual(7);
      expect(at.length, id).toBeLessThanOrEqual(10);
      for (let i = 0; i < at.length; i++) {
        for (let k = 0; k < i; k++) expect(Math.hypot(at[i]![0] - at[k]![0], at[i]![1] - at[k]![1]) * PARADE.gap, id).toBeGreaterThan(26);
      }
    }
  });

  it('come in step and keep their shape until they are close', () => {
    const w = start();
    fly(w, PARADE.at[0] + DT);
    const squad = marching(w);
    expect(squad.length).toBeGreaterThanOrEqual(7);
    const middle = (): [number, number] => [squad.reduce((a, e) => a + e.x - e.aimX, 0) / squad.length, squad.reduce((a, e) => a + e.y - e.aimY, 0) / squad.length];
    const [x0, y0] = middle();
    fly(w, w.time + 1.5);
    const [x1, y1] = middle(), p = w.players[0]!;
    expect(Math.hypot(x1 - p.x, y1 - p.y)).toBeLessThan(Math.hypot(x0 - p.x, y0 - p.y) - 80);
    for (const e of squad.filter((s) => s.state === 1)) expect(Math.hypot(e.x - e.aimX - x1, e.y - e.aimY - y1)).toBeLessThan(12);
    fly(w, w.time + 6);
    expect(squad.some((e) => e.state === 1)).toBe(false);
  });

  it('pay once for all of them, and only in time', () => {
    const w = start();
    fly(w, PARADE.at[0] + DT);
    const n = marching(w).length, gems = w.pickups.length, score = w.score;
    const last = marching(w)[0]!;
    for (const e of marching(w).slice(1)) w.killEnemy(e);
    expect(w.events.some((e) => e.t === 'parade')).toBe(false);
    w.killEnemy(last);
    expect(w.events.filter((e) => e.t === 'parade')).toMatchObject([{ n, x: last.x, y: last.y, pid: 0 }]);
    expect(w.runStats.parades).toBe(1);
    expect(w.pickups.length - gems).toBeGreaterThanOrEqual(n + 6);
    expect(w.score - score).toBeGreaterThan(PARADE.score * n);

    const slow = start();
    fly(slow, PARADE.at[0] + PARADE.time + 0.5);
    const late = marching(slow).filter((e) => e.parade === 1);
    expect(late.length).toBeGreaterThan(3);
    for (const e of late) slow.killEnemy(e);
    expect(slow.runStats.parades).toBe(0);
  });

  it('march off when nobody gets them all, so that they never pile up', () => {
    const w = start();
    let most = 0;
    for (let t = 1; t < 50; t++) {
      fly(w, t);
      most = Math.max(most, new Set(marching(w).map((e) => e.parade)).size);
    }
    // The last one has just set off when the one before the last turns round.
    expect(most).toBeLessThanOrEqual(3);
    expect(marching(w)).toEqual([]);
    expect(w.runStats.kills).toBe(0);
  });

  it('keep to the clock, whoever they meet, and stop when the storm gets going', () => {
    const shapes: ShapeId[] = [];
    const busy = start();
    for (const at of PARADE.at) {
      fly(busy, at + DT * 2);
      for (const e of wipe(busy)) if (e.t === 'parade') shapes.push(e.shape);
      busy.events.length = 0;
    }
    expect(new Set(shapes).size).toBe(PARADE.at.length);
    fly(busy, 90);
    expect(marching(busy)).toEqual([]);
  });

  it('come from both sides for a squad, fewer of them on a Coffee Break, and never into a trial or the Row', () => {
    const two = start({ players: [{ ship: 'spark' }, { ship: 'spark' }] });
    fly(two, PARADE.at[0] + DT);
    expect(new Set(marching(two).map((e) => e.parade)).size).toBe(2);
    const quick = start({ house: ['coffee'] });
    let sent = 0;
    for (const at of PARADE.at) {
      fly(quick, at + DT * 2);
      sent += wipe(quick).length;
      quick.events.length = 0;
    }
    expect(sent).toBe(2);
    for (const w of [start({ house: ['row'] }), new World(makeTrialConfig(TRIAL_IDS[0]!))]) {
      fly(w, 20);
      expect(marching(w)).toEqual([]);
    }
  });
});
