import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Chase, RIVALS, applyBoard } from '../src/meta/board';
import { CALL_SIGNS, NAME_MAX, cleanName, everyone, freeName, freeSeat, freshlyPassed, isMate, ladder, mateClose, mates, nameOf, overtakenBy, swapChairs } from '../src/meta/captains';
import { FRIDGE_ROOM, fridge, pin } from '../src/meta/fridge';
import { applyRun } from '../src/meta/progression';
import type { RunResult } from '../src/meta/result';
import { defaultSave, migrate, type SaveData } from '../src/meta/save';
import { atSeat, seatKey, takeSeat } from '../src/meta/seat';
import { memoryStorage } from '../src/platform/storage';
import { PASSED_MATE, passedMate } from '../src/story/crewmates';
import { characterById } from '../src/story/director';
import { boardGoal, boardHtml, boardResultHtml } from '../src/ui/board';

function somebody(name: string, seat: number, best = 0): SaveData {
  const save = defaultSave();
  save.captain = { id: name.toLowerCase(), name, seat, saw: {} };
  save.board.best = save.stats.bestScore = best;
  return save;
}

function household(mine: number, ...others: number[]): SaveData {
  const save = somebody('Waffle', 0, mine);
  save.crew = others.map((best, i) => somebody(['Pickle', 'Moose', 'Nova'][i]!, i + 1, best));
  return save;
}

function flown(over: Partial<RunResult>): RunResult {
  return {
    score: 12000,
    time: 150,
    level: 10,
    kills: 400,
    elites: 2,
    bossesKilled: [],
    dashKills: 20,
    perfects: 4,
    gems: 380,
    maxCombo: 80,
    evolutions: 0,
    coresCollected: 6,
    hitsTaken: 9,
    longestNoHit: 40,
    maxWeapons: 2,
    victory: false,
    daily: false,
    ship: 'spark',
    hard: false,
    coreGain: 1,
    ...over,
  };
}

