import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type App = { world: { pendingLevelUps: number; time: number; players: { jettisons: number; jettisoned: string[]; build: unknown }[] }; state: string; openLevelUp(): void; startRun(daily: boolean, roster?: { ship: string; device: string }[]): void };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

async function levelUp(page: Page, coop = false): Promise<void> {
  await skipIntro(page);
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, rank: 5, tutorialDone: true, story: { introSeen: true } })));
  await page.goto('/?seed=77');
  if (coop) await on(page, (a) => a.startRun(false, [{ ship: 'spark', device: 'kbA' }, { ship: 'vanguard', device: 'kbB' }]));
  else await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
  await on(page, (a) => { a.world.pendingLevelUps = 1; a.openLevelUp(); });
  await expect(page.locator('#screen-levelup')).toBeVisible();
  await page.waitForTimeout(450);
}

const names = (page: Page) => page.locator('#screen-levelup .o-name').allTextContents();

test('a jettisoned card is replaced in place and the pick still follows', async ({ page }) => {
  await levelUp(page);
  const s = page.locator('#screen-levelup'), before = await names(page);
  const build = await on(page, (a) => JSON.stringify(a.world.players[0]!.build));
  await s.locator('[data-act="toss"]').click();
  await expect(s.locator('.lu-toss')).toBeVisible();
  const i = Number(await s.locator('[data-pick]:not([disabled])').first().getAttribute('data-pick'));
  await s.locator(`[data-pick="${i}"]`).click();
  await expect(s.locator('.lu-toss')).toHaveCount(0);
  const after = await names(page);
  expect(after[i]).not.toBe(before[i]);
  expect(after.filter((_, j) => j !== i)).toEqual(before.filter((_, j) => j !== i));
  expect(await on(page, (a) => [a.state, a.world.players[0]!.jettisons, a.world.players[0]!.jettisoned.length])).toEqual(['levelup', 0, 1]);
  expect(await on(page, (a) => JSON.stringify(a.world.players[0]!.build))).toBe(build);
  await expect(s.locator('[data-act="toss"]')).toBeDisabled();
  expect(await s.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.waitForTimeout(450);
  await s.locator('[data-pick="0"]').click();
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
});

test('the keyboard arms, disarms and jettisons', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'keyboard');
  await levelUp(page);
  const s = page.locator('#screen-levelup');
  await page.keyboard.press('x');
  await expect(s).toHaveClass(/tossing/);
  await page.keyboard.press('Escape');
  await expect(s).not.toHaveClass(/tossing/);
  await page.keyboard.press('x');
  const i = Number(await s.locator('[data-pick]:not([disabled])').first().getAttribute('data-pick'));
  await page.keyboard.press(`Digit${i + 1}`);
  await expect.poll(() => on(page, (a) => a.world.players[0]!.jettisoned.length)).toBe(1);
  expect(await on(page, (a) => a.state)).toBe('levelup');
});

test('only the picking captain can use the airlock', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'co-op needs keyboards');
  await levelUp(page, true);
  const s = page.locator('#screen-levelup');
  await page.keyboard.press('Delete');
  await expect(s).not.toHaveClass(/tossing/);
  await page.keyboard.press('x');
  await expect(s).toHaveClass(/tossing/);
});
