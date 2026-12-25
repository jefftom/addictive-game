import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import type { SaveData } from '../src/meta/save';

type Probe = Window & { shardstorm: { world: World; save: SaveData; state: string; endRun(): void } };

const SAVE = { version: 2, rank: 4, cores: 100, tutorialDone: true, story: { introSeen: true }, stats: { runs: 6, bestScore: 9000, bestTime: 200 } };

async function open(page: Page, query = ''): Promise<void> {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(s));
  }, SAVE);
  await page.goto(`/${query}`);
}

const rules = (page: Page): Promise<readonly string[]> => page.evaluate(() => (window as unknown as Probe).shardstorm.world.cfg.rules);
const finish = (page: Page, score: number): Promise<void> => page.evaluate((n) => {
  const a = (window as unknown as Probe).shardstorm;
  a.world.time = 120;
  a.world.score = n;
  a.endRun();
}, score);

test('house rules: pick a mix, fly it, fly it again, and leave without a trace', async ({ page }) => {
  await open(page);
  await page.locator('#screen-title [data-act="house"]').click();
  const s = page.locator('#screen-house');
  await expect(s.locator('[data-act="fly"]')).toBeDisabled();
  await s.locator('[data-rule="popcorn"]').click();
  await s.locator('[data-rule="ice"]').click();
  // The screen is drawn anew after every change: focus stays where the hand is.
  await expect(s.locator('[data-rule="ice"]')).toBeFocused();
  await expect(s.locator('[aria-pressed="true"]')).toHaveCount(2);
  await expect(s.locator('.house-mix')).toHaveText('Popcorn + Black Ice');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await s.locator('[data-act="fly"]').click();
  expect(await rules(page)).toEqual(['popcorn', 'ice']);
  await finish(page, 5000);
  const r = page.locator('#screen-results');
  await expect(r).toContainText('Popcorn + Black Ice');
  await expect(r).toContainText('The first run with this mix');
  await page.waitForTimeout(1000);
  await r.locator('[data-act="again"]').click();
  expect(await rules(page)).toEqual(['popcorn', 'ice']);
  await finish(page, 4000);
  await expect(r.locator('.near-miss')).toContainText('1,000 short of your best under these rules');

  // The next ordinary run knows nothing of it, and neither do the records.
  await page.reload();
  const save = await page.evaluate(() => (window as unknown as Probe).shardstorm.save);
  expect([save.stats.runs, save.stats.bestScore, save.rank, save.cores]).toEqual([6, 9000, 4, 160]);
  expect(save.house).toEqual({ on: ['popcorn', 'ice'], best: { '1:popcorn+ice': { score: 5000, time: 120, runs: 2 } } });
  await page.locator('#screen-title [data-act="play"]').click();
  expect(await rules(page)).toEqual([]);
});

test('Surprise me deals a mix, and everything off clears it', async ({ page }) => {
  await open(page);
  await page.locator('#screen-title [data-act="house"]').click();
  const s = page.locator('#screen-house');
  await s.locator('[data-act="surprise"]').click();
  const first = await s.locator('.house-mix').textContent();
  expect(await s.locator('.rule-card.on').count()).toBeGreaterThanOrEqual(2);
  await s.locator('[data-act="surprise"]').click();
  await expect(s.locator('.house-mix')).not.toHaveText(first!);
  await s.locator('[data-act="clear"]').click();
  await expect(s.locator('.rule-card.on')).toHaveCount(0);
  await expect(s.locator('[data-act="fly"]')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-title')).toBeVisible();
});

test('a squad flies the mix too', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'co-op needs keyboards or gamepads');
  await open(page);
  await page.locator('#screen-title [data-act="house"]').click();
  await page.locator('[data-rule="arsenal"]').click();
  await page.locator('#screen-house [data-act="fly-coop"]').click();
  const lobby = page.locator('#screen-lobby');
  await expect(lobby).toContainText('House rules: Full Arsenal');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(lobby.locator('.slot-card:not(.empty)')).toHaveCount(2);
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.state), { timeout: 10_000 }).toBe('playing');
  expect(await rules(page)).toEqual(['arsenal']);
  expect(await page.evaluate(() => (window as unknown as Probe).shardstorm.world.players.map((p) => p.build.weapons.length))).toEqual([4, 4]);
  await finish(page, 7000);
  await page.waitForTimeout(1200);
  await page.locator('#screen-results [data-act="again"]').click();
  await expect.poll(() => rules(page)).toEqual(['arsenal']);
});

