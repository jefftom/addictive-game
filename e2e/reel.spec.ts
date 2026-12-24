import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type App = {
  state: string; endRun(): void; reroll(): void;
  reel: { state: string; moments: { title: string }[] } | null;
  showing: { index: number } | null;
  log: { acts: { act: { t: string } }[] } | null;
  world: { time: number; players: { rerolls: number }[] } | null;
};
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

async function fly(page: Page, query: string): Promise<void> {
  await skipIntro(page);
  await page.addInitScript(() => {
    // No share sheet: the video is a download in every project.
    Object.defineProperty(navigator, 'canShare', { value: undefined });
    localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } }));
  });
  await page.goto(`/?fx=0&${query}`);
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
}

test('the highlights of a run can be watched, skipped through and saved as a video', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await fly(page, 'warp=185&seed=3');
  await on(page, (a) => a.endRun());
  const box = page.locator('#screen-results .res-reel');
  await expect(box).toContainText('gone in a blink');
  const watch = box.locator('[data-act="reel"]');
  await expect(watch).toBeEnabled({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  await watch.click();

  const reel = page.locator('#screen-reel');
  await expect(reel.locator('.reel-caption b')).toHaveText(/gone in a blink/);
  expect(await reel.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true);
  const count = await on(page, (a) => a.reel!.moments.length);
  // Every tap moves on, and past the last moment the results are back.
  for (let i = 0; i < count; i++) {
    expect(await on(page, (a) => a.showing!.index)).toBe(i);
    await reel.click({ position: { x: 60, y: 300 } });
  }
  await expect(page.locator('#screen-results')).toBeVisible();
  await page.waitForTimeout(1000);
  await watch.click();
  await reel.locator('[data-act="reel-close"]').click();
  await expect(page.locator('#screen-results')).toBeVisible();

  const clip = box.locator('[data-act="clip"]');
  await page.waitForTimeout(1000);
  await clip.click();
  await expect(reel).toContainText('Recording');
  await expect(clip).toHaveText(/Save video · \d+\.\d MB/, { timeout: 60_000 });
  const [file] = await Promise.all([page.waitForEvent('download'), clip.click()]);
  expect(file.suggestedFilename()).toMatch(/^shardstorm-03-\d\d\.(mp4|webm)$/);
  await expect(clip).toContainText('Saved');
  expect(errors).toEqual([]);
});

test('a run flown by hand, with picks, a reroll and a new window size, is rebuilt exactly', async ({ page }) => {
  await fly(page, 'autoplay&warp=100&seed=8');
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width });
  // The autopilot is quick to pick, so the reroll goes in on the very frame the cards come up.
  await page.waitForFunction(() => {
    const a = (window as unknown as { shardstorm: App }).shardstorm;
    if (a.state !== 'levelup' || a.world!.players[0]!.rerolls < 1) return false;
    a.reroll();
    return true;
  }, undefined, { timeout: 40_000 });
  await expect.poll(() => on(page, (a) => a.state), { timeout: 20_000 }).toBe('playing');
  await page.setViewportSize(size);
  await page.waitForTimeout(2500);
  expect(await on(page, (a) => a.log!.acts.map((x) => x.act.t))).toEqual(expect.arrayContaining(['view', 'reroll', 'take']));
  await on(page, (a) => a.endRun());
  await expect.poll(() => on(page, (a) => a.reel?.state), { timeout: 60_000 }).toBe('ready');
});
