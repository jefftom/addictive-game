import { expect, test, type Page } from '@playwright/test';
import type { Input } from '../src/core/input';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

type Probe = Window & { shardstorm: { state: string; world: World; input: Input } };

/** A captain's own keys, picked in the settings and flown with. */
test.skip(({ isMobile }) => isMobile, 'a phone has no keys');

const ship = (page: Page): Promise<{ vx: number; vy: number; dashes: number }> =>
  page.evaluate(() => { const { world: w } = (window as unknown as Probe).shardstorm, p = w.players[0]!; return { vx: p.vx, vy: p.vy, dashes: p.dashId }; });

test('own keys steer and dash next to the usual ones, and are there again next time', async ({ page }) => {
  await skipIntro(page, 3);
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="settings"]').click();
  const settings = page.locator('#screen-settings');
  const pick = async (action: string, key: string): Promise<void> => {
    await settings.locator(`[data-key-for="${action}"]`).click();
    await expect(settings.locator(`[data-key-for="${action}"]`)).toContainText('any key');
    await page.keyboard.press(key);
  };
  await pick('up', 'KeyI');
  await expect(settings.locator('[data-key-for="up"]')).toContainText('Up I');
  await pick('dash', 'KeyI');
  await expect(settings.locator('[data-key-for="up"]')).toContainText('Up –');
  await expect(settings.locator('[data-key-for="dash"]')).toContainText('Dash I');
  await pick('up', 'KeyE');
  // Esc changes its mind about the key and stays on the screen, and pause is not to be had.
  await pick('ult', 'KeyP');
  await page.keyboard.press('Escape');
  await expect(settings).toBeVisible();
  await expect(settings.locator('[data-key-for="ult"]')).toContainText('Ultimate –');
  await pick('left', 'KeyJ');
  await pick('left', 'Backspace');
  await expect(settings.locator('[data-key-for="left"]')).toContainText('Left –');
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-title .hint')).toContainText('I to dash');

  await page.reload();
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.state)).toBe('playing');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await ship(page)).vy).toBeLessThan(-50);
  const before = (await ship(page)).dashes;
  await page.keyboard.press('KeyI');
  await expect.poll(async () => (await ship(page)).dashes).toBe(before + 1);
  await page.keyboard.up('KeyE');
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await ship(page)).vx).toBeGreaterThan(50);
  await page.keyboard.up('KeyD');
});

test('one press sets one key, and nothing listens any more once the settings are closed', async ({ page }) => {
  await skipIntro(page, 3);
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="settings"]').click();
  const settings = page.locator('#screen-settings'), dash = settings.locator('[data-key-for="dash"]');
  await dash.dblclick();
  await expect(dash).toContainText('any key');
  await page.keyboard.press('KeyQ');
  await expect(dash).toContainText('Dash Q');
  await page.keyboard.press('ArrowDown');
  await expect(dash).toContainText('Dash Q');
  await expect(dash).not.toBeFocused();
  // Safari gives a button no focus when it is clicked, and so takes none away later.
  await page.evaluate(() => document.addEventListener('mousedown', (e) => e.preventDefault()));
  await dash.click();
  await expect(dash).toContainText('any key');
  await settings.locator('[data-act="back"]').click();
  // The ultimate has lost its first key to the dash, so the hint names the next one.
  await expect(page.locator('#screen-title .hint')).toContainText('Q to dash · E for your ultimate');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.state)).toBe('playing');
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await ship(page)).vx).toBeGreaterThan(50);
  await page.keyboard.up('KeyD');
});
