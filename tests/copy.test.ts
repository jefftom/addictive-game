import { describe, expect, it } from 'vitest';
import { packCaptain, unpackCaptain, type Captain } from '../src/meta/copy';
import { currentStreak } from '../src/meta/daily';
import { fillFridge, fridge } from '../src/meta/fridge';
import { rankXpNeeded } from '../src/meta/rank';
import { defaultSave, type SaveData } from '../src/meta/save';
import { memoryStorage, safeStorage } from '../src/platform/storage';

const CARD = { img: 'data:image/jpeg;base64,/9j/AAAA', text: 'Postcard: greetings from the Garnet Nebula. "Lovely," writes Gauge.' };

function captain(change: Partial<SaveData> = {}): Captain {
  const save = { ...defaultSave(), rank: 12, cores: 345, ...change };
  save.stats = { ...save.stats, runs: 41, bestScore: 1_234_567 };
  save.achievements = { firstBlood: 20261001 };
  return { save, cards: [CARD] };
}

/** The same envelope with other contents, as somebody would make who knows how. */
function forged(change: (save: Record<string, unknown>) => void): string {
  const { save, cards } = captain();
  change(save as unknown as Record<string, unknown>);
  return packCaptain({ save, cards });
}

describe('a captain in a file', () => {
  it('comes out as it went in', () => {
    const out = unpackCaptain(packCaptain(captain())) as Captain;
    expect(out.save).toMatchObject({ rank: 12, cores: 345, achievements: { firstBlood: 20261001 } });
    expect(out.save.stats).toEqual(captain().save.stats);
    expect(out.cards).toEqual([CARD]);
  });

  it('survives a trip through a mail program that adds lines around it', () => {
    expect(unpackCaptain(`\r\n${packCaptain(captain())}\r\n\r\n`)).toMatchObject({ save: { rank: 12 } });
  });

  it('is refused when it was damaged on the way, or is not one', () => {
    const text = packCaptain(captain());
    expect(unpackCaptain(text.slice(0, -40))).toBe('none');
    expect(unpackCaptain(text.replace('345', '999'))).toBe('none');
    for (const junk of ['', 'hello', '{}', '[]', 'null', JSON.stringify(captain().save)]) expect(unpackCaptain(junk), junk).toBe('none');
  });

  it('is refused by an older game than the one that wrote it', () => {
    expect(unpackCaptain(forged((s) => { s['version'] = 99; }))).toBe('newer');
  });

  it('cannot bring markup along, nor numbers that would stop the game', () => {
    const out = unpackCaptain(forged((s) => {
      s['achievements'] = { '<img src=x onerror=alert(1)>': '"><script>' };
      s['cores'] = 'lots';
      s['stats'] = { runs: null, bestScore: '<b>9</b>' };
      s['history'] = [null, { score: 5, time: 60, date: '2026-10-01', daily: false }, { score: 'x' }];
      s['missions'] = [null, 7];
    })) as Captain;
    expect(JSON.stringify(out.save)).not.toMatch(/[<>`]/);
    expect(out.save.cores).toBe(0);
    expect(out.save.stats).toEqual(defaultSave().stats);
    expect(out.save.history).toHaveLength(1);
    expect(out.save.missions).toEqual([]);
  });

  it('is mended where the title screen would trip over it', () => {
    const out = unpackCaptain(forged((s) => {
      s['daily'] = { last: 7, streak: 3, best: null };
      s['rank'] = 3;
      s['rankXp'] = 1e300;
      s['workshop'] = { hull: 'max', guns: 2 };
      s['history'] = [{ score: 5, time: 60, date: 12, daily: true }, { score: 5, time: 60, date: '2026-10-01', daily: true }];
      s['missions'] = [{ def: 'kills', tier: 'x', target: 5, progress: null, done: false }, { def: 'kills', tier: 1, target: 5, progress: 2, done: false }];
    })) as Captain;
    expect(out.save.daily).toEqual({ last: null, streak: 3, best: {} });
    expect(currentStreak(out.save, '2026-12-25')).toBe(0);
    expect(out.save.rankXp).toBe(rankXpNeeded(3));
    expect(out.save.workshop).toEqual({ guns: 2 });
    expect([out.save.history.length, out.save.missions.length]).toEqual([1, 1]);
    expect(JSON.stringify(out.save)).not.toContain('null,"streak":null');
    // An honest one with an open streak keeps it.
    const honest = unpackCaptain(forged((s) => { s['daily'] = { last: '2026-12-24', streak: 3, best: { '2026-12-24': 900 } }; })) as Captain;
    expect(honest.save.daily).toEqual({ last: '2026-12-24', streak: 3, best: { '2026-12-24': 900 } });
  });

  it('leaves the others on the device where they are', () => {
    const { save, cards } = captain();
    save.captain = { id: 'abc', name: 'Waffle', seat: 2, saw: { def: 5 } };
    save.crew = [defaultSave()];
    const out = unpackCaptain(packCaptain({ save, cards })) as Captain;
    expect(out.save.crew).toEqual([]);
    expect(out.save.captain).toEqual({ id: 'abc', name: 'Waffle', seat: 2, saw: {} });
  });

  it('hangs up their postcards, as many as there are magnets, and nothing that is not one', () => {
    const at = memoryStorage();
    expect(fillFridge([CARD, { img: 'https://example.com/a.jpg', text: '' }, ...Array.from({ length: 20 }, () => CARD)], at)).toBe(true);
    expect(fridge(at)).toHaveLength(12);
    expect(fridge(at).every((c) => c.img === CARD.img)).toBe(true);
  });

  it('leaves the postcards out when the device has no room for them', () => {
    const inner = memoryStorage();
    const at = safeStorage({ ...inner, setItem: (k, v) => { if (v.length > 60_000) throw new Error('full'); inner.setItem(k, v); } });
    expect(fillFridge([{ ...CARD, img: `${CARD.img}${'A'.repeat(90_000)}` }], at)).toBe(false);
    expect(fridge(at)).toEqual([]);
    // What was there already stays.
    expect(fillFridge([CARD], at)).toBe(true);
    expect(fillFridge([{ ...CARD, img: `${CARD.img}${'A'.repeat(90_000)}` }], at)).toBe(false);
    expect(fridge(at)).toEqual([CARD]);
    // Whoever has none does not miss any.
    expect(fillFridge([], safeStorage(null))).toBe(true);
  });
});
