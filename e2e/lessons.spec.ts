import { expect, test } from '@playwright/test';
import { skipIntro } from './helpers';

test('the first captain is explained once, clear of the touch buttons', async ({ page, isMobile }) => {
  await skipIntro(page);
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } })));
  await page.goto('/?autoplay&seed=11&warp=179');
  await page.locator('#screen-title [data-act="play"]').click();
  const line = page.locator('#tutorial');
  await expect(line).toContainText('RINGS LEAVE GAPS', { timeout: 20_000 });
  if (isMobile) {
    const box = (await line.boundingBox())!;
    const ult = await page.evaluate(() => {
      const r = (window as unknown as { shardstorm: { renderer: { dpr: number; arena: { ultButton: { y: number; r: number } } } } }).shardstorm.renderer;
      return (r.arena.ultButton.y - r.arena.ultButton.r) / r.dpr;
    });
    expect(box.y + box.height).toBeLessThanOrEqual(ult);
  }
  // Mission toasts wait until the line is gone.
  await page.evaluate(() => (window as unknown as { shardstorm: { ui: { toast(text: string): void } } }).shardstorm.ui.toast('Held back'));
  await expect(page.locator('#toasts')).not.toContainText('Held back');
  // A level-up covers the line for a moment without ending it, so ask the line itself.
  await expect.poll(() => line.evaluate((e) => (e as HTMLElement).hidden), { timeout: 30_000 }).toBe(true);
  await expect(page.locator('#toasts')).toContainText('Held back');
});
