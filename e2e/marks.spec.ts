import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import type { Renderer } from '../src/render/renderer';
import { skipIntro } from './helpers';

type Probe = Window & { shardstorm: { state: string; world: World; renderer: Renderer; pause(): void } };

/** How light the picture is along the rim of an alien shot and in its heart, 0 to 1. */
const shot = (page: Page): Promise<{ rim: number; heart: number }> =>
  page.evaluate(async () => {
    const { world: w, renderer: r } = (window as unknown as Probe).shardstorm, b = w.bullets[0]!;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const out = document.createElement('canvas');
    out.width = innerWidth;
    out.height = innerHeight;
    const c = out.getContext('2d', { willReadFrequently: true })!;
    for (const layer of document.querySelectorAll('canvas')) if (layer.clientWidth === innerWidth) c.drawImage(layer, 0, 0, innerWidth, innerHeight);
    const light = (dx: number): number => {
      const [x, y] = r.worldToScreen(b.x + dx, b.y), px = c.getImageData(Math.round(x), Math.round(y), 1, 1).data;
      return (0.2126 * px[0]! + 0.7152 * px[1]! + 0.0722 * px[2]!) / 255;
    };
    return { rim: light(b.r + 1.6), heart: light(b.r * 0.75) };
  });

test('danger marks give every alien shot a shape that does without its colour', async ({ page }) => {
  await skipIntro(page, 3);
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.state)).toBe('playing');
  await page.evaluate(() => {
    const { shardstorm: a } = window as unknown as Probe, w = a.world, p = w.players[0]!;
    w.enemies.length = w.bullets.length = 0;
    w.bullets.push({ x: p.x + 90, y: p.y - 150, vx: 0, vy: 0, r: 7, damage: 1, life: 60, grazed: false, shaved: false, dead: false });
    a.pause();
  });
  await page.locator('#screen-pause [data-act="settings"]').click();
  const toggle = page.locator('#set-marks');
  await expect(toggle).not.toBeChecked();
  const before = await shot(page);
  await toggle.click();
  const after = await shot(page);
  // A bright rim round a dark heart, which it did not have before.
  expect(after.rim).toBeGreaterThan(0.6);
  expect(after.heart).toBeLessThan(0.35);
  expect(after.rim - after.heart).toBeGreaterThan(before.rim - before.heart + 0.3);
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('shardstorm.save')!) as { settings: { marks: boolean } }).settings.marks)).toBe(true);
});
