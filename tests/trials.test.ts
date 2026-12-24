import { describe, expect, it } from 'vitest';
import { hypot } from '../src/core/dmath';
import { Rng } from '../src/core/rng';
import { botInput } from '../src/game/bot';
import { TRIALS, TRIAL_IDS, trialMedal } from '../src/game/content/trials';
import { makeTrialConfig } from '../src/game/runconfig';
import { FRAMES } from '../src/game/trials';
import type { ControlInput, GameEvent, TrialId } from '../src/game/types';
import { World } from '../src/game/world';
import { defaultSave, migrate } from '../src/meta/save';
import { MAX_MEDALS, applyTrial, medalCount, nextMedal, trailOpen, trialOpen } from '../src/meta/trials';
import { keepShip, trialVerdict } from '../src/ui/trials';

const DT = 1 / 60;

function fly(id: TrialId, input: (w: World, rng: Rng) => ControlInput = (w, rng) => botInput(w, rng, { skill: 0.7 }, 0)): { w: World; events: GameEvent[] } {
  const w = new World(makeTrialConfig(id));
  const rng = new Rng(9);
  const events: GameEvent[] = [];
  while (!w.gameOver && w.time < 200) {
    w.update(DT, input(w, rng));
    events.push(...w.events);
    w.events.length = 0;
  }
  return { w, events };
}

describe('trials', () => {
  it('every trial ends by itself, inside its clock, and says so once', () => {
    for (const id of TRIAL_IDS) {
      const { w, events } = fly(id);
      expect(w.time, id).toBeLessThanOrEqual(TRIALS[id].limit + 2 * DT);
      expect(events.filter((e) => e.t === 'trialend'), id).toHaveLength(1);
      expect(w.trial!.medal, id).toBe(trialMedal(TRIALS[id], w.trial!.value, w.trial!.done));
    }
  });

  it('is the same fight every time, and hands out no levels, loot or ultimates', () => {
    for (const id of ['glass', 'chain'] as const) {
      const a = fly(id);
      const b = fly(id);
      expect([b.w.time, b.w.trial!.value, b.w.runStats.kills]).toEqual([a.w.time, a.w.trial!.value, a.w.runStats.kills]);
      expect(a.w.runStats.kills).toBeGreaterThan(20);
      expect([a.w.level, a.w.xp, a.w.pickups.length, a.w.players[0]!.ultCharge]).toEqual([1, 0, 0, 0]);
      expect(a.w.hasPendingPicks()).toBe(false);
      expect(a.w.nextBoss()).toBeNull();
    }
  });

  it('starts with exactly the listed ship and guns', () => {
    for (const id of TRIAL_IDS) {
      const p = new World(makeTrialConfig(id)).players[0]!;
      expect(p.ship).toBe(TRIALS[id].ship);
      expect(p.build.weapons.map((w) => [w.id, w.level])).toEqual(TRIALS[id].weapons.map((w) => [...w]));
      expect(p.hp).toBe(p.stats.maxHp);
    }
    expect(new World(makeTrialConfig('glass')).players[0]!.stats.maxHp).toBe(1);
  });

  it('Ring Road finishes at the last gate', () => {
    const { w, events } = fly('rings', (world, rng) => {
      const p = world.players[0]!, s = world.signals.active;
      if (!s) return { mx: 0, my: 0, dash: false };
      const d = hypot(s.x - p.x, s.y - p.y) || 1;
      return { mx: (s.x - p.x) / d, my: (s.y - p.y) / d, dash: rng.chance(0.2) };
    });
    expect(w.trial!.done).toBe(true);
    expect(events.filter((e) => e.t === 'signalstep')).toHaveLength(36);
    expect(w.trial!.value).toBeCloseTo(w.time, 5);
    expect(w.players[0]!.alive).toBe(true);
  });

  it('Cease Fire drains the hull outside its circle, dashing or not', () => {
    const { w } = fly('ceasefire', () => ({ mx: 1, my: 0, dash: true }));
    expect(w.defeat).not.toBeNull();
    expect(w.time).toBeLessThan(8);
    expect(w.trial!.value).toBeCloseTo(w.time, 5);
  });

  it('Ten-Pin Alley hands out ten comets, counts what they break, and ends with the last', () => {
    const w = new World(makeTrialConfig('bowl'));
    const p = w.players[0]!;
    expect(w.trial!.frames).toBe(FRAMES);
    let most = 0;
    while (!w.gameOver && w.time < 100) {
      p.invuln = 1;
      const c = w.comets.list.find((o) => o.state === 'drift');
      const d = c ? hypot(c.x - p.x, c.y - p.y) || 1 : 1;
      w.update(DT, c ? { mx: (c.x - p.x) / d, my: (c.y - p.y) / d, dash: d < 120 } : { mx: 0, my: 0, dash: false });
      most = Math.max(most, w.comets.list.length);
      w.events.length = 0;
    }
    expect(most).toBe(1);
    expect(w.runStats.comets).toBe(FRAMES);
    expect(w.trial!.frames).toBe(0);
    expect(w.trial!.value).toBe(p.run.cometKills);
    expect(w.trial!.value).toBeGreaterThan(0);
    expect(w.time).toBeLessThan(w.trial!.def.limit);
  });

  it('Demolition Derby lends everyone the wrecking ball, and only what it flattens counts', () => {
    const w = new World(makeTrialConfig('derby'));
    const p = w.players[0]!;
    expect(p.ball).not.toBeNull();
    w.killEnemy(w.spawnEnemy('drifter', 300, 0)!);
    w.update(DT, { mx: 0, my: 0, dash: false });
    expect(w.trial!.value).toBe(0);
    while (!w.gameOver && w.time < 100) {
      p.invuln = 1;
      const e = w.nearestEnemy(p.x, p.y, 500);
      const d = e ? hypot(e.x - p.x, e.y - p.y) || 1 : 1;
      w.update(DT, e ? { mx: (e.x - p.x) / d, my: (e.y - p.y) / d, dash: d < 200 } : { mx: 0, my: 0, dash: false });
      w.events.length = 0;
    }
    expect(w.trial!.value).toBe(p.ball!.fed);
    expect(w.trial!.medal).toBeGreaterThan(0);
  });

  it('a kill on the tick the hull goes still counts', () => {
    const w = new World(makeTrialConfig('glass'));
    w.update(DT, { mx: 0, my: 0, dash: false });
    const e = w.spawnEnemy('drifter', 200, 0)!;
    w.killEnemy(e);
    w.players[0]!.invuln = 0;
    w.hurtPlayer(1, 0, 0, 0);
    expect(w.gameOver).toBe(true);
    // In play this call is the end of the same tick.
    w.trial!.update(w, DT);
    expect(w.trial!.value).toBe(w.runStats.kills);
    expect(w.trial!.over).toBe(true);
  });
});

