import { expect, test } from '@playwright/test';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

interface Game { world: World; pause(): void; endRun(): void }
type Probe = Window & { shardstorm: Game };

test('the third run starts with lunchboxes; one is flown into, and it is on the pause menu, the results and in the Field Guide', async ({ page, isMobile }) => {
  await skipIntro(page, 2);
  await page.goto('/?fx=0&seed=7');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.world.lunches.boxes.length)).toBe(3);
  const id = await page.evaluate(() => {
    const { world: w } = (window as unknown as Probe).shardstorm;
    const box = w.lunches.boxes.find((b) => b.id !== 'cake')!;
    w.addXp = () => {};
    Object.assign(w.players[0]!, { x: box.x, y: box.y, invuln: 30 });
    return box.id;
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.world.players[0]!.lunch)).toBe(id);
  expect(await page.evaluate(() => (window as unknown as Probe).shardstorm.world.lunches.boxes)).toEqual([]);
  await page.evaluate(() => (window as unknown as Probe).shardstorm.pause());
  await expect(page.locator('#screen-pause')).toContainText('Packed lunch: ');
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results .res-review')).toContainText('Packed lunch: ');
  expect(await page.evaluate(() => Object.keys((JSON.parse(localStorage.getItem('shardstorm.save')!) as { guide: { seen: object } }).guide.seen).filter((k) => k.startsWith('lunch:')))).toEqual([`lunch:${id}`]);
});

test('the first two runs start without', async ({ page }) => {
  await skipIntro(page, 1);
  await page.goto('/?fx=0&seed=7');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.world.time)).toBeGreaterThan(0.2);
  expect(await page.evaluate(() => (window as unknown as Probe).shardstorm.world.lunches.boxes.length)).toBe(0);
});