describe('captains who share a device', () => {
  it('come out of the save as they went in, everybody in a chair of their own', () => {
    const save = household(5000, 7000, 9000);
    save.crew[0]!.cores = 123;
    const out = migrate(JSON.parse(JSON.stringify(save)));
    expect(out.crew.map((c) => [nameOf(c), c.captain.seat, c.stats.bestScore])).toEqual([['Pickle', 1, 7000], ['Moose', 2, 9000]]);
    expect(out.crew[0]!.cores).toBe(123);
    // Four in one chair, one of whom brought friends: nobody is lost and nobody shares.
    const crowd = { ...save, crew: [1, 2, 3].map(() => ({ ...somebody('Echo', 0), crew: [somebody('Nobody', 1)] })) };
    const seated = migrate(JSON.parse(JSON.stringify(crowd)));
    expect(everyone(seated).map((c) => c.captain.seat)).toEqual([0, 1, 2, 3]);
    expect(seated.crew.every((c) => c.crew.length === 0)).toBe(true);
    expect(migrate({ ...JSON.parse(JSON.stringify(save)), crew: 'everybody', captain: 7 }).crew).toEqual([]);
  });

  it('swap chairs without anybody getting lost', () => {
    const save = household(5000, 7000, 9000);
    const moose = save.crew[1]!;
    const now = swapChairs(save, moose);
    expect(now).toBe(moose);
    expect(everyone(now).map(nameOf)).toEqual(['Waffle', 'Pickle', 'Moose']);
    expect(save.crew).toEqual([]);
    expect(freeSeat(now)).toBe(3);
    expect(() => JSON.stringify(now)).not.toThrow();
  });

  it('hear who went past them while they were away, once', () => {
    let save = household(5000, 7000, 3000);
    save = swapChairs(save, save.crew[1]!);
    save.stats.bestScore = 6000;
    const back = swapChairs(save, save.crew.find((c) => nameOf(c) === 'Waffle')!);
    // Pickle was ahead already.
    expect(overtakenBy(back).map((m) => m.name)).toEqual(['Moose']);
    const other = swapChairs(back, back.crew.find((c) => nameOf(c) === 'Pickle')!);
    expect(overtakenBy(swapChairs(other, back))).toEqual([]);
  });

  it('keep postcards and the run left open apart, and the first chair where they always were', () => {
    const at = memoryStorage();
    const card = { img: 'data:image/jpeg;base64,/9j/AAAA', text: 'hello' };
    expect(seatKey('x')).toBe('x');
    pin(card, at);
    atSeat(2, () => {
      expect(fridge(at)).toEqual([]);
      pin({ ...card, text: 'mine' }, at);
    });
    expect(fridge(at).map((c) => c.text)).toEqual(['hello']);
    takeSeat(2);
    expect(fridge(at).map((c) => c.text)).toEqual(['mine']);
    takeSeat(0);
    expect(() => atSeat(1, () => { throw new Error('oops'); })).toThrow();
    expect(seatKey('x')).toBe('x');
  });

  it('never fill the device with postcards until there is no room for the save', () => {
    const at = memoryStorage();
    const card = { img: `data:image/jpeg;base64,${'A'.repeat(190_000)}`, text: '' };
    const hung = [0, 1, 2, 3].map((n) => atSeat(n, () => Array.from({ length: FRIDGE_ROOM }, () => pin(card, at)).filter(Boolean).length));
    expect(hung[0]).toBe(FRIDGE_ROOM);
    expect(hung.reduce((a, b) => a + b)).toBe(15);
  });

  it('have names that are short, clean and their own', () => {
    expect(cleanName('  Ada   L. ')).toBe('Ada L.');
    expect(cleanName('<b>"Zoë"</b>')).toBe('bZoë/b');
    expect(cleanName('🦊🦊🦊🦊🦊🦊🦊🦊🦊🦊🦊🦊🦊🦊')).toBe('🦊'.repeat(NAME_MAX));
    expect(cleanName(7)).toBe('');
    const save = household(0, 0, 0, 0), rng = new Rng(4);
    for (let i = 0; i < 60; i++) expect(['Waffle', 'Pickle', 'Moose', 'Nova', 'Turbo']).not.toContain(freeName(save, rng, 'Turbo'));
    expect(CALL_SIGNS.every((n) => cleanName(n) === n)).toBe(true);
  });
});

