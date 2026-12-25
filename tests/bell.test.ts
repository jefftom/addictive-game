import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BELL_RINGS_IN, BOSS_SCHEDULE, GATEKEEPERS } from '../src/game/content/enemies';
import { makePartyConfig, makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { EnemyKind, GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { BELL_CORES, applyBell, normalizeBell } from '../src/meta/bell';
import { dareConfig, dareFrom } from '../src/meta/dare';
import { decodeDare, encodeDare } from '../src/meta/darecode';
import { applyHouse } from '../src/meta/house';
import { applyRun } from '../src/meta/progression';
import { resultFromWorld, type RunResult } from '../src/meta/result';
import { defaultSave, migrate } from '../src/meta/save';
import { endingOf, recall, rememberRun, type LaunchFacts } from '../src/story/memory';
import { HAS_BELL, REMATCH } from '../src/story/scenes';
import { bellCall, bellResultHtml } from '../src/ui/bell';

const DT = 1 / 60;
const still = { mx: 0, my: 0, dash: false };
const run = (over: Partial<RunResult> = {}): RunResult => ({
  score: 20_000, time: 200, level: 9, kills: 300, elites: 1, bossesKilled: [], dashKills: 5, perfects: 1, gems: 200, maxCombo: 200, evolutions: 0,
  coresCollected: 0, hitsTaken: 3, longestNoHit: 30, maxWeapons: 3, victory: false, daily: false, ship: 'spark', hard: false, coreGain: 1, ...over,
});

/** Brings `w` to the fight at gate `slot` and gives back whoever turned up. */
function meet(w: World, slot: number): NonNullable<World['boss']> {
  w.addXp = () => {};
  w.time = BOSS_SCHEDULE[slot]!.at / w.pace - 0.05;
  (w.director as unknown as { bossIdx: number }).bossIdx = slot;
  for (let i = 0; i < 30 && !w.boss; i++) {
    for (const p of w.players) p.invuln = 9;
    w.update(DT, w.players.map(() => still));
  }
  return w.boss!;
}

/** Ticks for `seconds` of sim time out of harm's way, and gives back everything that happened. */
function drift(w: World, seconds: number): GameEvent[] {
  const seen: GameEvent[] = [];
  for (const end = w.time + seconds; w.time < end; ) {
    w.events.length = 0;
    for (const p of w.players) p.invuln = 9;
    w.update(DT, w.players.map(() => still));
    seen.push(...w.events);
  }
  return seen;
}

describe("the ship's bell in a run", () => {
  it('brings its holder to their gate, whoever else was due there', () => {
    for (const kind of GATEKEEPERS) {
      const slot = BOSS_SCHEDULE.findIndex((s) => s.kind === kind || s.understudy.kind === kind);
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        // From the first rank on, before anybody else's understudy turns up.
        for (const rank of [1, 20]) expect(new World(makeRunConfig({ seed, rank, bell: kind })).director.bossAt(slot).kind, `${kind} ${seed}`).toBe(kind);
      }
    }
  });

  it('leaves the other gates as the seed has them', () => {
    for (let seed = 1; seed < 30; seed++) {
      const plain = new World(makeRunConfig({ seed, rank: 20 })), belled = new World(makeRunConfig({ seed, rank: 20, bell: 'warden' }));
      for (const slot of [1, 2]) expect(belled.director.bossAt(slot)).toEqual(plain.director.bossAt(slot));
    }
  });

  it('is only aboard in the ordinary storm and on a Coffee Break', () => {
    const bell = 'hydra';
    expect(makeRunConfig({ seed: 1, bell }).bell).toBe('hydra');
    expect(makeRunConfig({ seed: 1, bell, storm: 4 }).bell).toBe('hydra');
    expect(makeRunConfig({ seed: 1, bell, house: ['coffee'] }).bell).toBe('hydra');
    expect(makeRunConfig({ seed: 1, bell, house: ['row'] }).bell).toBeNull();
    expect(makeRunConfig({ seed: 1, bell, house: ['coffee', 'dark'] }).bell).toBeNull();
    expect(makeRunConfig({ seed: 1, bell, daily: 'dark' }).bell).toBeNull();
    expect(makeRunConfig({ seed: 1, bell: 'facetius' }).bell).toBeNull();
    expect(makeRunConfig({ seed: 1 }).bell).toBeNull();
    expect(makeTrialConfig('bowl').bell).toBeNull();
    expect(makePartyConfig('crown', 1, []).bell).toBeNull();
  });

  it('is announced, worn, and rung a beat after its holder falls', () => {
    for (const pilots of [1, 3]) {
      const w = new World(makeRunConfig({ seed: 3, bell: 'warden', players: Array.from({ length: pilots }, () => ({ ship: 'spark' as const })) }));
      expect(w.hasBell(w.nextBoss()!)).toBe(true);
      const boss = meet(w, 0);
      expect(boss.kind).toBe('warden');
      expect(w.events).toContainEqual(expect.objectContaining({ t: 'boss', bell: true }));
      expect(w.hasBell(boss)).toBe(true);

      const caches = () => w.pickups.filter((p) => p.kind === 'cache').length;
      const before = caches();
      w.killEnemy(boss, false, 0);
      expect(w.bellBack).toBe(true);
      expect(w.hasBell(boss)).toBe(false);
      expect(caches() - before).toBe(2 * pilots);

      w.spawnEnemy('drifter', w.players[0]!.x + 200, w.players[0]!.y);
      const drifter = w.enemies.at(-1)!;
      expect(drift(w, BELL_RINGS_IN - 0.1).some((ev) => ev.t === 'bell')).toBe(false);
      const heard = drift(w, 0.2).filter((ev) => ev.t === 'bell');
      expect(heard).toHaveLength(1);
      expect(drifter.dead).toBe(true);
      expect(drift(w, 1).some((ev) => ev.t === 'bell')).toBe(false);
    }
  });

  it('changes nothing about any other captain', () => {
    const w = new World(makeRunConfig({ seed: 3, bell: 'hydra' }));
    const boss = meet(w, 0);
    const before = w.pickups.filter((p) => p.kind === 'cache').length;
    w.killEnemy(boss, false, 0);
    expect(w.pickups.filter((p) => p.kind === 'cache').length - before).toBe(1);
    expect(w.bellBack).toBe(false);
    expect(drift(w, 2).some((ev) => ev.t === 'bell')).toBe(false);
  });
});

describe('who has the bell', () => {
  const lost = (kind: EnemyKind, over: Partial<World> = {}): RunResult => {
    const w = new World(makeRunConfig({ seed: 3, bell: kind }));
    meet(w, BOSS_SCHEDULE.findIndex((s) => s.kind === kind || s.understudy.kind === kind));
    for (const p of w.players) p.alive = false;
    return resultFromWorld(Object.assign(w, { gameOver: true }, over));
  };

  it('goes to the captain in whose fight the ship was lost, and to nobody else', () => {
    expect(lost('hydra').fellTo).toBe('hydra');
    // Not when the storm was outlasted, nor when the captain fell first, nor for quitting.
    expect(lost('hydra', { victory: true }).fellTo).toBeUndefined();
    expect(lost('hydra', { boss: null }).fellTo).toBeUndefined();
    const w = new World(makeRunConfig({ seed: 3 }));
    meet(w, 0);
    expect(resultFromWorld(w).fellTo).toBeUndefined();
  });

  it('is taken once, won back once, and pays for coming home', () => {
    const save = defaultSave();
    const first = applyRun(save, run({ fellTo: 'warden' }), new Rng(1));
    expect(first.bell).toEqual({ back: null, taken: 'The Warden', from: null });
    expect(save.bell).toEqual({ by: 'warden', won: 0 });
    // Beaten by the same captain again: nothing new to tell.
    expect(applyRun(save, run({ fellTo: 'warden' }), new Rng(1)).bell).toBeNull();

    const home = applyRun(save, run({ bellBack: 'warden', bossesKilled: ['warden'] }), new Rng(1));
    expect(home.bell).toEqual({ back: 'The Warden', taken: null, from: null });
    expect(home.rewards).toContainEqual({ label: 'The bell is home', amount: BELL_CORES });
    expect(home.achievements.map((a) => a.id)).toContain('bell');
    expect(save.bell).toEqual({ by: null, won: 1 });
  });

  it('can be won back and lost again in one run, and changes hands between captains', () => {
    const save = defaultSave();
    save.bell.by = 'warden';
    expect(applyBell(save, { bellBack: 'warden', fellTo: 'loom' })).toEqual({ back: 'The Warden', taken: 'Madame Loom', from: null });
    expect(save.bell).toEqual({ by: 'loom', won: 1 });
    expect(applyBell(save, { fellTo: 'voidheart' })).toMatchObject({ back: null, from: 'Madame Loom' });
    expect(save.bell).toEqual({ by: 'voidheart', won: 1 });
    // A run that was left open: by the time the Warden loses it, the Void Heart has long had it off him at cards.
    expect(applyBell(save, { bellBack: 'warden' })).toEqual({ back: 'The Warden', taken: null, from: null });
    expect(save.bell).toEqual({ by: null, won: 2 });
    expect(applyBell(save, { bellBack: 'warden' })).toBeNull();
  });

  it('counts on a Coffee Break, but not in the Daily or with other house rules', () => {
    const save = defaultSave();
    expect(applyRun(save, run({ daily: true, dailyDate: '2026-06-01', fellTo: 'hydra' }), new Rng(1)).bell).toBeNull();
    expect(applyHouse(save, run({ house: ['dark'], fellTo: 'hydra' })).bell).toBeNull();
    expect(save.bell.by).toBeNull();
    expect(applyHouse(save, run({ house: ['coffee'], fellTo: 'hydra' })).bell!.taken).toBe('The Hydra');
    expect(applyHouse(save, run({ house: ['coffee'], bellBack: 'hydra' })).rewards).toContainEqual({ label: 'The bell is home', amount: BELL_CORES });
    expect(save.bell).toEqual({ by: null, won: 1 });
  });

  it('survives a save that somebody has been at', () => {
    expect(normalizeBell(undefined)).toEqual({ by: null, won: 0 });
    expect(normalizeBell({ by: 'facetius', won: -3 })).toEqual({ by: null, won: 0 });
    expect(normalizeBell({ by: 'magpie', won: 2.7 })).toEqual({ by: 'magpie', won: 2 });
    expect(migrate({ ...defaultSave(), bell: { by: 'loom', won: 4 } }).bell).toEqual({ by: 'loom', won: 4 });
  });
});

describe('the bell on screen and in a dare', () => {
  it('names the rematch and the gate it is at', () => {
    const save = defaultSave();
    expect(bellCall(save)).toBe('');
    expect(bellResultHtml(null, save)).toBe('');
    const taken = applyBell(save, { fellTo: 'hydra' });
    expect(bellCall(save)).toBe('The Hydra has your bell');
    expect(bellResultHtml(taken, save)).toContain('at the second gate on your next run');
    const both = applyBell(save, { bellBack: 'hydra', fellTo: 'loom' });
    expect(bellCall(save)).toBe('Madame Loom has your bell');
    expect(bellResultHtml(both, save)).toMatch(/You won it back from the Hydra.*Madame Loom took it straight back/s);
  });

  it('travels with a dare, and leaves every other code as it was', () => {
    for (const bell of [...GATEKEEPERS, null]) {
      const dare = dareFrom(makeRunConfig({ seed: 9, ship: 'spark', bell, storm: 3, rank: 12 }), { at: [10, 40, 90, 200, 400, 700, 900, 1200, 1500], time: 95, score: 2000 })!;
      const back = decodeDare(encodeDare(dare))!;
      expect(back.bell).toBe(bell ?? undefined);
      expect(back.storm).toBe(3);
      expect(dareConfig(back).bell).toBe(bell);
    }
  });
});

describe('what a captain says with the bell on', () => {
  const facts: LaunchFacts = { ship: 'spark', mate: null, storm: 0, coop: false, daily: false, hour: 14, today: '2026-06-01' };
  const beat = (save: ReturnType<typeof defaultSave>, kind: string): void => {
    const w = Object.assign(new World(makeRunConfig({ seed: 5 })), { gameOver: true, boss: { kind, dead: false } });
    rememberRun(save, endingOf(w, false));
  };

  it('brings up the bell first and every other time, and only while wearing it', () => {
    const save = defaultSave();
    save.stats.runs = 4;
    beat(save, 'hydra');
    expect(recall(save, { ...facts, bell: 'hydra' }).captains.hydra).toEqual({ id: 'bell.hydra', lines: HAS_BELL.hydra });
    expect(recall(save, facts).captains.hydra!.lines).toBe(REMATCH.hydra.lost[0]);
    beat(save, 'hydra');
    expect(recall(save, { ...facts, bell: 'hydra' }).captains.hydra!.lines).toBe(REMATCH.hydra.lost[1]);
    beat(save, 'hydra');
    expect(recall(save, { ...facts, bell: 'hydra' }).captains.hydra!.id).toBe('bell.hydra');
  });

  it('has a line for every gatekeeper', () => {
    expect(Object.keys(HAS_BELL).sort()).toEqual([...GATEKEEPERS].sort());
  });
});