test('Lights Out hides the armada, never its shots', async ({ page }) => {
  await open(page, '?fx=0&house=dark');
  await page.locator('#screen-title [data-act="play"]').click();
  expect(await rules(page)).toEqual(['dark']);
  // The same corner of the sky with and without the rule: an alien far from the headlights, then a bullet.
  const seen = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: { world: World; state: string; renderer: { draw(w: World, dt: number, o: object): void; ctx: CanvasRenderingContext2D; view(w: number, h: number, s: number): { k: number; ox: number; oy: number }; w: number; h: number } } }).shardstorm;
    a.state = 'paused';
    const w = a.world;
    const p = w.players[0]!;
    p.facingX = 1; p.facingY = 0;
    w.enemies.length = 0;
    const e = w.spawnEnemy('drifter', p.x, p.y - 260)!;
    e.spawnT = 0;
    // Shots pulse, so what counts is the brightest moment over a second and a half.
    const bright = (x: number, y: number): number => {
      let most = 0;
      for (let k = 0; k < 24; k++) {
        a.renderer.draw(w, 0, { attract: false, realDt: 0.0625 });
        const v = a.renderer.view(a.renderer.w, a.renderer.h, 1);
        const d = a.renderer.ctx.getImageData(x * v.k + v.ox - 12, y * v.k + v.oy - 12, 24, 24).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i]! + d[i + 1]! + d[i + 2]!;
        most = Math.max(most, sum);
      }
      return most;
    };
    const cfg = w.cfg as unknown as { rules: string[] };
    const dark = bright(e.x, e.y);
    cfg.rules = [];
    const lit = bright(e.x, e.y);
    w.enemies.length = 0;
    w.fireBullet(e.x, e.y, 0, 0, 10);
    const shotLit = bright(e.x, e.y);
    cfg.rules = ['dark'];
    return { dark, lit, shotLit, shotDark: bright(e.x, e.y) };
  });
  expect(seen.dark).toBeLessThan(seen.lit * 0.6);
  expect(seen.shotDark).toBeGreaterThan(seen.shotLit * 0.75);
});

test('Coffee Break: four minutes from the title, and the rank moves', async ({ page }) => {
  await open(page);
  await page.locator('#screen-title [data-act="break"]').click();
  expect(await rules(page)).toEqual(['coffee']);
  await expect(page.locator('.toast').filter({ hasText: 'Every upgrade counts twice' })).toBeVisible();
  await page.evaluate(() => {
    const { world } = (window as unknown as Probe).shardstorm;
    world.addXp(world.xpNext);
  });
  const card = page.locator('#screen-levelup .offer').filter({ hasText: /NEW (WEAPON|PASSIVE)/ }).first();
  await expect(card).toContainText('LV 2');
  await expect(card.locator('.pips i.next')).toHaveCount(2);
  await page.waitForTimeout(700);
  await card.click();
  await page.evaluate(() => {
    const { world } = (window as unknown as Probe).shardstorm;
    world.addXp = () => {};
    world.players[0]!.stats.maxHp = world.players[0]!.hp = 1e6;
    world.time = 239.8;
  });
  const won = page.locator('#screen-victory');
  // The light rolls out first.
  await expect(won).toContainText('04:00 survived', { timeout: 20_000 });
  await expect(won).toContainText('The Kettle Whistles');
  await page.waitForTimeout(1200);
  await won.locator('[data-act="cashout"]').click();
  const s = page.locator('#screen-results');
  await expect(s).toContainText('Your first Coffee Break');
  await expect(s.locator('.rank-row').first()).toBeVisible();
  await expect(s.locator('.run-strip i')).toHaveCount(4);
  const save = await page.evaluate(() => (window as unknown as Probe).shardstorm.save);
  expect(save.rank * 1e6 + save.rankXp).toBeGreaterThan(4e6);
  expect([save.stats.runs, save.stats.bestScore, save.house.on]).toEqual([7, 9000, []]);
  await page.waitForTimeout(1200);
  await s.locator('[data-act="again"]').click();
  await expect.poll(() => rules(page)).toEqual(['coffee']);
});

