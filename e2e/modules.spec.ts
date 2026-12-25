import { expect, test } from '@playwright/test';

const SAVE = {
  version: 2, rank: 9, cores: 4000, ship: 'spark', tutorialDone: true, story: { introSeen: true },
  stats: { runs: 12, bestScore: 5000, bestTime: 400, bestCombo: 160 },
  modules: { owned: ['tank'], fitted: ['tank'] },
};

interface Game {
  save: { cores: number; modules: { owned: string[]; fitted: string[] } };
  world: { cfg: { modules: string[] }; mounts: number; xpNext: number };
}

test('a module is bought, fitted, swapped and flown', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((save) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(save));
  }, SAVE);
  await page.goto('/');
  await page.locator('#screen-title [data-act="workshop"]').click();
  const shop = page.locator('#screen-workshop');
  const card = (id: string) => shop.locator(`[data-module="${id}"]`);
  await expect(card('tank')).toContainText('Fitted');

  // Too dear: nothing happens. Affordable: paid for and fitted at once, with the list left where it was.
  await card('guns').click();
  await expect(card('guns')).toContainText('6,000');
  await card('ram').click();
  await expect(card('ram')).toContainText('Fitted');
  await expect(card('ram')).toBeInViewport();
  await expect(shop.locator('.mod-bay.on')).toHaveText([/Spare Tank/, /Battering Ram/]);

  // Both bays full: the next purchase waits, then takes the place of the oldest part.
  await card('grabby').click();
  await expect(card('grabby')).toContainText('Swap in');
  await card('grabby').click();
  await expect(shop.locator('.mod-bay.on')).toHaveText([/Battering Ram/, /Grabby Beam/]);
  await page.reload();
  const saved = await page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.save);
  expect(saved.cores).toBe(1000);
  expect(saved.modules).toEqual({ owned: ['tank', 'ram', 'grabby'], fitted: ['ram', 'grabby'] });

  await page.locator('#screen-title [data-act="play"]').click();
  await page.waitForFunction(() => (window as unknown as { shardstorm: Game }).shardstorm.world?.cfg.modules.length === 2);
  await page.evaluate(() => { (window as unknown as { shardstorm: Game }).shardstorm.world.xpNext = 1e9; });
  await page.locator('#pause-btn').click();
  await expect(page.locator('#screen-pause')).toContainText('Modules: Battering Ram + Grabby Beam');
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results')).toContainText('Modules: Battering Ram + Grabby Beam');
  expect(errors).toEqual([]);
});
