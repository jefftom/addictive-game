import { describe, expect, it } from 'vitest';
import { dashLayout, TOUCH_RADIUS, touchVector } from '../src/core/touch';
import { FloatTexts, Callouts } from '../src/render/effects';
import { volleyAlpha } from '../src/render/entityfx';

describe('phone controls', () => {
  it('suppresses thumb jitter, ramps continuously and retains full diagonal speed', () => {
    expect(touchVector(8, 0, TOUCH_RADIUS)).toEqual({ mx: 0, my: 0 });
    expect(touchVector(TOUCH_RADIUS * 0.18 + 0.01, 0, TOUCH_RADIUS).mx).toBeLessThan(0.001);
    expect(touchVector(TOUCH_RADIUS * 0.59, 0, TOUCH_RADIUS).mx).toBeCloseTo(0.5);
    const diagonal = touchVector(-200, 200, TOUCH_RADIUS);
    expect(Math.hypot(diagonal.mx, diagonal.my)).toBeCloseTo(1);
    expect(diagonal.mx).toBeLessThan(0);
    expect(diagonal.my).toBeGreaterThan(0);
    expect(touchVector(0, 0, 0)).toEqual({ mx: 0, my: 0 });
  });
  it('keeps the 76 CSS-pixel dash target inside portrait/landscape safe areas at every DPR', () => {
    for (const [w, h] of [[320, 568], [393, 851], [844, 390]]) for (const dpr of [1, 1.5, 2, 3]) {
      const button = dashLayout(w!, h!, dpr, 44, 34);
      expect(button.r * 2 / dpr).toBe(76);
      expect((button.x + button.r) / dpr).toBeLessThan(w! - 44);
      expect((button.y + button.r) / dpr).toBeLessThan(h! - 34);
      expect(button.y - button.r).toBeGreaterThan(0);
    }
  });
});

describe('phone combat readability', () => {
  it('declutters nearby damage text while retaining important rewards within a bounded pool', () => {
    const text = new FloatTexts(); text.compact = true;
    text.update(1);
    for (let i = 0; i < 30; i++) text.add(100, 100, '5', '#fff', 10);
    expect(text.items).toHaveLength(1);
    text.add(100, 100, '+20', '#fff', 15, 1, true);
    expect(text.items).toHaveLength(2);
    for (let i = 0; i < 50; i++) text.add(0, 0, 'reward', '#fff', 15, 1, true);
    expect(text.items).toHaveLength(24);
  });
  it('shows boss warnings even when celebrations fill the two phone announcement slots', () => {
    const callouts = new Callouts(); callouts.compact = true;
    for (const label of ['PERFECT', 'CACHE', '×3', 'WARNING']) callouts.add(label, '#fff');
    callouts.update(0.3);
    const drawn: string[] = [];
    const ctx = new Proxy({ fillText: (text: string) => drawn.push(text) }, { get: (obj, key: string) => obj[key as keyof typeof obj] ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
    callouts.draw(ctx, 393, 851, 1);
    expect(drawn).toContain('WARNING');
    expect(drawn).toHaveLength(2);
  });
  it('leaves a normal volley alone and dims a thick one without hiding it', () => {
    expect([volleyAlpha(0), volleyAlpha(20)]).toEqual([1, 1]);
    expect(volleyAlpha(50)).toBeLessThan(1);
    expect(volleyAlpha(500)).toBeCloseTo(0.55);
  });
  it('holds news that can wait until the others are done, and forgets it when that takes too long', () => {
    const callouts = new Callouts();
    const shown = () => callouts.items.map((c) => c.text);
    callouts.add('SIGNAL ANSWERED', '#fff', 1, '', 1);
    callouts.addLater('PASSED GASKET', '#fff', 1, '', 1);
    callouts.update(0.5);
    expect(shown()).toEqual(['SIGNAL ANSWERED']);
    callouts.update(0.6);
    expect(shown()).toEqual(['PASSED GASKET']);
    callouts.addLater('PASSED THE WARDEN', '#fff', 1, '', 1);
    for (let i = 0; i < 10; i++) {
      callouts.add('WARNING', '#fff', 1, '', 9);
      callouts.update(0.5);
    }
    callouts.clear();
    callouts.update(0.1);
    expect(shown()).toEqual([]);
  });
  it('takes a reward that keeps coming for news only once in a while', () => {
    const callouts = new Callouts();
    expect(callouts.news('MAGNET')).toBe(true);
    expect(callouts.news('BOMB')).toBe(true);
    // Every ten seconds, for as long as it likes: never big news again.
    for (let i = 0; i < 12; i++) {
      callouts.update(10);
      expect(callouts.news('MAGNET')).toBe(false);
    }
    expect(callouts.news('BOMB')).toBe(true);
    callouts.clear();
    expect(callouts.news('MAGNET')).toBe(true);
  });
  it('keeps call-outs below a crew message at the top, and the second one off the ship', () => {
    const callouts = new Callouts(); callouts.compact = true;
    const rows = (): number[] => {
      const ys: number[] = [];
      const ctx = new Proxy({ translate: (_: number, y: number) => ys.push(y) }, { get: (obj, key: string) => obj[key as keyof typeof obj] ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
      callouts.draw(ctx, 412, 839, 1);
      return ys;
    };
    callouts.add('WARNING', '#fff', 1, '', 9);
    callouts.add('JACKPOT', '#fff', 1, '', 9);
    callouts.update(0.3);
    expect(rows()).toHaveLength(2);
    callouts.floor = 330;
    for (let i = 0; i < 60; i++) callouts.update(1 / 60);
    const pushed = rows();
    expect(pushed).toHaveLength(1);
    expect(pushed[0]).toBeGreaterThan(330 + 20);
    callouts.floor = 0;
    for (let i = 0; i < 60; i++) callouts.update(1 / 60);
    expect(rows()).toHaveLength(2);
  });
  it('never stacks more than three announcements, and applause makes room for news', () => {
    const callouts = new Callouts();
    const shown = () => callouts.items.map((c) => c.text);
    for (const label of ['PERFECT', 'WARDED ELITE', 'JACKPOT', 'SURGE']) callouts.add(label, '#fff');
    expect(shown()).toEqual(['WARDED ELITE', 'JACKPOT', 'SURGE']);
    for (const label of ['WARNING', '● P2 DOWN', 'LAST CAPTAIN STANDING']) callouts.add(label, '#fff');
    expect(shown()).toEqual(['WARNING', '● P2 DOWN', 'LAST CAPTAIN STANDING']);
    callouts.add('×3', '#fff');
    expect(shown()).not.toContain('×3');
    callouts.add('● P2 BACK IN THE FIGHT', '#fff');
    expect(shown()).toContain('● P2 BACK IN THE FIGHT');
    expect(new Set(callouts.items.map((c) => c.slot)).size).toBe(3);
  });
});
