import { expect, test } from '@playwright/test';

/**
 * How loud the game is, measured. Everything is synthesised, so a browser can render it without a speaker:
 * an offline context stands in for the real one, and the numbers are loudness in LUFS (BS.1770, mono).
 */
interface Engine {
  unlock(): void;
  consume(events: readonly object[]): void;
  /** `age` is the storm's clock: the last ten seconds before the light holds are counted down out loud. */
  follow(w: { boss: null; sector: number; combo: number; age: number; pace: number; director: { row: null } }, intensity: number): void;
  music: { start(m: 'game' | 'menu'): void; stop?(): void; fill(until: number): void };
  setVolumes(master: number, music: number, sfx: number): void;
}

test('the music can be heard, a big fight stays in its place, and a hit cuts through it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same sound everywhere');
  test.setTimeout(90_000);
  await page.goto('/?fx=0');
  const heard = await page.evaluate(async () => {
    const RATE = 48_000, SECONDS = 6;
    const Engine = (window as unknown as { shardstorm: { audio: { constructor: new () => Engine } } }).shardstorm.audio.constructor;
    const biquad = (x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): Float32Array => {
      const y = new Float32Array(x.length);
      for (let i = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0; i < x.length; i++) {
        const v = b0 * x[i]! + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x[i]!; y2 = y1; y1 = v;
        y[i] = v;
      }
      return y;
    };
    /** From second `a` to second `b`. */
    const loud = (x: Float32Array, a: number, b: number): number => {
      const k = biquad(biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585), 1, -2, 1, -1.99004745483398, 0.99007225036621);
      let sum = 0;
      for (let i = a * RATE; i < b * RATE; i++) sum += k[i]! ** 2;
      return -0.691 + 10 * Math.log10((2 * sum) / ((b - a) * RATE));
    };
    const FRAME = 1 / 60;
    /** Plays it at the volumes a new player starts with. */
    const render = async (mode: 'game' | 'menu', combo: number, each: (frame: number) => object[], music = 0.6, age = 60): Promise<Float32Array> => {
      const ctx = new OfflineAudioContext(1, RATE * SECONDS, RATE);
      const real = window.AudioContext;
      window.AudioContext = function () { return ctx; } as unknown as typeof AudioContext;
      const e = new Engine();
      e.setVolumes(0.8, music, 0.8);
      e.unlock();
      window.AudioContext = real;
      e.music.start(mode);
      let broke: unknown = null;
      for (let i = 1; i < SECONDS / FRAME - 1; i++) {
        void ctx.suspend(i * FRAME).then(() => {
          if (mode === 'game') e.follow({ boss: null, sector: 0, combo, age: age + i * FRAME, pace: 1, director: { row: null } }, combo > 0 ? 1 : 0.1);
          const events = each(i);
          if (events.length > 0) e.consume(events);
          e.music.fill(i * FRAME + 0.12);
        }).catch((err: unknown) => (broke = err)).finally(() => ctx.resume());
      }
      const buffer = await ctx.startRendering();
      if (broke) throw broke;
      return buffer.getChannelData(0);
    };
    const at = { x: 0, y: 0, pid: 0 };
    const crowd = (n: number): object[] => Array.from({ length: n }, (_, i) => [{ t: 'kill', ...at, r: 14, color: '#fff' }, { t: 'pickup', ...at, kind: 'xp' }, { t: 'hit', ...at, crit: i % 3 === 0 }, { t: 'explode', ...at, r: 90 }][i % 4]!);
    const none = (): object[] => [];
    const peak = (x: Float32Array): number => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const menu = await render('menu', 0, none), song = await render('game', 0, none), band = await render('game', 900, none);
    const fight = await render('game', 900, () => crowd(12));
    const skirmish = await render('game', 0, (i) => (i % 40 === 0 ? crowd(1) : []), 0);
    const alone = await render('game', 900, () => crowd(12), 0);
    const hit = await render('game', 900, (i) => (i === 240 ? [{ t: 'hurt', ...at, dmg: 12 }, ...crowd(12)] : crowd(12)), 0);
    // Three seconds to go, counted, and then the light: it comes at second 3. And the same count over a big fight.
    const dawn = await render('game', 900, (i) => (i === 180 ? [{ t: 'victory' }] : []), 0, 597);
    const last = await render('game', 900, () => crowd(12), 0, 594);
    return {
      count: loud(last, 4, 4.2) - loud(alone, 4, 4.2), light: loud(dawn, 3, 6),
      menu: loud(menu, 2, 6), song: loud(song, 1, 6), band: loud(band, 1, 6), fight: loud(fight, 1, 6), kill: loud(skirmish, 1, 6), crowd: loud(alone, 1, 6),
      peak: Math.max(...[menu, song, band, fight, alone, hit, dawn, last].map(peak)),
      cut: loud(hit, 4, 4.2) - loud(alone, 4, 4.2),
    };
  });
  test.info().annotations.push({ type: 'loudness', description: JSON.stringify(heard) });
  // Nothing crackles.
  expect(heard.peak).toBeLessThan(1);
  expect(heard.menu).toBeGreaterThan(-30);
  expect(heard.song).toBeGreaterThan(-29);
  expect(heard.band).toBeGreaterThan(heard.song);
  expect(heard.fight).toBeLessThan(-14);
  // Seven hundred sounds a second are louder than one now and then, but not by much.
  expect(heard.crowd).toBeGreaterThan(heard.kill);
  expect(heard.crowd - heard.kill).toBeLessThan(18);
  expect(heard.cut).toBeGreaterThan(1.5);
  // The countdown cuts through as a hit does, and the light is a big moment without being the loudest thing there is.
  expect(heard.count).toBeGreaterThan(1.5);
  expect(heard.light).toBeGreaterThan(heard.band);
  expect(heard.light).toBeLessThan(-12);
});
