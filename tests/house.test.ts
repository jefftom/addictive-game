import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BOSS_KINDS, BOSS_SCHEDULE } from '../src/game/content/enemies';
import { DAILY_RULES, RULE, RULES, RULE_IDS } from '../src/game/content/rules';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { ControlInput, RuleId } from '../src/game/types';
import { World } from '../src/game/world';
import { dailyInfo } from '../src/meta/daily';
import { dareFrom } from '../src/meta/dare';
import { HOUSE_CORES, KEPT_MIXES, applyHouse, houseBest, houseKey, normalizeHouse, surprise, tidyRules, toggleRule } from '../src/meta/house';
import { resultFromWorld } from '../src/meta/result';
import { runCard } from '../src/meta/runcard';
import { defaultSave } from '../src/meta/save';
import { houseHtml } from '../src/ui/house';
import { DT } from './helpers';

const still: ControlInput = { mx: 0, my: 0, dash: false };
const fly = (house: RuleId[], more: Partial<Parameters<typeof makeRunConfig>[0]> = {}): World => new World(makeRunConfig({ seed: 5, rank: 5, house, ...more }));

/** An empty arena that stays empty, unless a rule fills it. */
function quiet(w: World): World {
  w.director.update = () => {};
  w.signals.update = () => {};
  w.enemies.length = 0;
  for (const p of w.players) p.build.weapons = [];
  return w;
}
function run(w: World, seconds: number, input = still): World {
  for (let i = 0; i < seconds * 60; i++) {
    w.update(DT, input);
    w.events.length = 0;
  }
  return w;
}

describe('house rules in a run', () => {
  it('only reach the runs they are meant for', () => {
    expect(fly([]).cfg.rules).toEqual([]);
    expect(fly(['ice', 'swarm', 'ice']).cfg.rules).toEqual(['swarm', 'ice']);
    expect(makeRunConfig({ seed: 1, house: ['nonsense' as RuleId] }).rules).toEqual([]);
    // The Daily brings its own, and only that.
    expect(makeRunConfig({ seed: 1, daily: 'popcorn', house: ['ice'] }).rules).toEqual(['popcorn']);
    expect(makeTrialConfig('rings').rules).toEqual([]);
    // Fair weather, and nobody waiting in a pod who could not be kept.
    const cfg = makeRunConfig({ seed: 1, house: ['ice'], storm: 7, rescue: { id: 'crumb', stars: 1 } as never });
    expect([cfg.storm, cfg.rescue]).toEqual([0, null]);
  });

  it.each(RULE_IDS)('%s plays, alone and in a squad, and plays the same way twice', (id) => {
    const play = (players?: { ship: 'spark' | 'bastion' }[]): number[] => {
      const w = simulateWorld(id, players);
      return [w.score, w.runStats.kills, w.players[0]!.x];
    };
    expect(play()).toEqual(play());
    play([{ ship: 'spark' }, { ship: 'bastion' }]);
  });

  it('Popcorn: a destroyed alien takes its neighbours along', () => {
    const chain = (house: RuleId[]): number => {
      const w = quiet(fly(house));
      const row = Array.from({ length: 5 }, (_, i) => w.spawnEnemy('drifter', 600 + i * 45, 0)!);
      // Each of them weak enough for one burst.
      for (const e of row) { e.hp = 1; e.speed = 0; e.spawnT = 0; }
      w.killEnemy(row[0]!);
      run(w, 1.5);
      return w.runStats.kills;
    };
    expect(chain([])).toBe(1);
    expect(chain(['popcorn'])).toBe(5);
  });

  it('Black Ice: letting go is not stopping', () => {
    const slide = (house: RuleId[]): number => {
      const w = quiet(fly(house));
      run(w, 1, { mx: 1, my: 0, dash: false });
      const x = w.players[0]!.x;
      run(w, 0.5);
      return w.players[0]!.x - x;
    };
    expect(slide(['ice'])).toBeGreaterThan(slide([]) * 2.5);
  });

  it('Full Arsenal: four different weapons for everyone, as far as the mounts go', () => {
    const w = fly(['arsenal'], { players: [{ ship: 'spark' }, { ship: 'tempest' }] });
    for (const p of w.players) expect(new Set(p.build.weapons.map((g) => g.id)).size).toBe(RULE.arsenal.guns);
  });

  it('Double Booking: both keepers of a gate, half a hull each, and one gate-opening after the second', () => {
    const w = fly(['double']);
    w.time = BOSS_SCHEDULE[0]!.at - DT / 2;
    w.players[0]!.invuln = 99;
    run(w, 0.1);
    const pair = w.enemies.filter((e) => BOSS_KINDS.has(e.kind));
    expect(pair.map((e) => e.kind).sort()).toEqual([BOSS_SCHEDULE[0]!.kind, BOSS_SCHEDULE[0]!.understudy.kind].sort());
    const alone = fly([]).spawnEnemy(pair[0]!.kind, 0, -300)!;
    expect(pair[0]!.maxHp).toBeCloseTo(alone.maxHp * RULE.double.hull);
    w.killEnemy(pair[0]!);
    expect(w.boss).toBe(pair[1]);
  });

  it('Comet Season and Storm Front keep the sky busy from the start', () => {
    const w = quiet(fly(['comets', 'front']));
    const seen = new Set<string>();
    let most = 0;
    for (let t = 0; t < 60; t++) {
      run(w, 1);
      most = Math.max(most, w.comets.list.length);
      for (const f of w.weather.list) seen.add(f.id);
    }
    expect(most).toBeGreaterThan(2);
    expect([...seen].sort()).toEqual(['gas', 'sinkhole', 'thunder']);
  });

  it('Main Event and Tidy Fleet change the numbers they talk about', () => {
    const [plain, party] = [fly([]), fly(['headline', 'tidy'])].map((w) => w.players[0]!.stats) as [World['players'][0]['stats'], World['players'][0]['stats']];
    expect(party.ultGain).toBeCloseTo(plain.ultGain * 3);
    expect(party.magnet).toBeGreaterThan(plain.magnet * 5);
  });
});

