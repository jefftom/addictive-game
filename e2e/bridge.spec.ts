import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';

type App = { state: string; world: World | null };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

test('the bridge fills up with what the captains leave behind, and answers to a touch', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const press = (sel: string) => page.locator(sel)[isMobile ? 'tap' : 'click']();
  await page.addInitScript(() => {
    if (!localStorage.getItem('shardstorm.save')) {
      localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, stats: { runs: 9 }, story: { introSeen: true }, guide: { seen: { 'captain:warden': 4 } } }));
    }
  });
  await page.goto('/?fx=0&seed=3');

  // Something new to read comes first; the next visit is a look around.
  const log = page.locator('#screen-log'), says = log.locator('.bridge-says');
  await press('#screen-title [data-act="log"]');
  await expect(log.locator('[data-tab="entries"]')).toHaveAttribute('aria-selected', 'true');
  await press('[data-tab="bridge"]');
  await expect(log.locator('.trophy')).toHaveCount(7);
  await expect(log.locator('.trophy.empty')).toHaveCount(6);
  await expect(says).not.toBeEmpty();

  await press('[data-trophy="warden"]');
  await expect(says).toContainText('The List');
  await expect(says).toContainText('1 more for a silver stand');
  await press('[data-trophy="hydra"]');
  await expect(says).toContainText('An empty spot');
  await expect(log).not.toContainText('Hydra');
  await press('[data-act="ring"]');
  await expect(says).toContainText('DING!');
  await press('[data-act="stroke"]');
  await expect(says).toContainText('Mrrp.');
  await press('[data-act="fridge"]');
  await expect(says).toContainText('EMPTY');
  expect(await log.evaluate((s) => s.scrollWidth - s.clientWidth)).toBeLessThanOrEqual(0);
  await press('#screen-log [data-act="back"]');

  // A captain falls: the results say so, and the way there is a button.
  await press('#screen-title [data-act="play"]');
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
  await on(page, (a) => {
    const w = a.world!;
    w.addXp = () => {};
    w.players[0]!.invuln = 1e6;
    w.time = 179.5;
  });
  await expect.poll(() => on(page, (a) => a.world!.boss?.kind ?? null), { timeout: 20_000 }).not.toBeNull();
  await on(page, (a) => a.world!.killEnemy(a.world!.boss!, false, 0));
  await expect.poll(() => on(page, (a) => a.world!.boss)).toBeNull();
  await page.keyboard.press('Escape');
  await expect.poll(() => on(page, (a) => a.state)).toBe('paused');
  await page.waitForTimeout(1100);
  await press('#screen-pause [data-act="quit"]');
  const unlock = page.locator('#screen-results .trophy-unlock');
  await expect(unlock).toContainText('SILVER STAND');
  await page.waitForTimeout(1100);
  await unlock.locator('[data-act="bridge"]').click();
  await expect(log.locator('[data-trophy="warden"]')).toHaveClass(/s2/);
  await expect(log.locator('[data-trophy="warden"]')).toContainText('5');
  expect(errors).toEqual([]);
});
