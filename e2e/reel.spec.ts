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
  const titles = await on(page, (a) => a.reel!.moments.map((m) => m.title));
  expect(titles.some((t) => /gone in a blink/.test(t))).toBe(true);
  await expect(reel.locator('.reel-caption b')).toHaveText(titles[0]!);
  expect(await reel.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true);
  // Every tap moves on, and past the last moment the results are back.
  for (let i = 0; i < titles.length; i++) {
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

test('a squad works the film and the camera with the keys it flew with', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboard pilots');
  await skipIntro(page, 3);
  await page.goto('/?fx=0&coop=2&autoplay&seed=3&warp=100');
  await expect.poll(() => on(page, (a) => a.state), { timeout: 30_000 }).toMatch(/playing|levelup/);
  await on(page, (a) => a.endRun());
  const results = page.locator('#screen-results');
  const button = results.locator('[data-act="postcard"]');
  await expect(button).toBeEnabled({ timeout: 30_000 });
  await page.waitForTimeout(1100);

  // E opens the film, D and A leaf through it, and E on the last one is back at the results.
  await results.locator('[data-act="reel"]').focus();
  await page.keyboard.press('e');
  await expect.poll(() => on(page, (a) => a.showing?.index)).toBe(0);
  const count = await on(page, (a) => a.reel!.moments.length);
  for (let i = 1; i < count; i++) {
    await page.keyboard.press(i % 2 ? 'd' : 'e');
    expect(await on(page, (a) => a.showing!.index)).toBe(i);
  }
  await page.keyboard.press('e');
  await expect(results).toBeVisible();

  await page.waitForTimeout(1100);
  await button.focus();
  await page.keyboard.press('e');
  await expect(page.locator('#screen-photo')).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('e');
  const card = page.locator('#screen-postcard');
  await expect(card).toBeVisible();
  const focused = () => page.evaluate(() => (document.activeElement as HTMLElement).dataset.act);
  const before = await focused();
  await page.keyboard.press('d');
  expect(await focused()).not.toBe(before);
});

test('a postcard of the best moment: taken, signed by somebody else, saved, and hung on the fridge', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await fly(page, 'warp=185&seed=3');
  await on(page, (a) => a.endRun());
  const button = page.locator('#screen-results [data-act="postcard"]');
  await expect(button).toBeEnabled({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  await button.click();
  const camera = page.locator('#screen-photo');
  await expect(camera).toContainText('gone in a blink');
  await camera.locator('[data-act="shutter"]').click();

  const card = page.locator('#screen-postcard');
  const img = card.locator('img');
  await expect(img).toHaveAttribute('alt', /greetings from the Turquoise Whorl\. \d+ gone in a blink\./);
  await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth * e.naturalHeight)).toBe(1_500_000);
  expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true);
  await page.waitForTimeout(600);
  const before = await img.getAttribute('alt');
  await card.locator('[data-act="line"]').click();
  await expect(img).not.toHaveAttribute('alt', before!);
  const [file] = await Promise.all([page.waitForEvent('download'), card.locator('[data-act="save"]').click()]);
  expect(file.suggestedFilename()).toMatch(/^shardstorm-postcard-0[0-3]-\d\d\.jpg$/);

  // Nobody presses the button: the camera chooses.
  await card.locator('[data-act="retake"]').click();
  await expect(camera).toBeVisible();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(600);
  await card.locator('[data-act="pin"]').click();
  await expect(card.locator('[data-act="pin"]')).toHaveText(/On the fridge/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-results')).toBeVisible();

  await page.reload();
  await page.locator('#screen-title [data-act="log"]').click();
  await page.locator('[data-tab="fridge"]').click();
  const hung = page.locator('.fridge [data-pinned]');
  await expect(hung).toHaveCount(1);
  await hung.click();
  await expect(img).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(hung).toBeFocused();
  await hung.click();
  await card.locator('[data-act="unpin"]').click();
  await card.locator('[data-act="unpin"]').click();
  await expect(page.locator('#screen-log')).toBeVisible();
  await expect(page.locator('[data-tab="fridge"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [name, query, sticker] of [
  ['Trial', 'trial=derby&autoplay&warp=52&seed=4', /DEMOLITION DERBY · (BRONZE|SILVER|GOLD)\./],
  ['dare', 'dare=SHD-ANw_ty6mAOsAAAAEQRgCQA8AAAABwgGUjiGlbjx3S9x5Pr_J-H9A&warp=100', /DARE BEATEN\./],
] as const) {
  test(`the end of a ${name} has highlights, and a postcard that says how it went`, async ({ page }) => {
    await skipIntro(page);
    await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } })));
    await page.goto(`/?fx=0&${query}`);
    if (name === 'dare') {
      await page.locator('#screen-dare [data-act="accept"]').click();
      await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
      await on(page, (a) => a.endRun());
    }
    const end = page.locator('#screen-trialend');
    await expect(end).toBeVisible({ timeout: 40_000 });
    const button = end.locator('[data-act="postcard"]');
    await expect(button).toBeEnabled({ timeout: 30_000 });
    // Time ran out, or the pilot went home: nobody was shot down.
    expect(await on(page, (a) => a.reel!.moments.map((m) => m.title))).not.toContain('How it ended');
    await page.waitForTimeout(600);
    await button.click();
    await expect(page.locator('#screen-photo')).toBeVisible();
    await expect(page.locator('#screen-postcard img')).toHaveAttribute('alt', sticker, { timeout: 30_000 });
    await page.waitForTimeout(600);
    await page.keyboard.press('Escape');
    await expect(end).toBeVisible();
    await expect(button).toBeFocused();
  });
}
