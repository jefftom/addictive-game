import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';

type App = { state: string; world: World | null };
interface Saved { rank: number; cores: number; stats: { runs: number }; settings: { music: number }; captain: { id: string; name: string; seat: number }; crew: Saved[] }

const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
const saved = (page: Page): Promise<Saved> => page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save')!) as Saved);
const names = (s: Saved): string[] => [s, ...s.crew].map((c) => c.captain.name).sort();

const ada = { version: 2, tutorialDone: true, story: { introSeen: true }, rank: 14, cores: 500, stats: { runs: 60, bestScore: 50_000 }, captain: { id: 'ada', name: 'Ada', seat: 0 } };
const pip = { version: 2, tutorialDone: true, story: { introSeen: true }, rank: 4, cores: 70, stats: { runs: 8, bestScore: 3000 }, captain: { id: 'pip', name: 'Pip', seat: 1 } };

async function title(page: Page, save: object = ada): Promise<void> {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(s));
  }, save);
  await page.goto('/?fx=0');
  await expect(page.locator('#screen-title')).toBeVisible();
}

/** Two tabs, full devices and leftovers: nobody's progress is lost to any of them. */
test('a tab that was left open does not undo what happened in another', async ({ page, context }) => {
  await title(page);
  const other = await context.newPage();
  await title(other);
  await other.locator('[data-act="captains"]').click();
  await other.locator('.newcomer input').fill('Ben');
  await other.locator('.newcomer input').press('Enter');
  await expect(other.locator('#screen-crawl')).toBeVisible();

  // The first tab has heard, and what is changed there is changed for the captain who is flying now.
  await expect(page.locator('#screen-title .who-chip')).toContainText('Ben');
  await page.locator('#screen-title [data-act="settings"]').click();
  await page.locator('#set-music').fill('20');
  await expect.poll(async () => (await saved(page)).settings.music).toBe(0.2);
  const now = await saved(page);
  expect(names(now)).toEqual(['Ada', 'Ben']);
  expect(now.crew[0]).toMatchObject({ rank: 14, cores: 500 });
});

test('a run is booked to whoever flew it, whatever happened in another tab', async ({ page, context }) => {
  await title(page, { ...ada, crew: [pip] });
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => on(page, (a) => (a.state === 'playing' ? a.world!.time : 0))).toBeGreaterThan(0.5);
  await on(page, (a) => {
    a.world!.addXp = () => {};
    a.world!.players[0]!.hp = 1e9;
    a.world!.time = 60;
  });
  const other = await context.newPage();
  await title(other);
  await other.locator('[data-act="captains"]').click();
  await other.locator('[data-act="sit"]').click();
  await expect(other.locator('#screen-title .who-chip')).toContainText('Pip');

  await expect.poll(() => on(page, (a) => (a as unknown as { save: Saved }).save.captain.name)).toBe('Ada');
  await page.locator('#pause-btn').click();
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results')).toBeVisible();
  const now = await saved(page);
  expect(now).toMatchObject({ captain: { name: 'Ada' }, stats: { runs: 61 } });
  expect(now.cores).toBeGreaterThan(500);
  expect(now.crew).toHaveLength(1);
  expect(now.crew[0]).toMatchObject({ rank: 4, cores: 70, stats: { runs: 8 }, captain: { name: 'Pip' } });
});

test('somebody new finds the chair empty', async ({ page }) => {
  await title(page);
  await page.evaluate(() => {
    localStorage.setItem('shardstorm.fridge.1', JSON.stringify([{ img: 'data:image/jpeg;base64,AAAA', text: 'from somebody else' }]));
    localStorage.setItem('shardstorm.run.1', JSON.stringify({ log: '', at: { time: 200 } }));
  });
  await page.locator('[data-act="captains"]').click();
  await page.locator('.newcomer [type="submit"]').click();
  await expect(page.locator('#screen-crawl')).toBeVisible();
  expect(await page.evaluate(() => [localStorage.getItem('shardstorm.fridge.1'), localStorage.getItem('shardstorm.run.1')])).toEqual([null, null]);
});

test('a browser that keeps nothing says so while there is time to save a copy', async ({ page }) => {
  await title(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await page.locator('[data-act="captains"]').click();
  await page.locator('.selected input').fill('Ada B');
  await page.locator('#screen-captains [data-act="back"]').click();
  await expect(page.locator('#toasts')).toContainText('not keeping your progress');
  await page.locator('[data-act="captains"]').click();
  await expect(page.locator('.captain-file')).toContainText('Save a copy before you close the game');
});