describe('trial medals', () => {
  it('thresholds climb, and races read the other way round', () => {
    for (const id of TRIAL_IDS) {
      const { goal, medals } = TRIALS[id];
      const up = [...medals].sort((a, b) => a - b);
      expect([...medals], id).toEqual(goal === 'fastest' ? up.reverse() : up);
      expect(Math.max(...(goal === 'most' ? [0] : medals)), id).toBeLessThan(TRIALS[id].limit);
    }
    expect([20, 30, 40, 50].map((v) => trialMedal(TRIALS.rings, v, true))).toEqual([3, 2, 1, 0]);
    expect(trialMedal(TRIALS.rings, 5, false)).toBe(0);
    expect([129, 130, 230, 999].map((v) => trialMedal(TRIALS.contact, v, false))).toEqual([0, 1, 2, 3]);
  });

  it('pays each medal once and touches nothing but cores, medals and achievements', () => {
    const save = defaultSave();
    const rest = () => JSON.stringify({ ...save, cores: 0, trials: 0, achievements: 0, stats: { ...save.stats, coresEarned: 0 } });
    const before = rest();
    const a = applyTrial(save, 'contact', 240, false);
    expect([a.gained, a.cores, a.newBest, a.prevBest]).toEqual([[1, 2], 75, true, null]);
    const b = applyTrial(save, 'contact', 150, false);
    expect([b.medal, b.gained, b.cores, b.newBest]).toEqual([1, [], 0, false]);
    expect(save.trials.contact).toEqual({ best: 240, medal: 2 });
    const c = applyTrial(save, 'contact', 500, false);
    expect([c.gained, c.cores]).toEqual([[3], 100]);
    expect(c.achievements.map((x) => x.id)).toContain('gold1');
    expect(save.cores).toBe(175);
    expect(rest()).toBe(before);
  });

  it('a race that was not finished records nothing', () => {
    const save = defaultSave();
    const r = applyTrial(save, 'rings', 12, false);
    expect(save.trials.rings).toBeUndefined();
    expect([r.newBest, r.medal]).toEqual([false, 0]);
    applyTrial(save, 'rings', 40, true);
    applyTrial(save, 'rings', 44, true);
    expect(save.trials.rings!.best).toBe(40);
  });

  it('says how to keep a ship that is not in the hangar yet', () => {
    const save = defaultSave();
    save.stats.kills = 3044;
    expect(keepShip(save, 'derby')).toBe('Want to keep the Wide Load? Destroy 10,000 aliens in total (3,044/10,000).');
    save.achievements.kills10k = 1;
    expect(keepShip(save, 'derby')).toBe('');
    expect(keepShip(save, 'rings')).toBe('');
  });

  it('medals open the next trials and the trail, and every trial can be reached', () => {
    const save = defaultSave();
    expect(TRIAL_IDS.filter((id) => trialOpen(save, id))).toEqual(['rings', 'contact', 'ceasefire', 'derby']);
    expect(applyTrial(save, 'contact', 130, false).opened).toEqual(['chain']);
    for (const id of TRIAL_IDS) {
      expect(trialOpen(save, id), id).toBe(true);
      const gold = TRIALS[id].medals[2];
      applyTrial(save, id, gold, true);
    }
    expect(medalCount(save)).toBe(MAX_MEDALS);
    expect(trailOpen(save, 'laurel')).toBe(true);
    expect(save.achievements['gold8']).toBeDefined();
    expect(migrate(JSON.parse(JSON.stringify(save))).trials).toEqual(save.trials);
  });

  it('tells the pilot what is missing', () => {
    const save = defaultSave();
    expect(trialVerdict(applyTrial(save, 'rings', 34.4, true))).toBe('0.4 s off silver.');
    expect(trialVerdict(applyTrial(save, 'rings', 9, false))).toContain('Finish it first');
    expect(trialVerdict(applyTrial(save, 'contact', 100, false))).toBe('30 short of bronze.');
    expect(nextMedal('contact', 3)).toBeNull();
  });

  it('ignores broken or unknown trial records in a save', () => {
    const m = migrate({ version: 2, trials: { rings: { best: 'x', medal: 2 }, nope: { best: 3, medal: 1 }, chain: { best: 80, medal: 9 } } });
    expect(m.trials).toEqual({ chain: { best: 80, medal: 3 } });
    expect(migrate({ version: 1 }).trials).toEqual({});
  });
});
