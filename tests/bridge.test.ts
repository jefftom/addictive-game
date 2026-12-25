import { describe, expect, it } from 'vitest';
import { BOSS_SCHEDULE, ENEMIES, GATEKEEPERS } from '../src/game/content/enemies';
import { STANDS, TROPHY_KINDS, standFor, trophiesWon, trophyNews, windowSector } from '../src/meta/bridge';
import { applyHouse } from '../src/meta/house';
import { applyRun } from '../src/meta/progression';
import type { RunResult } from '../src/meta/result';
import { defaultSave } from '../src/meta/save';
import { BELL_RUNG, BRIDGE_QUIET, CAT_PETTED, FRIDGE_EMPTY, TROPHIES, type BridgeLine } from '../src/story/bridge';
import { resolveSpeaker } from '../src/story/director';
import { BOSS_IDS } from '../src/story/script';
import { awayHtml, bridgeHtml, emptySpotHtml, trophyNote, trophyUnlocks } from '../src/ui/bridge';

const run = (over: Partial<RunResult> = {}): RunResult => ({
  score: 20_000, time: 200, level: 9, kills: 300, elites: 1, bossesKilled: [], dashKills: 5, perfects: 1, gems: 200, maxCombo: 200, evolutions: 0,
  coresCollected: 0, hitsTaken: 3, longestNoHit: 30, maxWeapons: 3, victory: false, daily: false, ship: 'spark', hard: false, coreGain: 1, ...over,
});

describe('the shelf on the bridge', () => {
  it('has a spot for every captain there is, and something to say about each', () => {
    expect([...TROPHY_KINDS].sort()).toEqual([...BOSS_IDS].sort());
    for (const kind of TROPHY_KINDS) expect(TROPHIES[kind as keyof typeof TROPHIES].lines.length).toBeGreaterThan(1);
  });

  it('gets something the first time, then better stands, and says so once', () => {
    const save = defaultSave();
    expect(trophiesWon(save)).toBe(0);
    const first = applyRun(save, run({ finds: { 'captain:warden': 1, 'enemy:mite': 40 } }));
    expect(first.trophies).toEqual([{ kind: 'warden', stand: 1 }]);
    expect(applyRun(save, run({ finds: { 'captain:warden': 1 } })).trophies).toEqual([]);
    expect(trophiesWon(save)).toBe(1);
    save.guide.seen['captain:warden'] = STANDS[1].at - 1;
    expect(applyRun(save, run({ finds: { 'captain:warden': 1 } })).trophies).toEqual([{ kind: 'warden', stand: 2 }]);
    expect(applyRun(save, run()).trophies).toEqual([]);
    expect(STANDS.map((s) => standFor(s.at))).toEqual([1, 2, 3]);
    expect(standFor(0)).toBe(0);
  });

  it('counts the captains of a Coffee Break, and nothing else out of one', () => {
    const save = defaultSave();
    const finds = { 'captain:hydra': 1, 'enemy:mite': 9 };
    const sum = applyHouse(save, run({ house: ['coffee'], finds }));
    expect(sum.trophies).toEqual([{ kind: 'hydra', stand: 1 }]);
    expect(sum.discoveries.map((d) => d.key)).toEqual(['captain:hydra']);
    expect(save.guide.seen).toEqual({ 'captain:hydra': 1 });
    // Other house rules can make a captain a walkover.
    const other = defaultSave();
    expect(applyHouse(other, run({ house: ['coffee', 'dark'], finds })).trophies).toEqual([]);
    expect(other.guide.seen).toEqual({});
  });

  it('looks out on the furthest sector a captain let the ship into', () => {
    const save = defaultSave();
    expect(windowSector(save)).toBe(0);
    BOSS_SCHEDULE.forEach((s, i) => {
      // Whoever holds the gate, usual captain or understudy.
      save.guide.seen[`captain:${i % 2 ? s.kind : s.understudy.kind}`] = 1;
      expect(windowSector(save)).toBe(i + 1);
    });
  });

  it('knows what is new even when a save arrives with nothing in it', () => {
    expect(trophyNews(defaultSave(), undefined)).toEqual([]);
  });
});

describe('what the bridge shows', () => {
  it('keeps to itself who has not been met', () => {
    const html = bridgeHtml(defaultSave(), [], 0);
    for (const kind of GATEKEEPERS) {
      expect(html).not.toContain(ENEMIES[kind].name);
      expect(emptySpotHtml(kind)).not.toContain(ENEMIES[kind].name);
      expect(html).not.toContain(TROPHIES[kind as keyof typeof TROPHIES].name);
    }
    expect(emptySpotHtml('hydra')).toContain('second gate');
    expect(emptySpotHtml('facetius')).toContain('Overtime');
  });

  it('says how far the next stand is, until there is none', () => {
    const save = defaultSave();
    save.guide.seen['captain:warden'] = 1;
    expect(trophyNote(save, 'warden')).toBe('The Warden, beaten 1 time. 4 more for a silver stand.');
    save.guide.seen['captain:warden'] = 14;
    expect(trophyNote(save, 'warden')).toBe('The Warden, beaten 14 times. 1 more for a gold stand.');
    save.guide.seen['captain:warden'] = 15;
    expect(trophyNote(save, 'warden')).toBe('The Warden, beaten 15 times.');
  });

  it('has an empty hook while a captain has the bell', () => {
    const save = defaultSave();
    expect(bridgeHtml(save, [], 0)).not.toContain('BACK SOON');
    save.bell.by = 'hydra';
    expect(bridgeHtml(save, [], 0)).toContain('BACK SOON');
    expect(awayHtml(save)).toContain('signed by the Hydra, who will be at the second gate');
  });

  it('tells the results screen in a line', () => {
    expect(trophyUnlocks([])).toEqual([]);
    const [fresh, silver] = trophyUnlocks([{ kind: 'warden', stand: 1 }, { kind: 'loom', stand: 2 }]);
    expect(fresh).toContain('The List, from the Warden.');
    expect(silver).toContain('SILVER STAND');
  });

  it('gives everybody lines that fit, in their own voice', () => {
    const all: BridgeLine[] = [...Object.values(TROPHIES).flatMap((t) => t.lines), ...BELL_RUNG, ...CAT_PETTED, ...BRIDGE_QUIET, FRIDGE_EMPTY];
    expect(new Set(all.map((l) => l.text)).size).toBe(all.length);
    for (const { speaker, text } of all) {
      const { id } = resolveSpeaker(speaker, 'spark');
      expect(text.length, text).toBeLessThanOrEqual(72);
      if (speaker === '@villain') expect(text).toBe(text.toUpperCase());
      if (id === 'gauge') expect(text).not.toContain('!');
      if (id === 'biscuit') expect(text).toMatch(/^Mrrp/);
      if (speaker === '@ai') expect(text).toMatch(/\d+\/10\.$/);
    }
  });
});
