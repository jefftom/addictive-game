import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

type App = { state: string; world: World | null; save: { bell: { by: string | null; won: number } }; renderer: { callouts: { items: { text: string }[] }; entrance: { cast: { score: string }[] } } };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

/** Jumps to just before the first gate, and waits for whoever holds it. */
async function firstGate(page: Page): Promise<string> {
  await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
  await on(page, (a) => {
    const w = a.world!;
    w.addXp = () => {};
    w.time = 179.5;
    w.players[0]!.invuln = 1e6;
  });
  await expect.poll(() => on(page, (a) => a.world!.boss?.kind ?? null), { timeout: 20_000 }).not.toBeNull();
  return on(page, (a) => a.world!.boss!.kind);
}

test('a captain keeps the bell of a ship they brought down, and gives it back when beaten', async ({ page }) => {
  await skipIntro(page, 2);
  await page.goto('/?fx=0');
  await expect(page.locator('#screen-title [data-act="play"]')).not.toContainText('bell');
  await page.locator('#screen-title [data-act="play"]').click();
  expect(await firstGate(page)).toBe('warden');
  await on(page, (a) => {
    const w = a.world!, p = w.players[0]!;
    p.invuln = p.dashT = 0;
    p.shieldReady = false;
    w.hurtPlayer(1e6, p.x - 10, p.y, 0, { kind: 'projectile' });
    w.engine!.t = 4;
    p.x += 900;
  });

  const results = page.locator('#screen-results');
  await expect(results).toBeVisible({ timeout: 20_000 });
  await expect(results.locator('.bell-line')).toContainText("The Warden has your ship's bell");
  await expect(results.locator('.bell-line')).toContainText('at the first gate on your next run');
  const again = results.locator('[data-act="again"]');
  await expect(again).toContainText('The Warden has your bell');
  // Nothing on the screen runs out of room.
  expect(await results.evaluate((s) => [...s.querySelectorAll<HTMLElement>('.bell-line, .result-actions .btn')].filter((e) => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);

  await page.waitForTimeout(1100);
  await again.click();
  await expect.poll(() => on(page, (a) => a.world?.time ?? 99)).toBeLessThan(20);
  expect(await firstGate(page)).toBe('warden');
  await expect.poll(() => on(page, (a) => a.renderer.entrance.cast.map((c) => c.score).join())).toContain('HAS YOUR BELL');
  await on(page, (a) => a.world!.killEnemy(a.world!.boss!, false, 0));
  await expect.poll(() => on(page, (a) => a.renderer.callouts.items.map((c) => c.text)), { timeout: 15_000 }).toContain('THE BELL IS HOME');
  await expect(page.locator('#sr-announce')).toContainText('The bell is home');

  await page.keyboard.press('Escape');
  await expect.poll(() => on(page, (a) => a.state)).toBe('paused');
  await page.waitForTimeout(1100);
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(results.locator('.bell-line')).toContainText('The bell is home');
  await expect(again).not.toContainText('bell');
  expect(await on(page, (a) => a.save.bell)).toEqual({ by: null, won: 1 });
});
