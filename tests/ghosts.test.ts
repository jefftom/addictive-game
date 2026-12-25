import { describe, expect, it } from 'vitest';
import { botInput } from '../src/game/bot';
import { TRIALS } from '../src/game/content/trials';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { TrialId } from '../src/game/types';
import { World } from '../src/game/world';
import { GHOST_HZ, GHOST_MAX, Ghost, GhostRace, GhostTape, dailyPace, ghostFlies, headway, normalizeGhosts, trialGhost } from '../src/meta/ghosts';
import { defaultSave, migrate } from '../src/meta/save';
import { DT, botRngFor } from './helpers';

/** Flies a trial with the bot and keeps where it really was, tick by tick. */
function fly(id: TrialId, skill = 0.8): { w: World; path: string; seen: { t: number; x: number; y: number; n: number }[] } {
  const w = new World(makeTrialConfig(id));
  const tape = new GhostTape();
  const rng = botRngFor(3, 0, false);
  const seen = [];
  while (!w.gameOver) {
    w.update(DT, botInput(w, rng, { skill }));
    tape.frame(w);
    seen.push({ t: w.time, x: w.players[0]!.x, y: w.players[0]!.y, n: headway(w) });
    w.events.length = 0;
  }
  return { w, path: tape.path(), seen };
}

describe('ghosts', () => {
  it('fly the path that was flown, dashes and all', () => {
    const { path, seen, w } = fly('contact');
    const g = new Ghost('phantom', path);
    expect(g.length).toBeGreaterThan(w.time - 2 / GHOST_HZ);
    const off = seen.map((s) => { const p = g.at(s.t); return Math.hypot(p.x - s.x, p.y - s.y); }).sort((a, b) => a - b);
    expect(off[Math.floor(off.length * 0.5)]).toBeLessThan(6);
    expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(40);
    expect(off.at(-1)).toBeLessThan(120);
    expect(g.at(1e6)).toMatchObject({ x: g.at(g.length).x, y: g.at(g.length).y });
  });

  it('are small, whatever happens to the ship', () => {
    const { path, w, seen } = fly('glass', 1);
    const shot = new Ghost('tempest', path);
    expect(seen.at(-1)!.n).toBeGreaterThan(30);
    for (const s of seen.filter((_, i) => i % 97 === 0)) expect(Math.abs(shot.count(s.t) - s.n)).toBeLessThanOrEqual(25);
    expect(path.length).toBeLessThanOrEqual(4 * (w.time * GHOST_HZ + 2));
    const far = new World(makeRunConfig({ seed: 4 }));
    const tape = new GhostTape();
    for (let i = 0; i < 200 * GHOST_HZ; i++) {
      far.time = i / GHOST_HZ;
      // A sinkhole flings it further than one sample can say.
      far.players[0]!.x = i < 60 ? 0 : 900;
      tape.frame(far);
    }
    const g = new Ghost('spark', tape.path());
    expect(tape.path()).toHaveLength(GHOST_MAX * 4);
    expect(g.at(9).x).toBe(0);
    expect(g.at(12).x).toBe(900);
  });

  it('are raced in seconds where seconds count: the split stays until the next gate', () => {
    const { path, w } = fly('rings', 1);
    const g = new Ghost('spark', path, w.time);
    const race = new GhostRace(g);
    const now = new World(makeTrialConfig('rings'));
    const s = now.signals;
    s.active = { id: 'slipstream', progress: 0, goal: 36 } as typeof s.active;
    race.frame(now, DT);
    expect(race.gap).toBeNull();
    s.active!.progress = 5;
    now.time = g.reached(5)! - 1.5;
    race.frame(now, 1);
    expect(race.gap).toEqual({ by: 1.5, seconds: true });
    now.time += 9;
    race.frame(now, 1);
    expect(race.gap!.by).toBe(1.5);
    s.active!.progress = 6;
    race.frame(now, 1);
    expect(race.gap!.by).toBeLessThan(0);
  });

  it('and in numbers where something is counted', () => {
    const g = new Ghost('tempest', fly('glass', 1).path);
    const race = new GhostRace(g);
    const now = new World(makeTrialConfig('glass'));
    now.time = g.length;
    now.trial!.value = g.count(now.time) + 7;
    race.frame(now, 1);
    expect(race.gap).toEqual({ by: 7, seconds: false });
    now.trial!.value = 0;
    race.frame(now, 1);
    expect(race.gap!.by).toBe(-g.count(now.time));
    expect(race.gap!.by).toBeLessThan(-30);
    // Holding a circle is counted in seconds, and those are the same for everybody.
    const hold = new GhostRace(new Ghost('spark', fly('ceasefire').path));
    const w = new World(makeTrialConfig('ceasefire'));
    w.time = 12;
    hold.frame(w, 1);
    expect(hold.gap).toBeNull();
  });

  it('are a ship to see where both flights stay together, and only there', () => {
    const together = (id: TrialId): number => {
      const g = new Ghost('spark', fly(id, 0.9).path), { seen } = fly(id, 0.6);
      const both = seen.filter((s) => s.t <= g.length);
      return both.filter((s) => Math.abs(g.at(s.t).x - s.x) < 640 && Math.abs(g.at(s.t).y - s.y) < 360).length / both.length;
    };
    expect(ghostFlies('duel') && together('duel')).toBeGreaterThan(0.6);
    expect(ghostFlies('ceasefire') && together('ceasefire')).toBeGreaterThan(0.6);
    expect(ghostFlies('rocks')).toBe(false);
    expect(together('rocks')).toBeLessThan(0.5);
  });

  it('live in the save, one per trial and one for today, and nothing broken gets in', () => {
    const s = defaultSave();
    const { path } = fly('rings');
    s.trials.rings = { best: 31.2, medal: 2 };
    s.ghosts.trials.rings = path;
    s.ghosts.daily = { date: '2026-12-24', pace: { at: [10, 20], time: 25, score: 30 } };
    const back = migrate(JSON.parse(JSON.stringify(s)));
    expect(back.ghosts).toEqual(s.ghosts);
    expect(trialGhost(back, 'rings')).toMatchObject({ ship: TRIALS.rings.ship, result: 31.2 });
    expect(trialGhost(back, 'duel')).toBeNull();
    expect(dailyPace(back, '2026-12-24')!.score).toBe(30);
    expect(dailyPace(back, '2026-12-25')).toBeNull();
    expect(normalizeGhosts(undefined)).toEqual(defaultSave().ghosts);
    expect(normalizeGhosts({ trials: { rings: 'not a path!', nope: path, contact: 5 }, daily: { date: 'x', pace: null }, met: 1 })).toEqual(defaultSave().ghosts);
    expect(migrate({ version: 2 }).settings.ghost).toBe(true);
  });
});