describe("the others' best scores", () => {
  it('stand between the crew, and are overtaken in a run like anybody else', () => {
    const save = household(1000, 7000, 0);
    const all = ladder(save);
    expect(all).toHaveLength(RIVALS.length + 1);
    expect(all.map((r) => r.score)).toEqual(all.map((r) => r.score).sort((a, b) => a - b));
    const c = new Chase(null, all);
    const passed: string[] = [];
    for (let s = 0; s <= 8000; s += 100) {
      const r = c.frame(s / 100, s, 0.1);
      if (r) passed.push(r.short);
    }
    expect(passed).toEqual(all.filter((r) => r.score < 8000).map((r) => r.short));
    expect(passed).toContain('PICKLE');
    expect(new Chase(null).hud.against).toBe('BEST');
  });

  it("race today's Daily against today's Dailies", () => {
    const save = household(1000, 7000, 5000);
    save.crew[1]!.daily.best['2026-12-25'] = 4000;
    expect(mates(save, '2026-12-25').map((m) => [m.name, m.score])).toEqual([['Moose', 4000]]);
    expect(ladder(save, '2026-12-25').filter(isMate)).toHaveLength(1);
  });

  it('take no place and no cores from the crew', () => {
    const alone = somebody('Waffle', 0), shared = household(0, 7000, 9000);
    expect({ ...applyBoard(shared, 20_000) }).toEqual({ ...applyBoard(alone, 20_000) });
    expect(shared.board).toEqual(alone.board);
    expect(shared.cores).toBe(alone.cores);
  });

  it('are a reason to go again when they were close', () => {
    const save = household(1000, 7000);
    expect(mateClose(save, 6800)).toBe('201 points short of beating Pickle.');
    expect(mateClose(save, 7000)).toBe('1 point short of beating Pickle.');
    expect(mateClose(save, 3000)).toBeNull();
    save.stats.bestScore = 8000;
    expect(mateClose(save, 6800)).toBeNull();
  });

  it('hang on the Fleet Board with a name that cannot be markup', () => {
    const save = household(8000, 7000, 90_000);
    save.crew[0]!.captain.name = '<i>';
    const html = boardHtml(save);
    expect(html.match(/class="board-row/g)).toHaveLength(RIVALS.length + 3);
    expect(html).not.toContain('<i>');
    expect(html).toContain('<b>Waffle</b>');
    expect(html.indexOf('<b>Moose</b>')).toBeLessThan(html.indexOf('<b>Waffle</b>'));
    expect(html.indexOf('<b>Waffle</b>')).toBeLessThan(html.indexOf('&lt;i&gt;'));
    const mate = household(5000, 5100);
    expect(boardGoal(mate)).toContain('101 more beats Pickle');
  });

  it('are beaten in the Daily by a Daily, and alone', () => {
    const day = '2026-12-25', save = household(20_000, 50_000);
    save.crew[0]!.daily.best[day] = 3000;
    const sum = applyRun(save, flown({ score: 8000, daily: true, dailyDate: day }), new Rng(1), day);
    expect(sum.among).toEqual({ was: 0, day });
    expect(freshlyPassed(save, 8000, sum.among!).map((m) => m.name)).toEqual(['Pickle']);
    const html = boardResultHtml(sum.board, save, sum.among);
    expect(html).toMatch(/mate beaten.*best in this Daily.*3,000/);
    expect(html).not.toContain('42,001 to go');
    expect(mateClose(save, 2900, day)).toBeNull(); // beaten a moment ago
    save.daily.best = {};
    expect(mateClose(save, 2900, day)).toBe('101 points short of beating Pickle.');

    // A squad's best is no measure for somebody who flew alone.
    const squad = household(5000, 45_000);
    squad.board.best = 44_000;
    expect(boardGoal(squad)).toContain('16,001 more beats Lt. Prudence Gauge');
    squad.crew[0]!.stats.bestScore = 5400;
    expect(boardGoal(squad)).toContain('5,401 on your own beats Pickle');
  });

  it('are news on the results screen only on the run that beat them', () => {
    const save = household(1000, 7000, 90_000);
    const first = boardResultHtml(applyBoard(save, 8000), save, { was: 1000, day: null });
    expect(first).toContain('<b>Pickle</b>');
    expect(first).toMatch(/mate beaten.*Beaten!/);
    expect(first).toContain('82,001 to go');
    const again = boardResultHtml(applyBoard(save, 8000), save, { was: 8000, day: null });
    expect(again).not.toContain('Pickle');
    // Moose is in the squad, for all the board knows.
    expect(boardResultHtml(applyBoard(save, 8000), save)).not.toMatch(/Pickle|Moose/);
  });
});

describe('what the crew says about it', () => {
  it('fits on the comms panel with the longest name there is, in the voice it is said in', () => {
    for (const { speaker, text } of PASSED_MATE) {
      expect(characterById(speaker), speaker).toBeTruthy();
      expect(text.replaceAll('{who}', 'M'.repeat(NAME_MAX)).length, text).toBeLessThanOrEqual(72);
      expect(text).toContain('{who}');
    }
    const said = Array.from({ length: 200 }, (_, i) => passedMate(new Rng(i + 1), 'Pickle'));
    expect(new Set(said.map((l) => l.speaker)).size).toBe(PASSED_MATE.length);
    for (const { speaker, text } of said) {
      if (speaker === 'facetius') expect(text).toBe(text.toUpperCase());
      if (speaker === 'nocturne') expect(text).toBe(text.toLowerCase());
    }
  });
});
