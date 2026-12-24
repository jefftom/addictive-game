import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type Signal = { id: string; x: number; y: number; progress: number };
type Pilot = { x: number; y: number; dashT: number; dashId: number; invuln: number };
type World = {
  time: number; players: Pilot[]; mates: { id: string }[]; enemies: unknown[];
  signals: { active: Signal | null; start(w: World, id: string): void };
};
type App = { world: World; state: string; pause(): void; endRun(): void; startRun(daily: boolean): void };

const on = <T>(page: Page, f: (app: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
const saved = (page: Page): Promise<{ mates: { aboard: string | null; flown: Record<string, number> } }> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save')!));

test('a stranded kitten is dug out of a pod, stays aboard and can be left at home', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await skipIntro(page, 1);
  await page.goto('/?seed=77');
  await page.locator('#screen-title [data-act="hangar"]').click();
  const bench = page.locator('#screen-hangar .mates');
  await expect(bench).toContainText('0 of 8 rescued', { ignoreCase: true });
  await expect(bench.locator('button')).toHaveCount(0);
  await page.locator('#screen-hangar [data-act="back"]').click();

  await on(page, (a) => a.startRun(false));
  await on(page, (a) => a.world.signals.start(a.world, 'pod'));
  // Three dashes through the crystal.
  for (let i = 1; i <= 3; i++) {
    await on(page, (a) => {
      const w = a.world, p = w.players[0]!, s = w.signals.active!;
      w.enemies.length = 0;
      p.invuln = 99;
      p.x = s.x;
      p.y = s.y;
      p.dashId++;
      p.dashT = 0.1;
    });
    await expect.poll(() => page.evaluate(`window.shardstorm.world.mates.length + (window.shardstorm.world.signals.active?.progress ?? 3)`)).toBeGreaterThanOrEqual(i);
  }
  await expect.poll(() => on(page, (a) => a.world.mates.map((m) => m.id))).toEqual(['crumb']);

  await on(page, (a) => a.pause());
  await expect(page.locator('#screen-pause')).toContainText('Flying along: Crumb');
  await on(page, (a) => a.endRun());
  const results = page.locator('#screen-results .res-mates');
  await expect(results).toContainText('Crumb');
  await expect(results).toContainText('Flies with you from now on');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect((await saved(page)).mates.aboard).toBe('crumb');

  // Aboard from the first second of the next run, but not on the Daily.
  await on(page, (a) => a.startRun(false));
  expect(await on(page, (a) => a.world.mates.map((m) => m.id))).toEqual(['crumb']);
  await on(page, (a) => a.startRun(true));
  expect(await on(page, (a) => a.world.mates.length)).toBe(0);

  await page.goto('/');
  await page.locator('#screen-title [data-act="hangar"]').click();
  const seat = bench.locator('[data-mate="crumb"]');
  await expect(seat).toHaveAttribute('aria-pressed', 'true');
  await expect(bench).toContainText('Found in a pod the size of a teapot');
  await seat.click();
  await expect(seat).toHaveAttribute('aria-pressed', 'false');
  await expect(seat).toBeFocused();
  expect((await saved(page)).mates.aboard).toBeNull();
  await seat.click();
  expect((await saved(page)).mates.aboard).toBe('crumb');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
