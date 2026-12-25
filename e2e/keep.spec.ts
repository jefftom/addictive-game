import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import type { SaveData } from '../src/meta/save';
import type { UI } from '../src/ui/ui';
import { skipIntro } from './helpers';

type Probe = Window & { shardstorm: { world: World; ui: UI; save: SaveData; state: string; dailyRun: boolean; chase: { hud: { next: { name: string } | null } } | null; back: { run: { state: string } } | null; pause(): void; resume(): void; debug: { autoplay: boolean }; story: { onEvent(e: unknown): void; cur: { text: string } | null; queue: { text: string }[]; overtimeActive: boolean } } };

/** Everything a captain would notice if it were not where they left it. */
const look = (page: Page): Promise<unknown[]> =>
  page.evaluate(() => {
    const { world: w, chase } = (window as unknown as Probe).shardstorm;
    const p = w.players[0]!;
    return [w.time, w.score, w.level, w.xp, w.combo, p.x, p.y, p.hp, p.build, w.enemies.map((e) => [e.kind, e.x, e.y, e.hp]), w.pickups.length, w.bullets.length, chase?.hud.next?.name];
  });

const state = (page: Page): Promise<string> => page.evaluate(() => (window as unknown as Probe).shardstorm.state);

/** Up to 1:20 in no time, and stopped there. */
async function fly(page: Page, more = ''): Promise<void> {
  await page.goto(`/?fx=0&autoplay&warp=80&seed=5${more}`);
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => { const a = (window as unknown as Probe).shardstorm; a.pause(); return a.state; })).toBe('paused');
}

test('a run that the browser closes is there again, to the last alien', async ({ page }) => {
  await skipIntro(page, 12);
  await fly(page);
  const was = await look(page);
  await page.goto('/?fx=0');
  const carry = page.locator('#screen-title [data-act="carry"]');
  await expect(carry).toContainText(/01:2\d · Level \d+/);
  await expect(page.locator('#screen-title [data-act="play"]')).toContainText('New run');
  expect(await page.locator('#screen-title').evaluate((s) => s.scrollWidth - s.clientWidth)).toBeLessThanOrEqual(0);
  await carry.click();
  await expect(page.locator('#screen-pause')).toBeVisible({ timeout: 20_000 });
  expect(await look(page)).toEqual(was);
  // And it flies on, with a word from the crew.
  await page.locator('#screen-pause [data-act="resume"]').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.world.time)).toBeGreaterThan(was[0] as number);
  expect(await state(page)).toBe('playing');
  expect(await page.evaluate(() => (window as unknown as Probe).shardstorm.save.stats.runs)).toBe(12);
});

test('"Finish later" leaves the run open, and ending it closes it for good', async ({ page }) => {
  await skipIntro(page, 12);
  await fly(page);
  await page.locator('#screen-pause [data-act="later"]').click();
  const title = page.locator('#screen-title');
  await expect(title.locator('[data-act="carry"]')).toBeVisible();
  // It is put back together behind the title screen, so nobody waits for it.
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.back?.run.state), { timeout: 20_000 }).toBe('ready');
  await title.locator('[data-act="carry"]').click();
  await expect(page.locator('#screen-pause')).toBeVisible();
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results')).toBeVisible();
  expect(await page.evaluate(() => [(window as unknown as Probe).shardstorm.save.stats.runs, localStorage.getItem('shardstorm.run')])).toEqual([13, null]);
  await page.goto('/?fx=0');
  await expect(title.locator('[data-act="play"]')).toContainText('Play');
  await expect(title.locator('[data-act="carry"]')).toHaveCount(0);
});

test('a browser that stores nothing does not promise to keep a run', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('denied'); } }));
  await page.goto('/?fx=0&autoplay&warp=80&seed=5');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => { const a = (window as unknown as Probe).shardstorm; a.pause(); return a.state; })).toBe('paused');
  await page.locator('#screen-pause [data-act="later"]').click();
  await expect(page.locator('#toasts')).toContainText('no room on this device to keep the run');
  expect(await state(page)).toBe('paused');
});

test('a new run puts the one that was left in the books', async ({ page }) => {
  await skipIntro(page, 12);
  await fly(page);
  const was = await look(page);
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect(page.locator('.toast').filter({ hasText: 'The run you left at 01:2' })).toContainText('◈');
  const now = await page.evaluate(() => { const a = (window as unknown as Probe).shardstorm; return { runs: a.save.stats.runs, best: a.save.stats.bestScore, cores: a.save.cores, time: a.world.time, kept: localStorage.getItem('shardstorm.run') }; });
  expect(now.runs).toBe(13);
  expect(now.best).toBe(Math.floor(was[1] as number));
  expect(now.cores).toBeGreaterThan(0);
  expect(now.time).toBeLessThan(20);
  expect(now.kept).toBeNull();
});

