import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

async function results(page: Page): Promise<void> {
  await skipIntro(page);
  await page.goto('/?autoplay&seed=5&warp=70');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate('window.shardstorm.state')).toBe('playing');
  await page.evaluate('window.shardstorm.endRun()');
  await expect(page.locator('#screen-results')).toBeVisible();
}

test('the results screen shows the run minute by minute and copies it as text', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await results(page);
  await expect(page.locator('.run-strip i')).toHaveCount(10);
  await expect(page.locator('.run-strip .none')).toHaveCount(8);
  const button = page.locator('[data-act="copy-card"]');
  await button.click();
  await expect(button).toHaveText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('SHARDSTORM');
  expect(text).toMatch(/01:\d\d · [\d,]+ pts/);
});

test('without any clipboard the card is shown to be selected by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.execCommand = () => false;
  });
  await results(page);
  await page.locator('[data-act="copy-card"]').click();
  await expect(page.locator('.run-text')).toContainText('SHARDSTORM');
  expect(await page.locator('#screen-results').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});
