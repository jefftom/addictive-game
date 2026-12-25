import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

/** Progress lives on one device: a copy in a file is how a captain gets to the next one. */
async function settings(page: Page, save: Record<string, unknown>): Promise<void> {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(s));
  }, { version: 2, tutorialDone: true, story: { introSeen: true }, ...save });
  await page.goto('/');
  await page.locator('#screen-title [data-act="settings"]').click();
  await expect(page.locator('#captain-row')).toBeVisible();
}

const rank = (page: Page): Promise<number> => page.evaluate(() => (JSON.parse(localStorage.getItem('shardstorm.save')!) as { rank: number }).rank);

test('a captain moves to another device in a file, and the one who made way comes back', async ({ page, browser, isMobile }, info) => {
  // Phones hand files to the share sheet, which a test cannot open.
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  await settings(page, { rank: 14, cores: 900, stats: { runs: 60, bestScore: 2_000_000 }, settings: { master: 0.3 } });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#captain-row [data-act="copy"]').click()]);
  expect(download.suggestedFilename()).toBe('shardstorm-captain-rank-14.txt');
  const file = info.outputPath('captain.txt');
  await download.saveAs(file);
  await expect(page.locator('#captain-row [data-act="copy"]')).toHaveText('Copy saved');

  const context = await browser.newContext({ ...info.project.use });
  const other = await context.newPage();
  await settings(other, { rank: 3, stats: { runs: 5, bestScore: 40_000 }, settings: { master: 0.7 } });
  const row = other.locator('#captain-row');
  const bring = async (contents: string): Promise<void> => row.locator('input[type="file"]').setInputFiles({ name: 'captain.txt', mimeType: 'text/plain', buffer: Buffer.from(contents) });
  const text = await readFile(file, 'utf8');

  await bring(text.slice(0, 200));
  await expect(other.locator('.toast').filter({ hasText: 'There is no captain in that file' })).toBeVisible();
  expect(await rank(other)).toBe(3);

  await bring(text);
  await expect(row).toContainText('Coming aboard: rank 14, 60 runs, best 2,000,000');
  await expect(row.locator('[data-act="stay"]')).toBeFocused();
  if (!isMobile) await other.keyboard.press('Enter');
  else await row.locator('[data-act="stay"]').tap();
  await expect(row.locator('[data-act="bring"]')).toBeFocused();
  expect(await rank(other)).toBe(3);

  await bring(text);
  await row.locator('[data-act="hand-over"]').click();
  await expect(other.locator('#screen-title')).toBeVisible();
  await other.reload();
  expect(await other.evaluate(() => (JSON.parse(localStorage.getItem('shardstorm.save')!) as { cores: number; settings: { master: number } }))).toMatchObject({ rank: 14, cores: 900, settings: { master: 0.7 } });

  await other.locator('#screen-title [data-act="settings"]').click();
  await row.locator('[data-act="before"]').click();
  await expect(row).toContainText('Coming aboard: rank 3, 5 runs');
  await row.locator('[data-act="hand-over"]').click();
  await expect(other.locator('#screen-title')).toBeVisible();
  expect(await rank(other)).toBe(3);
  await context.close();
});

test('nobody makes way without a warning when there is no room to keep them', async ({ page, browser }, info) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  await settings(page, { rank: 9 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#captain-row [data-act="copy"]').click()]);
  const file = info.outputPath('captain.txt');
  await download.saveAs(file);

  const context = await browser.newContext({ ...info.project.use });
  const full = await context.newPage();
  await full.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === 'shardstorm.before') throw new DOMException('full', 'QuotaExceededError');
      set.call(this, k, v);
    };
  });
  await settings(full, { rank: 4 });
  const row = full.locator('#captain-row');
  await row.locator('input[type="file"]').setInputFiles(file);
  await row.locator('[data-act="hand-over"]').click();
  await expect(row).toContainText('There is no room here to keep both');
  expect(await rank(full)).toBe(4);
  await row.locator('[data-act="hand-over"]').click();
  await expect(full.locator('#screen-title')).toBeVisible();
  expect(await rank(full)).toBe(9);
  await context.close();
});