test('a run that no longer plays the same is booked as it stood', async ({ page }) => {
  await skipIntro(page, 12);
  await fly(page);
  await page.goto('/?fx=0');
  // As if a new version of the game had come out in between.
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('shardstorm.run')!), log = JSON.parse(kept.log);
    log.checks[2]++;
    localStorage.setItem('shardstorm.run', JSON.stringify({ ...kept, log: JSON.stringify(log) }));
  });
  await page.reload();
  await page.locator('#screen-title [data-act="carry"]').click();
  await expect(page.locator('.toast').filter({ hasText: 'counts as it stood' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#screen-title [data-act="carry"]')).toHaveCount(0);
  expect(await state(page)).toBe('title');
  expect(await page.evaluate(() => (window as unknown as Probe).shardstorm.save.stats.runs)).toBe(13);
});

test('a Daily that was left open is still the Daily', async ({ page }) => {
  await skipIntro(page, 12);
  await page.goto('/?fx=0&autoplay&warp=40');
  await page.locator('#screen-title [data-act="daily"]').click();
  await expect.poll(() => page.evaluate(() => { const a = (window as unknown as Probe).shardstorm; a.pause(); return a.state; })).toBe('paused');
  await page.goto('/?fx=0');
  const carry = page.locator('#screen-title [data-act="carry"]');
  await expect(carry).toContainText('Daily Run');
  await carry.click();
  await expect(page.locator('#screen-pause')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => { const a = (window as unknown as Probe).shardstorm; return [a.dailyRun, !!a.world.cfg.daily]; })).toEqual([true, true]);
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results')).toBeVisible();
  expect(await page.evaluate(() => Object.keys((window as unknown as Probe).shardstorm.save.daily.best).length)).toBe(1);
});

test('closing the page does not undo losing the ship', async ({ page }) => {
  await skipIntro(page, 12);
  await fly(page);
  const over = await page.evaluate(() => {
    const a = (window as unknown as Probe).shardstorm;
    a.debug.autoplay = false;
    a.resume();
    // No second chance for this one.
    a.world.update = () => { a.world.gameOver = true; a.world.players[0]!.alive = false; };
    return a.world.time;
  });
  await expect.poll(() => state(page), { intervals: [20] }).toBe('dying');
  await page.reload();
  await expect(page.locator('.toast').filter({ hasText: 'The run that ended at 01:2' })).toContainText('◈');
  await expect(page.locator('#screen-title [data-act="play"]')).toContainText('Play');
  await expect(page.locator('#screen-title [data-act="carry"]')).toHaveCount(0);
  const s = await page.evaluate(() => { const { save } = (window as unknown as Probe).shardstorm; return { runs: save.stats.runs, last: save.story!.last, kept: localStorage.getItem('shardstorm.run') }; });
  expect(s).toMatchObject({ runs: 13, last: { end: 'lost', time: Math.round(over) }, kept: null });
});

test('a second press on "Carry on" does not start the storm', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keys');
  await skipIntro(page, 12);
  await fly(page);
  await page.goto('/?fx=0');
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.back?.run.state), { timeout: 20_000 }).toBe('ready');
  await page.locator('#screen-title [data-act="carry"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#screen-pause')).toBeVisible();
  await page.keyboard.press('Enter');
  expect(await state(page)).toBe('paused');
  await page.waitForTimeout(750);
  await page.keyboard.press('Enter');
  expect(await state(page)).toBe('playing');
});

test('the captains still know you after a break', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify({ story: { introSeen: true, duels: { warden: { lost: 1, last: 'won' } } }, stats: { runs: 12 }, guide: { seen: { 'captain:warden': 1 } } }));
  });
  await fly(page);
  const greeting = () => page.evaluate(() => {
    const { story } = (window as unknown as Probe).shardstorm;
    story.queue.length = 0;
    story.cur = null;
    story.onEvent({ t: 'boss', kind: 'warden', name: 'The Warden', title: '' });
    return [story.cur, ...story.queue].flatMap((m) => (m ? [(m as { text: string }).text] : []));
  });
  const before = await greeting();
  expect(before.length).toBeGreaterThan(0);
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="carry"]').click();
  await expect(page.locator('#screen-pause')).toBeVisible({ timeout: 20_000 });
  expect(await greeting()).toEqual(before);
});

test('a first run that was interrupted still gets its last lesson', async ({ page }) => {
  await skipIntro(page);
  await page.goto('/?fx=0&autoplay&warp=30&seed=9');
  await page.locator('#screen-title [data-act="play"]').click();
  await expect.poll(() => page.evaluate(() => { const a = (window as unknown as Probe).shardstorm; a.pause(); return a.state; })).toBe('paused');
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="carry"]').click();
  await expect(page.locator('#screen-pause')).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => { const { world: w } = (window as unknown as Probe).shardstorm; w.addXp = () => {}; w.players[0]!.ultCharge = 1; });
  await page.locator('#screen-pause [data-act="resume"]').click();
  await expect(page.locator('#tutorial')).toContainText(/FOR YOUR ULTIMATE|GOLD RING/);
});