test("Captains' Row: from the Trials, seven in a row, and straight back to the front", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('shardstorm.save')) return;
    const best = { '1:row': { score: 1, time: 90, runs: 1, falls: [30, 60] } };
    localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, rank: 4, tutorialDone: true, story: { introSeen: true }, stats: { runs: 6 }, house: { on: [], best } }));
  });
  await page.goto('/');
  await page.locator('#screen-title [data-act="trials"]').click();
  const card = page.locator('#screen-trials [data-act="row"]');
  await expect(card).toContainText('Best 2 of 7');
  await card.click();
  expect(await rules(page)).toEqual(['row']);
  await expect(page.locator('#screen-levelup .offer').first()).toBeVisible();
  // The cards are somebody else's test: on to the captains, each of them down after a moment.
  await page.evaluate(() => {
    const { world } = (window as unknown as Probe).shardstorm;
    const p = world.players[0]!;
    world.addXp = () => {};
    world.promote = () => {};
    world.dropPickup = () => {};
    world.pendingLevelUps = 0;
    p.stats.maxHp = p.hp = 1e6;
  });
  await page.waitForTimeout(700);
  await page.locator('#screen-levelup .offer').first().click();
  await page.evaluate(() => {
    const { world } = (window as unknown as Probe).shardstorm;
    const row = world.director.row!;
    const update = world.update.bind(world);
    world.update = (dt, input) => {
      update(dt, input);
      if (!row.fighting) row.nextAt = Math.min(row.nextAt, world.time + 0.2);
      else if (world.boss) world.killEnemy(world.boss);
    };
  });
  // A card earned by the very last captain is not dealt any more.
  await page.waitForFunction(() => {
    const { world } = (window as unknown as Probe).shardstorm;
    if (world?.director.row?.done) world.pendingLevelUps = 1;
    return world?.director.row?.done;
  });
  const s = page.locator('#screen-results');
  await expect(s).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#screen-victory')).toBeHidden();
  await expect(s.locator('#res-score')).toHaveText(/^0:\d\d\.\d$/);
  await expect(s.locator('.stamp').first()).toHaveText('NEW BEST TIME');
  await expect(s.locator('.row-splits li.beaten')).toHaveCount(7);
  await expect(s.locator('.row-splits i.up')).toHaveCount(2);
  await expect(s.locator('.unlock').filter({ hasText: 'Red Carpet' })).toBeVisible();
  const save = await page.evaluate(() => (window as unknown as Probe).shardstorm.save);
  expect([save.stats.runs, save.house.best['1:row']!.falls!.length]).toEqual([6, 7]);
  // The button is Enter's, wherever the focus went.
  await page.waitForTimeout(1200);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as unknown as Probe).shardstorm.state)).not.toBe('results');
  expect(await rules(page)).toEqual(['row']);

  // The Trials on the way out take a dare, as they do from the title.
  await page.evaluate(() => (window as unknown as Probe).shardstorm.endRun());
  await expect(s).toBeVisible();
  await page.waitForTimeout(1200);
  await s.locator('[data-act="trials"]').click();
  await page.locator('[data-dare-paste]').fill('SHD-A2K_ty6mCOsAAAAEQRgCUBzgAAAeJALyFK01T9SVTV1Z9x3vheP5npGubhwnMdZ4Pq_T_o');
  await expect(page.locator('#screen-dare')).toContainText('123,456');
});

test('Coffee Break waits until a run has been flown', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } })));
  await page.goto('/');
  await expect(page.locator('#screen-title [data-act="play"]')).toBeVisible();
  await expect(page.locator('#screen-title [data-act="break"]')).toHaveCount(0);
});

test('Coffee Break for a squad: switched on in the lobby, and the lobby is one press from the results', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'co-op needs keyboards or gamepads');
  await open(page);
  await page.locator('#screen-title [data-act="coop"]').click();
  const lobby = page.locator('#screen-lobby');
  await expect(lobby.locator('[data-shape=""]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(lobby.locator('.slot-card:not(.empty)')).toHaveCount(2);
  await expect(lobby.locator('.lobby-length .key')).toHaveText('R · DEL');
  await page.keyboard.press('KeyR');
  await expect(lobby.locator('[data-shape="coffee"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Delete');
  await expect(lobby.locator('[data-shape="coffee"]')).toHaveAttribute('aria-pressed', 'false');
  await lobby.locator('[data-shape="coffee"]').click();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(lobby).toBeHidden({ timeout: 6000 });
  expect(await rules(page)).toEqual(['coffee']);
  await expect(page.locator('.toast').filter({ hasText: 'counts three times' })).toBeVisible();
  await page.evaluate(() => {
    const { world } = (window as unknown as Probe).shardstorm;
    world.addXp = () => {};
    for (const p of world.players) p.stats.maxHp = p.hp = 1e6;
    world.time = 239.8;
  });
  const won = page.locator('#screen-victory');
  // The light rolls out first.
  await expect(won).toContainText('04:00 survived', { timeout: 20_000 });
  await page.waitForTimeout(1200);
  await won.locator('[data-act="cashout"]').click();
  const s = page.locator('#screen-results');
  await expect(s.locator('[data-act="again"]')).toContainText('Another four minutes');
  await page.waitForTimeout(1200);
  await s.locator('[data-act="lobby"]').click();
  await expect(lobby.locator('.slot-card:not(.empty)')).toHaveCount(2);
  await expect(lobby.locator('[data-shape="coffee"]')).toHaveAttribute('aria-pressed', 'true');
  // The title starts afresh.
  await lobby.locator('[data-act="back"]').click();
  await page.locator('#screen-title [data-act="coop"]').click();
  await expect(lobby.locator('[data-shape=""]')).toHaveAttribute('aria-pressed', 'true');
});
