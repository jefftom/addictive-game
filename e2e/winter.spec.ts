import { expect, test, type Page } from '@playwright/test';

const lit = (page: Page) => page.evaluate(() => {
  const app = (window as unknown as { shardstorm: { renderer: { settings: { winter: boolean } } } }).shardstorm;
  const lights = getComputedStyle(document.querySelector('#screen-title')!, '::before');
  return [app.renderer.settings.winter, lights.backgroundImage.includes('svg'), lights.animationName];
});

test('Lantern Week comes by the calendar, and Settings has the last word', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true }, stats: { runs: 3 } })));
  await page.clock.setFixedTime(new Date(2026, 6, 24, 12));
  await page.goto('/');
  expect(await lit(page)).toEqual([false, false, 'none']);

  await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
  await page.reload();
  expect(await lit(page)).toEqual([true, true, 'lantern']);

  const pick = async (id: string, act: () => Promise<unknown>): Promise<void> => {
    await page.locator('#screen-title [data-act="settings"]').click();
    await page.locator(id).scrollIntoViewIfNeeded();
    await act();
    await page.locator('#screen-settings [data-act="back"]').click();
    await expect(page.locator('#screen-title')).toBeVisible();
  };
  // Reduced flashing: the lights stay, the twinkling goes.
  await pick('#set-flashes', () => page.locator('#set-flashes').click());
  expect(await lit(page)).toEqual([true, true, 'none']);
  await pick('#set-winter', () => page.locator('#set-winter').selectOption('off'));
  expect(await lit(page)).toEqual([false, false, 'none']);
});
