import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Chase, PACE_STEP, PaceTape, RIVALS, applyBoard, boardPlace, nextRival, normalizeBoard, normalizePace, paceLead, passedBy, rivalCores } from '../src/meta/board';
import { applyRun } from '../src/meta/progression';
import type { RunResult } from '../src/meta/result';
import { defaultSave, migrate } from '../src/meta/save';
import { StoryDirector, characterById } from '../src/story/director';
import { boardGoal, boardHtml, boardResultHtml, ordinal } from '../src/ui/board';

const run = (over: Partial<RunResult> = {}): RunResult => ({
  score: 20_000, time: 100, level: 9, kills: 300, elites: 1, bossesKilled: [], dashKills: 5, perfects: 1, gems: 200, maxCombo: 200, evolutions: 0,
  coresCollected: 0, hitsTaken: 3, longestNoHit: 30, maxWeapons: 3, victory: false, daily: false, ship: 'spark', hard: false, coreGain: 1, ...over,
});

describe('the Fleet Board', () => {
  it('is a ladder of story characters, each with something to say', () => {
    expect(new Set(RIVALS.map((r) => r.id)).size).toBe(RIVALS.length);
    RIVALS.forEach((r, i) => {
      expect(characterById(r.id), r.id).toBeDefined();
      expect(r.score).toBeGreaterThan(RIVALS[i - 1]?.score ?? 0);
      for (const line of [r.boast, r.passed]) expect(line.length).toBeLessThanOrEqual(80);
    });
    // Nocturne only ever whispers.
    const n = RIVALS.find((r) => r.id === 'nocturne')!;
    expect(n.boast + n.passed).toBe((n.boast + n.passed).toLowerCase());
  });

  it('counts a tie as not beaten yet', () => {
    const first = RIVALS[0]!;
    expect(passedBy(first.score)).toBe(0);
    expect(passedBy(first.score + 1)).toBe(1);
    expect(boardPlace(0)).toBe(RIVALS.length + 1);
    expect(boardPlace(RIVALS.at(-1)!.score + 1)).toBe(1);
    expect(nextRival(0)).toBe(first);
    expect(nextRival(1e9)).toBeNull();
  });

  it('pays for each place once, whatever later runs do', () => {
    const save = defaultSave();
    const a = applyBoard(save, 8_000);
    expect(a.fresh.map((r) => r.id)).toEqual(['biscuit', 'static', 'wink']);
    expect(a.cores).toBe(rivalCores(0) + rivalCores(1) + rivalCores(2));
    expect(applyBoard(save, 5_000)).toMatchObject({ cores: 0, fresh: [], place: RIVALS.length - 1 });
    expect(save.board).toEqual({ best: 8_000, paid: 3 });
    expect(applyBoard(save, 17_000).fresh.map((r) => r.id)).toEqual(['gasket']);
  });

  it('books the reward, the place and the achievement with the run', () => {
    const save = defaultSave();
    const sum = applyRun(save, run({ score: 10_000_001 }), new Rng(1));
    expect(sum.board).toMatchObject({ place: 1, next: null });
    expect(sum.rewards.find((l) => l.label.startsWith('Fleet Board'))?.amount).toBe(sum.board.cores);
    expect(save.achievements['digits']).toBeTruthy();
  });

  it('starts older saves on the place they had already earned, unpaid', () => {
    const { board: _, pace: __, ...old } = { ...defaultSave(), stats: { ...defaultSave().stats, bestScore: 20_000 }, coop: { ...defaultSave().coop, best: { '2': 40_000 } } };
    const save = migrate(old);
    expect(save.board).toEqual({ best: 40_000, paid: 5 });
    expect(save.pace).toEqual({});
    expect(applyBoard(save, 30_000).cores).toBe(0);
  });

  it('cannot be paid ahead of its best score by a damaged save', () => {
    expect(normalizeBoard({ best: 'x', paid: 99 }, defaultSave())).toEqual({ best: 0, paid: 0 });
    expect(normalizePace({ '1': { at: [1, 'x'], time: 5, score: 5 }, '9': { at: [], time: 1, score: 1 } })).toEqual({});
  });
});

