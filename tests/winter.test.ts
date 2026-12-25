import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { defaultSave, migrate } from '../src/meta/save';
import { isWinter, lanternWeek } from '../src/meta/winter';
import { StoryDirector } from '../src/story/director';
import { STORY } from '../src/story/script';

const day = (month: number, d: number): Date => new Date(2026, month - 1, d, 12);

describe('Lantern Week', () => {
  it('runs from 18 December to 2 January, and all year or never for whoever wants that', () => {
    expect([day(12, 17), day(12, 18), day(12, 31), day(1, 2), day(1, 3), day(7, 24)].map(lanternWeek)).toEqual([false, true, true, true, false, false]);
    expect((['season', 'on', 'off'] as const).map((winter) => [isWinter({ winter }, day(12, 24)), isWinter({ winter }, day(7, 24))])).toEqual([[true, false], [true, true], [false, false]]);
  });

  it('comes by the calendar in every save, old ones too', () => {
    expect(defaultSave().settings.winter).toBe('season');
    expect(migrate({ settings: { music: 0.2 } }).settings.winter).toBe('season');
    expect(migrate({ settings: { winter: 'off' } }).settings.winter).toBe('off');
    expect(migrate({ settings: { winter: 'forever' } }).settings.winter).toBe('season');
  });

  it('the crew talks about it at the start of some runs, and only then', () => {
    const lines = STORY.barks.lantern_start.map((l) => l.text);
    const opens = (winter: boolean, seed: number): boolean => {
      const d = new StoryDirector(new Rng(seed));
      d.startRun({ ships: ['spark'], winter });
      for (let t = 0; t < 40; t += 0.1) {
        d.update(0.1);
        if (d.current && lines.includes(d.current.text)) return true;
      }
      return false;
    };
    const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
    const said = seeds.filter((s) => opens(true, s)).length;
    expect(said).toBeGreaterThan(5);
    expect(said).toBeLessThan(19);
    expect(seeds.some((s) => opens(false, s))).toBe(false);
  });
});
