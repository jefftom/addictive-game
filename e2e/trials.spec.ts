import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type App = { state: string; world: { time: number; runStats: { dashKills: number }; trial: { def: { id: string }; value: number } | null } | null };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save')!));

async function open(page: Page): Promise<void> {
  await skipIntro(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } }));
  });
  await page.goto('/');
  await page.locator('#screen-title [data-act="trials"]').click();
  await expect(page.locator('#screen-trials')).toBeVisible();
}

const start = (page: Page) => expect.poll(() => on(page, (a) => (a.state === 'playing' ? a.world!.trial!.def.id : a.state)));

test('a trial is flown, wins its medals, opens the next one and restarts at a press', async ({ page, isMobile }) => {
  await open(page);
  await expect(page.locator('[data-trial]:not([disabled])')).toHaveCount(4);
  expect(await page.locator('#screen-trials').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.locator('[data-trial="contact"]').click();
  await start(page).toBe('contact');
  await expect(page.locator('#tutorial')).toContainText('NO GUNS');
  await on(page, (a) => { a.world!.runStats.dashKills = 235; a.world!.time = 59.9; });
  const end = page.locator('#screen-trialend');
  await expect(end).toBeVisible();
  await expect(end).toContainText('Bronze');
  await expect(end).toContainText('Silver');
  await expect(end).toContainText("Don't Let Go");
  const save = await saved(page);
  expect(save.trials.contact.medal).toBe(2);
  expect([save.cores, save.stats.runs, save.history.length]).toEqual([75, 0, 0]);
  await page.waitForTimeout(600);
  if (isMobile) await end.locator('[data-act="retry"]').tap();
  else await page.keyboard.press('r');
  await start(page).toBe('contact');
  expect(await on(page, (a) => a.world!.time)).toBeLessThan(1.5);
});

test('the pause menu starts a trial over or goes back to the list without booking it', async ({ page }) => {
  await open(page);
  await page.locator('[data-trial="rings"]').click();
  await start(page).toBe('rings');
  await expect.poll(() => on(page, (a) => a.world!.time)).toBeGreaterThan(0.6);
  await page.locator('#pause-btn').click();
  const pause = page.locator('#screen-pause');
  await expect(pause).toContainText('Ring Road');
  await pause.locator('[data-act="retry"]').click();
  await start(page).toBe('rings');
  await page.locator('#pause-btn').click();
  await pause.locator('[data-act="quit"]').click();
  await expect(page.locator('#screen-trials')).toBeVisible();
  expect((await saved(page)).trials ?? {}).toEqual({});
  await page.locator('#screen-trials [data-act="back"]').click();
  await expect(page.locator('#screen-title')).toBeVisible();
});
