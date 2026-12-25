import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import type { GhostRace } from '../src/meta/ghosts';
import type { SaveData } from '../src/meta/save';
import type { Renderer } from '../src/render/renderer';
import { skipIntro } from './helpers';

type App = { state: string; world: World | null; save: SaveData; renderer: Renderer; race: GhostRace | null; chase: { hud: { lead: number | null } } | null; startRun(daily: boolean): void; pause(): void; startTrial(id: string): void; endRun(): void };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
const flying = (page: Page) => expect.poll(() => on(page, (a) => a.state === 'playing' && a.world!.time > 0.3));
const toast = (page: Page, text: string) => expect(page.locator('.toast').filter({ hasText: text })).toBeVisible({ timeout: 15_000 });

test('a trial is raced against its best attempt: a pale ship on a shared course, a number everywhere else', async ({ page }) => {
  await skipIntro(page, 2);
  await page.goto('/');
  // Hold the circle for a while, then crash: that is the ghost.
  await on(page, (a) => a.startTrial('ceasefire'));
  await flying(page).toBe(true);
  expect(await on(page, (a) => a.race)).toBeNull();
  await on(page, (a) => { a.world!.players[0]!.hp = 0.001; a.world!.players[0]!.invuln = 0; });
  const end = page.locator('#screen-trialend');
  await expect(end).toBeVisible({ timeout: 30_000 });
  await expect(end).toContainText('flies along as your ghost');
  const path = await on(page, (a) => a.save.ghosts.trials.ceasefire!);
  expect(path.length).toBeGreaterThan(4);
  await page.waitForTimeout(600);
  await end.locator('[data-act="retry"]').click();
  await toast(page, 'The pale ship is you');
  expect(await on(page, (a) => a.save.ghosts.met)).toEqual({ ship: true, gap: false });
  expect(await on(page, (a) => (a.renderer.ghosts as unknown as { ghost: unknown }).ghost !== null)).toBe(true);

  // Where something is counted, how far ahead stands beside the count.
  await flying(page).toBe(true);
  await on(page, (a) => { a.pause(); a.startTrial('contact'); });
  await expect.poll(() => on(page, (a) => a.world!.trial!.def.id)).toBe('contact');
  await flying(page).toBe(true);
  await on(page, (a) => { a.world!.runStats.dashKills = 40; a.world!.time = 59.9; });
  await expect(end).toBeVisible();
  await expect(end).not.toContainText('ghost');
  await page.waitForTimeout(600);
  await end.locator('[data-act="retry"]').click();
  await toast(page, '▲ is ahead of your best attempt');
  await flying(page).toBe(true);
  await on(page, (a) => { a.world!.runStats.dashKills = 300; });
  await expect.poll(() => on(page, (a) => a.renderer.arena.race?.gap?.by ?? 0)).toBeGreaterThan(200);
  expect(await on(page, (a) => (a.renderer.ghosts as unknown as { ghost: unknown }).ghost)).toBeNull();
});

test("today's Daily is raced against its own best, and the setting turns every race off", async ({ page }) => {
  await skipIntro(page, 2);
  await page.goto('/');
  await on(page, (a) => a.startRun(true));
  await flying(page).toBe(true);
  expect(await on(page, (a) => a.chase!.hud.lead)).toBeNull();
  await on(page, (a) => { a.world!.addXp = () => {}; a.world!.time = 65; a.world!.score = 5000; });
  await page.waitForTimeout(300);
  await on(page, (a) => a.endRun());
  expect(await on(page, (a) => a.save.ghosts.daily!.pace.score)).toBeGreaterThanOrEqual(5000);
  await on(page, (a) => a.startRun(true));
  await flying(page).toBe(true);
  await on(page, (a) => { a.world!.addXp = () => {}; a.world!.time = 40; });
  await expect.poll(() => on(page, (a) => a.chase!.hud.lead)).toBeLessThan(0);
  await on(page, (a) => { a.endRun(); a.save.settings.ghost = false; a.startRun(true); });
  await flying(page).toBe(true);
  await on(page, (a) => { a.world!.addXp = () => {}; a.world!.time = 40; });
  await page.waitForTimeout(1200);
  expect(await on(page, (a) => a.chase!.hud.lead)).toBeNull();
  await on(page, (a) => { a.pause(); a.endRun(); a.startTrial('contact'); });
  expect(await on(page, (a) => a.world!.trial!.def.id)).toBe('contact');
  expect(await on(page, (a) => a.race)).toBeNull();
});
