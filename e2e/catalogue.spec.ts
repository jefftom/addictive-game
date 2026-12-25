import { expect, test } from '@playwright/test';

type Game = { save: { cores: number; things: string[] }; audio: { spinning: boolean } };

test('something is ordered from the catalogue, stands on the bridge and answers', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const press = (sel: string) => page.locator(sel)[isMobile ? 'tap' : 'click']();
  const game = <T>(f: (g: Game) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
  await page.addInitScript(() => {
    if (!localStorage.getItem('shardstorm.save')) {
      localStorage.setItem('shardstorm.save', JSON.stringify({
        version: 2, tutorialDone: true, rank: 9, cores: 1600, things: ['plant', 'mug', 'rug', 'eyes'],
        stats: { runs: 12 }, story: { introSeen: true },
      }));
    }
  });
  await page.goto('/?fx=0');
  await press('#screen-title [data-act="workshop"]');
  const shop = page.locator('#screen-workshop'), log = page.locator('#screen-log'), says = log.locator('.bridge-says');
  await expect(shop.locator('[data-order]')).toHaveCount(4);
  await expect(shop.locator('.pages')).toContainText('Page 10 opens at rank 10');

  // Too dear: nothing happens. Affordable: it is paid for, and the way to it is a button.
  await press('[data-order="hammock"]');
  expect(await game((g) => g.save.cores)).toBe(1600);
  await press('[data-order="jukebox"]');
  await expect(shop.locator('.page-news')).toContainText('A Jukebox, delivered.');
  await expect(shop.locator('.page-news')).toBeInViewport();
  expect(await game((g) => [g.save.cores, g.save.things.length])).toEqual([100, 5]);
  await press('.page-news [data-act="bridge"]');
  await expect(log.locator('.thing[data-thing]')).toHaveCount(5);
  await expect(log.locator('[data-thing="jukebox"]')).toBeFocused();

  await press('[data-thing="jukebox"]');
  await expect(says).toContainText('Now playing: First Gate, Second Thoughts.');
  await press('[data-thing="jukebox"]');
  await expect(says).toContainText('Now playing: Garnet, Darling.');
  await press('[data-thing="plant"]');
  await expect(says).not.toContainText('Now playing');
  expect(await log.evaluate((s) => s.scrollWidth - s.clientWidth)).toBeLessThanOrEqual(0);

  // The magazine on the deck leads back to its pages, and the music stops at the door.
  expect(await game((g) => g.audio.spinning)).toBe(true);
  await press('[data-act="catalogue"]');
  await expect(shop.locator('.pages')).toBeInViewport();
  expect(await game((g) => g.audio.spinning)).toBe(false);

  await page.reload();
  expect(await game((g) => g.save.things)).toEqual(['plant', 'mug', 'rug', 'eyes', 'jukebox']);
  expect(errors).toEqual([]);
});

test('the cannon keeps its paper to itself when movement is unwelcome', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, rank: 20, things: ['cannon'], stats: { runs: 12 }, story: { introSeen: true } })));
  const bits = page.locator('.bit');
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/?fx=0');
    await page.locator('#screen-title [data-act="log"]').click();
    await page.locator('#screen-log [data-tab="bridge"]').click();
    await page.locator('[data-thing="cannon"]')[isMobile ? 'tap' : 'click']();
    if (reducedMotion === 'reduce') expect(await bits.count()).toBe(0);
    else expect(await bits.count()).toBeGreaterThan(10);
    await expect(page.locator('#screen-log .bridge-says')).toContainText('Cannon');
    // Swept up.
    await expect(bits).toHaveCount(0);
  }
});
