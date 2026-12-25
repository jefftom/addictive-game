import { expect, test, type Page } from '@playwright/test';

type Dbg = { state: string; ui: { current: string; home: { way: string | null } } };
const seen = (page: Page): Promise<string> => page.evaluate(() => (window as unknown as { shardstorm: Dbg }).shardstorm.ui.current);
const back = (page: Page): Promise<void> => page.evaluate(() => window.history.back());

async function open(page: Page, runs = 20): Promise<void> {
  await page.addInitScript((runs) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, rank: 8, story: { introSeen: true }, stats: { runs, bestScore: 40000 } }));
  }, runs);
  await page.goto('/?seed=5');
  await expect(page.locator('#screen-title')).toBeVisible();
}

test('Back pauses a run instead of closing the game, and goes back one step in the menus', async ({ page }) => {
  await open(page);
  await page.locator('#screen-title [data-act="settings"]').click();
  await expect(page.locator('#screen-settings')).toBeVisible();
  await back(page);
  await expect(page.locator('#screen-title')).toBeVisible();

  await page.locator('#screen-title [data-act="play"]').click();
  await page.waitForFunction(() => (window as unknown as { shardstorm: Dbg }).shardstorm.state === 'playing');
  await back(page);
  await expect(page.locator('#screen-pause')).toBeVisible();
  // Settings opened from there lead back to it.
  await page.locator('#screen-pause [data-act="settings"]').click();
  await back(page);
  await expect(page.locator('#screen-pause')).toBeVisible();
  await page.locator('#screen-pause [data-act="resume"]').click();
  await expect.poll(() => seen(page)).toBe('hud');
  await back(page);
  await expect(page.locator('#screen-pause')).toBeVisible();

  // The key does the same as the gesture.
  await page.locator('#screen-pause [data-act="settings"]').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(page.locator('#screen-pause')).toBeVisible();

  // From a pause it is meant: the page closes, and the run waits.
  await page.waitForTimeout(700);
  await back(page);
  await expect.poll(() => page.url()).toBe('about:blank');
  await page.goForward();
  await expect(page.locator('#screen-title, #screen-return').first()).toBeVisible();
});

test.describe('kept files', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the game starts without a connection, and a page that can be reached is the newest one', async ({ page, context }) => {
    await open(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const kept = await page.evaluate(async () => {
      const names = await caches.keys();
      return { names, files: (await (await caches.open(names[0]!)).keys()).map((r) => new URL(r.url).pathname) };
    });
    expect(kept.names).toHaveLength(1);
    expect(kept.files).toContain('/index.html');

    await context.setOffline(true);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.reload();
    await expect(page.locator('#screen-title')).toBeVisible();
    await page.locator('#screen-title [data-act="play"]').click();
    await page.waitForFunction(() => (window as unknown as { shardstorm: { state: string; world: { time: number } | null } }).shardstorm.world!.time > 1);
    expect(await page.evaluate(() => document.fonts.check('700 16px Tektur'))).toBe(true);
    expect(errors).toEqual([]);
    await context.setOffline(false);

    // An older kept page does not get in the way of the one on the server.
    await page.evaluate(async () => {
      const [name] = await caches.keys();
      await (await caches.open(name!)).put('./index.html', new Response('<title>old</title>', { headers: { 'content-type': 'text/html' } }));
    });
    await page.reload();
    await expect(page.locator('#screen-title, #screen-return').first()).toBeVisible();
  });
});

test('it says once that it can have an icon of its own, and Settings has the button while the browser offers one', async ({ page }) => {
  await open(page);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  const icons = await page.evaluate(async () => {
    const m = await (await fetch('./manifest.webmanifest')).json();
    return Promise.all((m.icons as { src: string; sizes: string }[]).map(async (i) => {
      const img = await createImageBitmap(await (await fetch(i.src)).blob());
      return `${img.width}x${img.height}` === i.sizes;
    }));
  });
  expect(icons).toEqual([true, true, true]);

  await page.locator('#screen-title [data-act="settings"]').click();
  await expect(page.locator('#set-home')).toHaveCount(0);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(e, { prompt: async () => { (window as unknown as { asked: number }).asked = 1; }, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
    window.dispatchEvent(e);
  });
  await expect(page.locator('#set-home')).toBeVisible();
  await page.locator('#screen-settings [data-act="back"]').click();
  await expect(page.locator('#toasts')).toContainText('its own icon');
  await page.locator('#screen-title [data-act="settings"]').click();
  await page.locator('#set-home [data-act="install"]').click();
  await expect(page.locator('#set-home')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('shardstorm.home'))).toBe('1');
});