function simulateWorld(id: RuleId, players?: { ship: 'spark' | 'bastion' }[]): World {
  return run(fly([id], players ? { players } : {}), 20, { mx: 0.4, my: -0.3, dash: false });
}

describe('house rules in the save', () => {
  it('a run pays by the minute and leaves everything else alone', () => {
    const s = defaultSave();
    s.house.on = ['popcorn', 'ice'];
    const before = JSON.parse(JSON.stringify(s));
    const w = fly(['ice', 'popcorn']);
    w.time = 300;
    w.score = 9_000_000;
    const sum = applyHouse(s, resultFromWorld(w));
    expect(sum.totalCores).toBe(5 * HOUSE_CORES);
    const { cores, house, stats, ...rest } = s;
    const { cores: _c, house: _h, stats: st, ...was } = before;
    expect(rest).toEqual(was);
    expect(stats).toEqual({ ...st, coresEarned: 75 });
    expect(cores).toBe(75);
    expect(house.best).toEqual({ '1:popcorn+ice': { score: 9_000_000, time: 300, runs: 1 } });
    // No farm: the pay stops after ten minutes.
    w.time = 3000;
    expect(applyHouse(s, resultFromWorld(w)).totalCores).toBe(10 * HOUSE_CORES);
  });

  it('keeps a best per mix and squad, however the rules were switched on', () => {
    const s = defaultSave();
    const fin = (house: RuleId[], score: number): ReturnType<typeof applyHouse> => {
      const w = fly(house);
      w.score = score;
      w.time = 60;
      return applyHouse(s, resultFromWorld(w));
    };
    expect(fin(['ice', 'glass'], 1000).newBest.score).toBe(false);
    expect(fin(['glass', 'ice'], 900).nearMiss).toMatch(/Only 100 short of your best under these rules/);
    expect(fin(['glass', 'ice'], 1200).newBest.score).toBe(true);
    expect(fin(['glass'], 5).prevBest.score).toBe(0);
    expect(houseBest(s, ['ice', 'glass'], 1)).toEqual({ score: 1200, time: 60, runs: 3 });
    expect(houseBest(s, ['ice', 'glass'], 2)).toBeNull();
    for (let i = 0; i < KEPT_MIXES + 5; i++) s.house.best[`2:${i}`] = { score: 1, time: 1, runs: 1 };
    fin(['swarm'], 1);
    expect(Object.keys(s.house.best)).toHaveLength(KEPT_MIXES);
    expect(houseBest(s, ['swarm'], 1)).not.toBeNull();
  });

  it('reads only what makes sense back from storage', () => {
    const good = { score: 5, time: 6, runs: 1 };
    expect(normalizeHouse({ on: ['ice', 'x', 4], best: { '1:ice': good, '9:ice': good, '1:nope': good, '1:glass': null, '2:ice': { score: 'a' } } })).toEqual({ on: ['ice'], best: { '1:ice': good } });
    expect(normalizeHouse(null)).toEqual({ on: [], best: {} });
    expect(houseKey(['ice', 'glass'], 3)).toBe('3:glass+ice');
    expect(tidyRules(['ice', 'swarm'])).toEqual(['swarm', 'ice']);
  });

  it('Surprise me draws two to four, never the same mix again', () => {
    const s = defaultSave();
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) {
      const was = s.house.on.join();
      surprise(s, rng);
      expect(s.house.on.length).toBeGreaterThanOrEqual(2);
      expect(s.house.on.length).toBeLessThanOrEqual(4);
      expect(s.house.on.join()).not.toBe(was);
    }
    s.house.on = [];
    toggleRule(s, 'ice');
    toggleRule(s, 'glass');
    expect(s.house.on).toEqual(['glass', 'ice']);
    toggleRule(s, 'glass');
    expect(s.house.on).toEqual(['ice']);
  });

  it('makes no dare, and the run card says what was on', () => {
    const w = fly(['ice', 'popcorn']);
    w.time = 200;
    expect(dareFrom(w.cfg, { at: [1], time: 200, score: 5000 })).toBeNull();
    expect(runCard(resultFromWorld(w), [])).toContain('House rules: Popcorn + Black Ice');
    const daily = new World(makeRunConfig({ seed: 1, daily: 'ice' }));
    expect(resultFromWorld(daily).house).toBeUndefined();
  });

  it('every rule but the short runs can turn up as a Daily, and has something to say', () => {
    const met = new Set(Array.from({ length: 365 }, (_, i) => dailyInfo(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)).modifier.id));
    expect(met).toEqual(new Set(DAILY_RULES));
    expect(RULE_IDS.filter((id) => !met.has(id))).toEqual(['coffee', 'row']);
    for (const id of RULE_IDS) expect(RULES[id].text.length).toBeLessThanOrEqual(80);
    const s = defaultSave();
    expect(houseHtml(s, true, false).match(/data-rule=/g)).toHaveLength(RULE_IDS.length);
    expect(houseHtml(s, true, false)).toContain('data-act="fly" disabled');
    expect(houseHtml(s, false, false)).not.toContain('fly-coop');
  });
});
