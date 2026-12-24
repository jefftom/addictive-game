import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

type App = { state: string; world: World | null; ui: { tutorial(title: string | null, text?: string): void }; renderer: { callouts: { items: { text: string }[] } } };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
/** Into a run, and one blow too many. */
const wreck = async (page: Page): Promise<void> => {
  await skipIntro(page, 2);
  await page.goto('/');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => on(page, (a) => a.state === 'playing' && a.world!.time > 0.5)).toBe(true);
  await on(page, (a) => {
    const w = a.world!, p = w.players[0]!;
    w.addXp = () => {};
    a.ui.tutorial('SOME ADVICE', 'That can wait');
    p.invuln = p.dashT = 0;
    p.shieldReady = false;
    w.hurtPlayer(1e6, p.x - 10, p.y, 0, { kind: 'projectile' });
  });
};

test('the engine goes overboard, and catching it puts the run back on its feet', async ({ page }) => {
  await wreck(page);
  await expect(page.locator('#tutorial')).toBeHidden();
  await expect.poll(() => on(page, (a) => a.renderer.callouts.items.map((c) => c.text))).toContain('ENGINE OVERBOARD');
  expect(await on(page, (a) => a.state)).toBe('playing');
  // Stay on it: it has to be clear of the ship before it can be caught.
  await on(page, (a) => { const w = a.world!, go = () => { if (!w.engine) return; [w.players[0]!.x, w.players[0]!.y] = [w.engine.x, w.engine.y]; requestAnimationFrame(go); }; go(); });
  await expect.poll(() => on(page, (a) => [a.world!.engine, a.world!.runStats.catches])).toEqual([null, 1]);
  await expect.poll(() => on(page, (a) => a.renderer.callouts.items.map((c) => c.text))).toContain('GOOD CATCH');
  await expect(page.locator('#tutorial')).toBeVisible();
  expect(await on(page, (a) => a.state === 'playing' && a.world!.players[0]!.hp > 0)).toBe(true);
});

test('left to go cold, it ends the run', async ({ page }) => {
  await wreck(page);
  await on(page, (a) => { a.world!.engine!.t = 4; a.world!.players[0]!.x += 900; });
  await expect(page.locator('#screen-results')).toBeVisible({ timeout: 20_000 });
});
