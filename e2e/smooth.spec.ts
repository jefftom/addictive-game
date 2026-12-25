import { expect, test } from '@playwright/test';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

interface Game {
  world: World;
  frame(now: number): void;
  input: { read(): { mx: number; my: number; dash: boolean } };
  renderer: { draw(w: World, ...rest: unknown[]): void };
}

test('everything moves in every picture, on fast screens and in slow motion', async ({ page, isMobile }) => {
  await skipIntro(page, 5);
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.world.time)).toBeGreaterThan(0.2);
  const seen = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: Game }).shardstorm, w = a.world, p = w.players[0]!;
    // The real loop, with a clock of our own.
    window.requestAnimationFrame = () => 0;
    w.director.update = () => {};
    w.addXp = () => {};
    p.hp = 1e6;
    a.input.read = () => ({ mx: 1, my: 0, dash: false });
    const at: number[] = [], draw = a.renderer.draw.bind(a.renderer);
    a.renderer.draw = (shown, ...rest) => {
      at.push(shown.players[0]!.x);
      draw(shown, ...rest);
    };
    let now = performance.now();
    /** The smallest and the largest step from one picture to the next, against the average, and how far behind the picture is at most (ticks). */
    const fly = (hz: number, slow: boolean): { least: number; most: number; behind: number } => {
      const step = (): void => {
        if (slow) [w.slowmoT, w.slowmoScale] = [1, 0.3];
        a.frame((now += 1000 / hz));
      };
      for (let i = 0; i < 80; i++) step();
      at.length = 0;
      let behind = 0;
      for (let i = 0; i < 90; i++) {
        step();
        behind = Math.max(behind, (p.x - at.at(-1)!) / (p.vx / 60));
      }
      [w.slowmoT, w.slowmoScale] = [0, 1];
      const steps = at.slice(1).map((x, i) => x - at[i]!), mean = (at.at(-1)! - at[0]!) / steps.length;
      return { least: Math.min(...steps) / mean, most: Math.max(...steps) / mean, behind };
    };
    return { 60: fly(60, false), 90: fly(90, false), 120: fly(120, false), 144: fly(144, false), slow: fly(60, true), 'slow, fast screen': fly(144, true) };
  });
  for (const [screen, s] of Object.entries(seen)) {
    expect(s.least, screen).toBeGreaterThan(0.95);
    expect(s.most, screen).toBeLessThan(1.05);
    expect(s.behind, screen).toBeLessThanOrEqual(1);
  }
  // Where the screen is as fast as the simulation, next to nothing is lost.
  expect(seen[60].behind).toBeLessThan(0.3);
});
