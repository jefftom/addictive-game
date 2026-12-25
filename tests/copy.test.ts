import { describe, expect, it } from 'vitest';
import { forgetBefore, packCaptain, setAside, unpackCaptain, whoWasBefore, type Captain } from '../src/meta/copy';
import { fillFridge, fridge } from '../src/meta/fridge';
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

  it('keeps the captain who made way, until progress is reset', () => {
    const at = memoryStorage();
    expect(whoWasBefore(at)).toBeNull();
    expect(setAside(captain(), at)).toBe(true);
    expect(whoWasBefore(at)).toMatchObject({ save: { rank: 12 }, cards: [CARD] });
    forgetBefore(at);
    expect(whoWasBefore(at)).toBeNull();
  });

  it('leaves the postcards out before it gives up, and then changes nothing', () => {
    let room = Infinity;
    const inner = memoryStorage();
    const at = safeStorage({ ...inner, setItem: (k, v) => { if (v.length > room) throw new Error('full'); inner.setItem(k, v); } });
    const heavy = { ...CARD, img: `${CARD.img}${'A'.repeat(90_000)}` };
    room = 60_000;
    expect(setAside({ ...captain(), cards: [heavy] }, at)).toBe(true);
    expect(whoWasBefore(at)).toMatchObject({ save: { rank: 12 }, cards: [] });
    room = 0;
    expect(setAside(captain({ rank: 30 }), at)).toBe(false);
    expect(whoWasBefore(at)!.save.rank).toBe(12);
  });

  it('hangs up their postcards, as many as there are magnets, and nothing that is not one', () => {
    const at = memoryStorage();
    fillFridge([CARD, { img: 'https://example.com/a.jpg', text: '' }, ...Array.from({ length: 20 }, () => CARD)], at);
    expect(fridge(at)).toHaveLength(12);
    expect(fridge(at).every((c) => c.img === CARD.img)).toBe(true);
  });
});
