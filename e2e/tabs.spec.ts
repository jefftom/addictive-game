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

const books = (page: Page) => page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('shardstorm.save')!) as Saved, run = JSON.parse(localStorage.getItem('shardstorm.run') ?? 'null') as { at: { score: number } } | null;
  return { runs: s.stats.runs, cores: s.cores, open: run && run.at.score };
});

/** On its way, at `time` seconds and with that many points, and paused. */
async function airborne(page: Page, time: number, score: number, start = '#screen-title [data-act="play"]'): Promise<void> {
  await page.locator(start).click();
  await expect.poll(() => on(page, (a) => (a.state === 'playing' ? a.world!.time : 0))).toBeGreaterThan(0.2);
  await page.evaluate(([t, s]) => {
    const { shardstorm: a } = window as unknown as { shardstorm: { world: World; pause(): void } };
    a.world.addXp = () => {};
    a.world.time = t!;
    a.world.score = s!;
    a.pause();
  }, [time, score]);
  await expect(page.locator('#screen-pause')).toBeVisible();
}

test('one run in two tabs counts once, whichever of them ends it', async ({ page, context }) => {
  await title(page);
  await airborne(page, 60, 5000);
  const other = await context.newPage();
  await title(other);
  // It is there to be carried on, but a new one takes its place.
  await expect(other.locator('#screen-title [data-act="carry"]')).toBeVisible();
  await other.locator('#screen-title [data-act="play"]').click();
  await expect.poll(async () => (await books(other)).runs).toBe(61);
  const after = await books(other);
  // The first tab hears that it is over.
  await expect(page.locator('#screen-title')).toBeVisible();
  await expect(page.locator('#toasts')).toContainText('another window');
  expect(await books(page)).toMatchObject({ runs: 61, cores: after.cores });
});

test('a run that is carried on in another tab goes on there and nowhere else', async ({ page, context }) => {
  await title(page);
  await page.goto('/?fx=0&autoplay&warp=40&seed=5');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => { const a = (window as unknown as { shardstorm: App & { pause(): void } }).shardstorm; a.pause(); return a.state; })).toBe('paused');
  const other = await context.newPage();
  await title(other);
  await other.locator('#screen-title [data-act="carry"]').click();
  await expect(other.locator('#screen-pause')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#screen-title')).toBeVisible();
  expect(await books(page)).toMatchObject({ runs: 60, open: expect.any(Number) });
  await other.locator('#screen-pause [data-act="quit"]').click();
  await expect(other.locator('#screen-results')).toBeVisible();
  expect(await books(other)).toMatchObject({ runs: 61, open: null });
});

test('a run that was left for later in another tab is not lost to the one that is flown here', async ({ page, context }) => {
  await title(page);
  await airborne(page, 5, 100);
  const other = await context.newPage();
  await title(other);
  await airborne(other, 90, 65_000);
  await other.locator('#screen-pause [data-act="later"]').click();
  await expect(other.locator('#screen-title [data-act="carry"]')).toBeVisible();
  expect(await books(other)).toEqual({ runs: 60, cores: 500, open: 65_000 });

  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results')).toBeVisible();
  expect(await books(page)).toMatchObject({ runs: 61, open: 65_000 });

  // One that is long enough to be kept itself has the other booked first.
  await page.locator('#screen-results [data-act="menu"]').click();
  await page.evaluate(() => localStorage.setItem('aside', localStorage.getItem('shardstorm.run')!));
  await airborne(page, 70, 300);
  await expect.poll(async () => (await books(page)).runs).toBe(62);
  await page.evaluate(() => localStorage.setItem('shardstorm.run', localStorage.getItem('aside')!.replace(/"id":"[^"]*"/, '"id":"elsewhere"')));
  await page.locator('#screen-pause [data-act="later"]').click();
  await expect(page.locator('#screen-title [data-act="carry"]')).toBeVisible();
  expect(await books(page)).toMatchObject({ runs: 63, open: 300 });
});

test('a game of Pass It On and the first briefing go on when something is saved in another tab', async ({ page, context }) => {
  await title(page);
  const other = await context.newPage();
  await title(other);
  const slide = async (to: string): Promise<void> => {
    await other.locator('#screen-title [data-act="settings"]').click();
    await other.locator('#set-music').fill(to);
    await other.locator('#screen-settings [data-act="back"]').click();
  };
  await page.locator('#screen-title [data-act="party"]').click();
  await page.locator('#screen-party [data-act="pass"]').click();
  await page.locator('.pass-form [type="submit"]').click();
  await expect(page.locator('#screen-pass [data-act="go"]')).toBeVisible();
  await slide('20');
  await expect.poll(() => on(page, (a) => (a as unknown as { save: Saved }).save.settings.music)).toBe(0.2);
  await expect(page.locator('#screen-pass [data-act="go"]')).toBeVisible();

  await page.goto('/?fx=0');
  await page.locator('[data-act="captains"]').click();
  await page.locator('.newcomer input').fill('Ben');
  await page.locator('.newcomer input').press('Enter');
  await expect(page.locator('#screen-crawl')).toBeVisible();
  await expect(other.locator('#screen-title .who-chip')).toContainText('Ben');
  await slide('30');
  await expect.poll(() => on(page, (a) => (a as unknown as { save: Saved }).save.settings.music)).toBe(0.3);
  await expect(page.locator('#screen-crawl')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('#screen-title')).toBeVisible({ timeout: 300 });
  }).toPass();
  // And it is over: the next key belongs to whatever is on the screen.
  await page.locator('#screen-title [data-act="settings"]').click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#screen-settings')).toBeVisible();
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('shardstorm.save')!) as { story: { introSeen: boolean } }).story.introSeen)).toBe(true);
});
