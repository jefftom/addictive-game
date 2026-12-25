import { describe, expect, it } from 'vitest';
import { SHIP_IDS } from '../src/game/content/ships';
import { ENEMIES } from '../src/game/content/enemies';
import { FRIDGE_KEY, FRIDGE_ROOM, clearFridge, fridge, pin, unpin } from '../src/meta/fridge';
import type { Moment } from '../src/meta/moments';
import { pictureOrder, postcardLines } from '../src/meta/postcard';
import { memoryStorage, safeStorage } from '../src/platform/storage';
import { characterById } from '../src/story/director';
import { POSTCARDS, POSTCARDS_BOSS } from '../src/story/postcards';
import { BOSS_IDS } from '../src/story/script';
import { framed, wrap } from '../src/ui/postcard';

const moment = (kind: Moment['kind'], at = 1000, more: Partial<Moment> = {}): Moment => ({ kind, from: at - 180, at, to: at + 90, title: 'Something', sub: '', ...more });

describe('postcards', () => {
  it('lead with the best picture, and with how it ended only when there is nothing else', () => {
    const reel = [moment('comet', 900), moment('captain', 2000), moment('burst', 3000), moment('captain', 5000), moment('end', 6000)];
    expect(pictureOrder(reel)).toEqual([3, 1, 2, 0, 4]);
    expect(pictureOrder([moment('end')])).toEqual([0]);
  });

  it('have the beaten captain write first, and the captain of the ship among the rest', () => {
    for (const id of BOSS_IDS) {
      const lines = postcardLines(moment('captain', 1234, { who: ENEMIES[id].name }), 'spark');
      expect(lines[0]).toEqual(POSTCARDS_BOSS[id]);
      expect(lines[0]!.speaker).toBe(id);
      expect(lines.map((l) => l.speaker)).toContain('starling');
    }
  });

  it('never say the same thing twice, whatever the picture is of', () => {
    for (const kind of Object.keys(POSTCARDS) as Moment['kind'][]) {
      for (const ship of SHIP_IDS) {
        const texts = postcardLines(moment(kind, 777), ship).map((l) => l.text);
        expect(new Set(texts).size, kind).toBe(texts.length);
        expect(texts.length).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it('start with another line from one run to the next, but not from one look to the next', () => {
    const first = (at: number): string => postcardLines(moment('burst', at), 'spark')[0]!.text;
    expect(new Set([1000, 1001, 1002].map(first)).size).toBe(3);
    expect(first(1000)).toBe(first(1000));
  });

  it('are signed by somebody', () => {
    for (const l of [...Object.values(POSTCARDS).flat(), ...Object.values(POSTCARDS_BOSS)]) expect(characterById(l.speaker), l.text).toBeDefined();
  });

  it('frame the picture around its subject without looking past the edge', () => {
    const f = framed(1920, 1080, 1436, 742, { x: 960, y: 540 });
    expect(f.w / f.h).toBeCloseTo(1436 / 742);
    // The letters are at the top, so the subject stands below the middle.
    expect((540 - f.y) / f.h).toBeCloseTo(0.62);
    expect(f.x + f.w / 2).toBeCloseTo(960);
    for (const at of [{ x: -500, y: -500 }, { x: 5000, y: 5000 }, { x: 0, y: 5000 }]) {
      const g = framed(1082, 2202, 936, 1130, at);
      expect(g.x).toBeGreaterThanOrEqual(0);
      expect(g.y).toBeGreaterThanOrEqual(0);
      expect(g.x + g.w).toBeLessThanOrEqual(1082.001);
      expect(g.y + g.h).toBeLessThanOrEqual(2202.001);
    }
  });

  it('break a line between words and lose none', () => {
    const width = (s: string): number => s.length;
    const text = 'Mrrp. (I pushed the camera off the console. You are welcome.)';
    const rows = wrap(text, 24, width);
    expect(rows.join(' ')).toBe(text);
    expect(Math.max(...rows.map(width))).toBeLessThanOrEqual(24);
    expect(wrap('Unbelievablylongword', 5, width)).toEqual(['Unbelievablylongword']);
  });
});

describe('the BIG fridge', () => {
  const card = (n: number): { img: string; text: string } => ({ img: `data:image/jpeg;base64,AAAA${n}`, text: `Card ${n}` });

  it('keeps the latest card first, and never takes one down by itself', () => {
    const at = memoryStorage();
    expect(fridge(at)).toEqual([]);
    for (let i = 0; i < FRIDGE_ROOM; i++) expect(pin(card(i), at)).toBe(true);
    expect(pin(card(99), at)).toBe(false);
    expect(fridge(at)).toHaveLength(FRIDGE_ROOM);
    expect(fridge(at)[0]).toEqual(card(FRIDGE_ROOM - 1));
    unpin(0, at);
    expect(fridge(at)[0]).toEqual(card(FRIDGE_ROOM - 2));
    expect(pin(card(99), at)).toBe(true);
    clearFridge(at);
    expect(fridge(at)).toEqual([]);
  });

  it('says so when the device has no room for another card, and keeps the others', () => {
    const disk = memoryStorage();
    let room = 200;
    const at = safeStorage({ ...disk, setItem: (k, v) => { if (v.length > room) throw new Error('QuotaExceededError'); disk.setItem(k, v); } });
    expect(pin(card(1), at)).toBe(true);
    room = disk.getItem(FRIDGE_KEY)!.length;
    expect(pin(card(2), at)).toBe(false);
    expect(fridge(at)).toEqual([card(1)]);
    expect(fridge(disk)).toEqual([card(1)]);
    room = 200;
    expect(pin(card(2), at)).toBe(true);
    expect(fridge(disk)).toHaveLength(2);
  });

  it('shows pictures and nothing else, whatever is in storage', () => {
    const at = memoryStorage();
    for (const junk of ['{', '{}', 'null', '[1, null, {"img": 3}]']) {
      at.setItem(FRIDGE_KEY, junk);
      expect(fridge(at)).toEqual([]);
    }
    at.setItem(FRIDGE_KEY, JSON.stringify([{ img: 'https://example.com/a.jpg', text: '' }, { img: 'data:image/jpeg;base64,AA"onerror=', text: '' }, card(1)]));
    expect(fridge(at)).toEqual([card(1)]);
    expect(pin({ img: `data:image/jpeg;base64,${'A'.repeat(300_000)}`, text: 'Heavy' }, at)).toBe(false);
  });
});