describe('pace against the best run', () => {
  const line = { at: [100, 300, 600, 1000], time: 45, score: 1200 };

  it('marks the score on a steady clock, however long the frames are', () => {
    const t = new PaceTape();
    t.frame(PACE_STEP - 1, 50);
    t.frame(PACE_STEP, 100.4);
    t.frame(PACE_STEP * 3 + 1, 500);
    expect(t.at).toEqual([100, 500, 500]);
  });

  it('reads as seconds: when did that run have this score?', () => {
    expect(paceLead(line, 30, 600)).toBeCloseTo(0);
    expect(paceLead(line, 30, 800)).toBeCloseTo(5);
    expect(paceLead(line, 35, 450)).toBeCloseTo(-10);
    expect(paceLead(line, 40, 1100)).toBeCloseTo(2.5);
  });

  it('stays quiet at the start, once the best is beaten, and when that run is over', () => {
    expect(paceLead(line, 10, 100)).toBeNull();
    expect(paceLead(line, 40, 1200)).toBeNull();
    expect(paceLead(line, 45, 900)).toBeNull();
  });

  it('keeps the line of the best run only, by pilot count', () => {
    const save = defaultSave();
    applyRun(save, run({ score: 5_000, pace: [100, 4_000] }), new Rng(1));
    applyRun(save, run({ score: 4_000, pace: [90, 3_000] }), new Rng(1));
    expect(save.pace['1']).toEqual({ at: [100, 4_000], time: 100, score: 5_000 });
    applyRun(save, run({ score: 9_000, players: 2, pace: [300] }), new Rng(1));
    expect(save.pace['2']?.score).toBe(9_000);
    expect(save.pace['1']?.score).toBe(5_000);
    expect(migrate(JSON.parse(JSON.stringify(save))).pace).toEqual(save.pace);
  });
});

describe('the climb during a run', () => {
  it('reports each overtake once, and the highest when several fall together', () => {
    const c = new Chase(null);
    expect(c.frame(1, 500, 0.016)).toBeNull();
    expect(c.hud).toMatchObject({ next: RIVALS[0], k: 0.5, lead: null });
    expect(c.frame(2, 1_001, 0.016)?.id).toBe('biscuit');
    expect(c.hud.passedT).toBeGreaterThan(0);
    expect(c.frame(3, 1_002, 0.016)).toBeNull();
    expect(c.frame(4, 20_000, 0.016)?.id).toBe('gasket');
    c.frame(9, 20_000, 5);
    expect(c.hud.passedT).toBe(0);
    expect(c.hud.next?.id).toBe('warden');
  });

  it('has nobody left to chase at the top', () => {
    const c = new Chase(null);
    expect(c.frame(1, 1e8, 0.016)?.id).toBe('facetius');
    expect(c.hud).toMatchObject({ next: null, k: 1 });
  });

  it('lets the beaten rival call in, but never a queue of them', () => {
    const d = new StoryDirector(new Rng(3));
    d.startRun({ ships: ['spark'], opening: false });
    d.signal({ kind: 'rival', speaker: 'gasket', text: 'Fine flying!' });
    expect(d.current).toMatchObject({ source: 'rival', text: 'Fine flying!', speaker: { id: 'gasket' } });
    for (let i = 0; i < 20; i++) d.signal({ kind: 'rival', speaker: 'static', text: `n${i}` });
    for (let t = 0; t < 40; t++) d.update(0.5);
    expect(d.consumeShown().filter((m) => m.source === 'rival').length).toBeLessThanOrEqual(1 + d.config.maxRareQueue);
  });
});

describe('board markup', () => {
  it('slots the player in between the scores around them', () => {
    const save = defaultSave();
    expect(boardGoal(save)).toBe('');
    applyBoard(save, 20_000);
    const html = boardHtml(save);
    expect(html.match(/class="board-row/g)).toHaveLength(RIVALS.length + 1);
    expect([...html.matchAll(/class="board-place">(\d+)</g)].map((m) => Number(m[1]))).toEqual(Array.from({ length: RIVALS.length + 1 }, (_, i) => i + 1));
    expect(boardGoal(save)).toContain('12,001 more beats The Warden');
  });

  it('shows who is next and who was beaten after a run', () => {
    const save = defaultSave();
    const alone = { was: 0, day: null }, html = boardResultHtml(applyBoard(save, 20_000), save, alone);
    expect(html).toContain('12,001 to go');
    expect(html).toContain('Beaten!');
    expect(boardResultHtml(applyBoard(save, 20_000), save, alone)).not.toContain('Beaten!');
    expect(boardResultHtml(applyBoard(save, 10), save)).toContain('Your squad, this run');
  });

  it('spells places', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 18, 21].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '18th', '21st']);
  });
});
