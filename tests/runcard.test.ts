import { describe, expect, it } from 'vitest';
import { makeRunConfig } from '../src/game/runconfig';
import type { GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { dailyInfo } from '../src/meta/daily';
import { resultFromWorld } from '../src/meta/result';
import { RunTape, marksLabel, runCard } from '../src/meta/runcard';

const hurt = { t: 'hurt', dmg: 5, x: 0, y: 0, pid: 0 } as GameEvent;
const captain = { t: 'bossdead', x: 0, y: 0, name: 'The Warden' } as GameEvent;

function tapeOf(...events: [number, GameEvent?][]): { tape: RunTape; w: World } {
  const w = new World(makeRunConfig({ seed: 5 }));
  const tape = new RunTape();
  for (const [time, ev] of events) {
    w.time = time;
    w.events.length = 0;
    if (ev) w.events.push(ev);
    tape.frame(w);
  }
  return { tape, w };
}

describe('run card', () => {
  it('keeps one mark per minute, and a captain outranks a hit', () => {
    const { tape } = tapeOf([5], [70, hurt], [185, hurt], [190, captain], [200, hurt], [250]);
    expect(tape.marks(250, true)).toEqual(['clean', 'hit', 'clean', 'captain', 'lost', 'none', 'none', 'none', 'none', 'none']);
    expect(tape.marks(250, false)[4]).toBe('clean');
  });

  it('a won run has ten flown minutes, whatever Overtime does', () => {
    const { tape } = tapeOf([30], [610, hurt], [700, hurt]);
    expect(tape.marks(700, false)).toEqual(Array(10).fill('clean'));
  });

  it('writes a Daily card two players can compare', () => {
    const { tape, w } = tapeOf([10], [65, hurt]);
    w.score = 12345;
    const r = { ...resultFromWorld(w), daily: true, dailyDate: '2026-12-24', maxCombo: 42 };
    const text = runCard(r, tape.marks(r.time, true));
    expect(text.split('\n')).toEqual([
      `SHARDSTORM · Daily 2026-12-24 · ${dailyInfo('2026-12-24').modifier.name}`,
      '🟦💥⬛⬛⬛⬛⬛⬛⬛⬛',
      '01:05 · 12,345 pts · 42 combo',
      'Glimmer of Hope',
    ]);
  });

  it('marks wins and Storm Levels, and leaves the ship out for a squad', () => {
    const { tape, w } = tapeOf([600]);
    const r = { ...resultFromWorld(w), victory: true, storm: 4 };
    const solo = runCard(r, tape.marks(600, false));
    expect(solo).toContain('SHARDSTORM · Victory');
    expect(solo).toContain('🏆 10:00');
    expect(solo).toContain('Storm Level 4');
    expect(runCard({ ...r, bossesKilled: ['warden', 'hydra'] }, []).split('\n').at(-1)).toBe('Glimmer of Hope · Storm Level 4 · 2 captains beaten');
    expect(runCard({ ...r, players: 3 }, [])).toContain('Co-op · 3 pilots');
    expect(solo).not.toContain('helping');
    expect(runCard({ ...r, assisted: true }, [])).toContain('Storm Level 4 · with a helping hand');
    expect(runCard({ ...r, players: 3, storm: 0 }, []).split('\n')).toHaveLength(3);
  });

  it('is described in words for screen readers', () => {
    expect(marksLabel(['clean', 'clean', 'hit', 'captain', 'lost', 'none'])).toBe(
      'Minute by minute: 2 minutes without a hit, 1 minute with hits, 1 captain beaten, lost in minute 5',
    );
  });
});
