import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';

type App = { state: string; world: World | null; renderer: { callouts: { items: { text: string }[] } } };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;

/** Several captains on one device: a chair each, everybody's best on the Fleet Board, and a file to take one along. */
interface Saved { rank: number; cores: number; captain: { name: string; seat: number }; crew: Saved[]; settings: { master: number }; board: { best: number } }

async function title(page: Page, save: Record<string, unknown>): Promise<void> {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(s));
    // Phones hand files to the share sheet, which a test cannot open.
    Object.defineProperty(navigator, 'canShare', { value: undefined });
  }, { version: 2, tutorialDone: true, story: { introSeen: true }, ...save });
  await page.goto('/');
  await expect(page.locator('#screen-title')).toBeVisible();
}

const saved = (page: Page): Promise<Saved> => page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save')!) as Saved);
const open = (page: Page): Promise<void> => page.locator('#screen-title [data-act="captains"]').click();

test('somebody new takes a chair, plays their own game, and gives it back', async ({ page }) => {
  await title(page, { rank: 14, cores: 900, stats: { runs: 60, bestScore: 50_000 }, board: { best: 50_000, paid: 17 }, settings: { master: 0.3 } });
  await open(page);
  const screen = page.locator('#screen-captains');
  await screen.locator('.selected input').fill('Ada R');
  await expect(screen.locator('.selected h3')).toHaveText('▲ Ada R');
  await screen.locator('.selected [data-act="dice"]').click();
  await expect(screen.locator('.selected input')).not.toHaveValue('Ada R');
  await screen.locator('.selected input').fill('Ada');
  await screen.locator('.newcomer input').fill('Pip');
  await screen.locator('.newcomer input').press('Enter');

  // Their first launch, so they get the briefing. How loud it is stays as it was.
  await expect(page.locator('#screen-crawl')).toBeVisible();
  await page.waitForTimeout(900); // a key that was still down does not skip it
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-title')).toBeVisible();
  await expect(page.locator('#screen-title .who-chip')).toContainText('Pip');
  await expect(page.locator('#screen-title [data-act="workshop"]')).toHaveCount(0);
  expect(await saved(page)).toMatchObject({ rank: 1, cores: 0, settings: { master: 0.3 }, captain: { name: 'Pip', seat: 1 }, crew: [{ rank: 14, cores: 900, captain: { name: 'Ada', seat: 0 } }] });

  await page.reload();
  await open(page);
  await expect(screen.locator('[data-act="sit"]')).toBeFocused();
  await screen.locator('[data-act="sit"]').click();
  await expect(page.locator('#screen-title .who-chip')).toContainText('Ada');
  await expect(page.locator('#screen-title .rank-num')).toHaveText('14');

  await open(page);
  await screen.locator('[data-act="bye"]').click();
  await expect(screen.locator('[data-act="stay"]')).toBeFocused();
  await screen.locator('[data-act="stay"]').click();
  expect((await saved(page)).crew).toHaveLength(1);
  await screen.locator('[data-act="bye"]').click();
  await screen.locator('[data-act="farewell"]').click();
  await expect(screen.locator('.captain-card:not(.newcomer)')).toHaveCount(1);
  expect(await saved(page)).toMatchObject({ rank: 14, crew: [] });
});

test("another captain's best is there to beat, in the run and after it", async ({ page }) => {
  const pip = { version: 2, rank: 4, stats: { runs: 8, bestScore: 30_000 }, board: { best: 30_000, paid: 5 }, captain: { id: 'pip', name: 'Pip', seat: 1 }, story: { introSeen: true } };
  await title(page, { rank: 6, stats: { runs: 9, bestScore: 24_000 }, board: { best: 24_000, paid: 17 }, captain: { id: 'ada', name: 'Ada', seat: 0 }, crew: [pip] });
  await expect(page.locator('.board-goal')).toContainText('6,001 more beats Pip');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => on(page, (a) => (a.state === 'playing' ? a.world!.time : 0))).toBeGreaterThan(0.5);
  await on(page, (a) => {
    a.world!.addXp = () => {};
    a.world!.players[0]!.hp = 1e9;
    a.world!.score = 30_100;
  });
  await expect.poll(() => on(page, (a) => a.renderer.callouts.items.map((c) => c.text)), { timeout: 15_000 }).toContain('PASSED PIP');
  await page.keyboard.press('Escape');
  await expect.poll(() => on(page, (a) => a.state)).toBe('paused');
  await page.waitForTimeout(1100);
  await page.locator('#screen-pause [data-act="quit"]').click();
  const results = page.locator('#screen-results');
  await expect(results).toBeVisible();
  await expect(results.locator('.stamp', { hasText: 'AHEAD OF PIP' })).toBeVisible();
  await expect(results.locator('.board-row.mate.beaten')).toContainText('Beaten!');

  // Pass it on: Pip hears about it.
  await results.locator('[data-act="captains"]').click();
  await page.locator('#screen-captains [data-act="sit"]').click();
  await expect(page.locator('.toast', { hasText: 'Ada went past your best' })).toBeVisible();
  await expect(page.locator('#screen-title .who-chip')).toContainText('Pip');
});

