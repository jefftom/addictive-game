import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

type App = { save: { storm: { unlocked: number; level: number }; loadout: { ult: Record<string, string>; paint: Record<string, string> } }; world: { cfg: { storm: number }; players: { ult: string }[] } | null; state: string };

const read = <T>(page: Page, f: (app: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

const VETERAN = {
  version: 2,
  rank: 9,
  tutorialDone: true,
  story: { introSeen: true },
  stats: { runs: 30, victories: 3 },
  storm: { unlocked: 3, level: 0, won: { spark: 2 } },
  mastery: { spark: 40000, vanguard: 9000 },
  guide: { seen: { 'enemy:drifter': 12 }, paid: 0 },
};

async function open(page: Page, save: object | null): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await skipIntro(page, 3);
  if (save) await page.addInitScript((s) => { if (!localStorage.getItem('goals')) { localStorage.setItem('goals', '1'); localStorage.setItem('shardstorm.save', JSON.stringify(s)); } }, save);
  await page.goto('/');
  await expect(page.locator('#screen-title')).toBeVisible();
  return errors;
}

test('the ladder is locked before the first win', async ({ page }) => {
  const errors = await open(page, null);
  await expect(page.locator('#screen-title [data-act="storm"]')).toContainText('Win once');
  await page.locator('#screen-title [data-act="storm"]').click();
  await expect(page.locator('[data-storm]')).toHaveCount(11);
  await expect(page.locator('[data-storm]:not([disabled])')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a chosen Storm Level and a lent ultimate are flown and survive a reload', async ({ page }) => {
  const errors = await open(page, VETERAN);
  await page.locator('#screen-title [data-act="hangar"]').click();
  await page.locator('.ship-card[data-ship="spark"] [data-ult="ram"], [data-ship="spark"][data-ult="ram"]').first().click();
  await page.locator('[data-ship="spark"][data-paint="ace"]').click();
  await expect(page.locator('[data-ship="spark"][data-paint="ace"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#screen-hangar [data-act="back"]').click();
  await page.locator('#screen-title [data-act="storm"]').click();
  await page.locator('[data-storm="3"]').click();
  await expect(page.locator('[data-storm="3"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.storm-now')).toContainText('Level 3');
  await page.reload();
  await expect(page.locator('#screen-title [data-act="play"]')).toContainText('Storm Level 3');
  expect(await read(page, (a) => [a.save.loadout.ult.spark, a.save.loadout.paint.spark])).toEqual(['ram', 'ace']);
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => read(page, (a) => a.state)).toBe('playing');
  expect(await read(page, (a) => [a.world!.cfg.storm, a.world!.players[0]!.ult])).toEqual([3, 'ram']);
  expect(errors).toEqual([]);
});

test('the Field Guide shows what was met and hints at the rest', async ({ page }) => {
  await open(page, VETERAN);
  await page.locator('#screen-title [data-act="log"]').click();
  await page.locator('#screen-log [data-tab="guide"]').click();
  await expect(page.locator('.guide-card:not(.unknown)')).toHaveCount(1);
  await expect(page.locator('.guide-card:not(.unknown)')).toContainText('Drone');
  await expect(page.locator('.guide-card.unknown').first()).toContainText('Not met yet');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('a run climbs the Fleet Board and the place is paid once', async ({ page }) => {
  type Run = App & { renderer: { arena: { chase: { next: { id: string }; passedT: number } | null } }; save: { cores: number; board: { best: number; paid: number }; pace: Record<string, unknown> }; world: { score: number; time: number; gameOver: boolean; addScore(n: number): void } | null };
  const errors = await open(page, { ...VETERAN, stats: { runs: 3, bestScore: 5000 }, board: { best: 5000, paid: 2 } });
  await expect(page.locator('.board-goal')).toContainText('2,501 more beats W.I.N.K.');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => read(page, (a) => a.state)).toBe('playing');
  await read(page, (a) => (a as Run).world!.addScore(20_000 - (a as Run).world!.score));
  await expect.poll(() => read(page, (a) => (a as Run).renderer.arena.chase?.next.id)).toBe('warden');
  await read(page, (a) => { (a as Run).world!.gameOver = true; });
  const panel = page.locator('#screen-results .board-panel');
  await expect(panel).toContainText('to go', { timeout: 20_000 });
  await expect(panel).toContainText('Beaten!');
  await expect(page.locator('#res-rewards')).toContainText('Fleet Board: 2 places up');
  expect(await read(page, (a) => [(a as Run).save.board.paid, Object.keys((a as Run).save.pace)])).toEqual([4, ['1']]);
  await panel.locator('[data-act="board"]').click();
  await expect(page.locator('#screen-log .board-row')).toHaveCount(18);
  await expect(page.locator('#screen-log .board-row.you')).toContainText('14');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('Trials keep the Fleet Board out of the way', async ({ page }) => {
  await open(page, VETERAN);
  await page.goto('/?trial=duel');
  await expect.poll(() => read(page, (a) => a.state)).toBe('playing');
  expect(await page.evaluate('window.shardstorm.renderer.arena.chase')).toBeNull();
});