test('a captain moves to another device in a file, and sits down next to whoever is there', async ({ page, browser }, info) => {
  await title(page, { rank: 14, cores: 900, stats: { runs: 60, bestScore: 2_000_000 }, settings: { master: 0.3 }, captain: { id: 'ada', name: 'Ada', seat: 0 } });
  await open(page);
  const copy = page.locator('.captain-file [data-act="copy"]');
  const [download] = await Promise.all([page.waitForEvent('download'), copy.click()]);
  expect(download.suggestedFilename()).toBe('shardstorm-captain-rank-14.txt');
  const path = info.outputPath('captain.txt');
  await download.saveAs(path);
  await expect(copy).toHaveText('Copy saved');

  const context = await browser.newContext({ ...info.project.use });
  const other = await context.newPage();
  await title(other, { rank: 3, stats: { runs: 5, bestScore: 40_000 }, settings: { master: 0.7 }, captain: { id: 'pip', name: 'Pip', seat: 0 } });
  await open(other);
  const file = other.locator('.captain-file');
  const bring = async (contents: string): Promise<void> => file.locator('input[type="file"]').setInputFiles({ name: 'captain.txt', mimeType: 'text/plain', buffer: Buffer.from(contents) });
  const text = await readFile(path, 'utf8');

  await bring(text.slice(0, 200));
  await expect(other.locator('.toast').filter({ hasText: 'There is no captain in that file' })).toBeVisible();
  expect(await saved(other)).toMatchObject({ rank: 3, crew: [] });

  await bring(text);
  await expect(other.locator('#screen-title .who-chip')).toContainText('Ada');
  await other.reload();
  expect(await saved(other)).toMatchObject({ rank: 14, cores: 900, settings: { master: 0.7 }, captain: { name: 'Ada', seat: 1 }, crew: [{ rank: 3, captain: { name: 'Pip', seat: 0 } }] });

  // The same captain again is not a second one, and does not lose anything unasked.
  await other.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('shardstorm.save')!) as Saved;
    localStorage.setItem('shardstorm.save', JSON.stringify({ ...s, rank: 15 }));
  });
  await other.reload();
  await open(other);
  await bring(text);
  await expect(file).toContainText('Ada is here already. In the file: Rank 14 · 60 runs, best 2,000,000. In the chair: Rank 15');
  await file.locator('[data-act="keep"]').click();
  expect((await saved(other)).rank).toBe(15);
  await bring(text);
  await file.locator('[data-act="take"]').click();
  await expect(other.locator('#screen-title')).toBeVisible();
  expect(await saved(other)).toMatchObject({ rank: 14, captain: { seat: 1 }, crew: [{ captain: { name: 'Pip' } }] });
  await context.close();
});

test('starting over leaves the other captains alone', async ({ page }) => {
  await title(page, { rank: 9, stats: { runs: 4 }, captain: { id: 'ada', name: 'Ada', seat: 0 }, crew: [{ version: 2, rank: 5, captain: { id: 'pip', name: 'Pip', seat: 1 } }] });
  await page.locator('#screen-title [data-act="settings"]').click();
  await expect(page.locator('#screen-settings')).toContainText("Erases Ada's cores");
  await page.locator('#reset-row [data-act="reset"]').click();
  await page.locator('#reset-row [data-act="confirm"]').click();
  await expect(page.locator('#screen-title .who-chip')).toContainText('Ada');
  expect(await saved(page)).toMatchObject({ rank: 1, captain: { name: 'Ada' }, crew: [{ rank: 5, captain: { name: 'Pip' } }] });
});
