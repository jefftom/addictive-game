import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/game/world';
import type { PartyNight } from '../src/meta/partynight';
import type { SaveData } from '../src/meta/save';
import { skipIntro } from './helpers';

type App = { state: string; world: World | null; night: PartyNight | null; save: SaveData; pause(): void; renderer: { callouts: { items: { text: string }[] } } };
const on = <T>(page: Page, f: (a: App) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.shardstorm)`) as Promise<T>;
/** Whatever is left of the round, at once: the crew plays it, and whoever is in the room holds still. */
const finish = (page: Page): Promise<void> =>
  on(page, (a) => {
    for (let i = 0; i < 12_000 && !a.world!.party!.done; i++) {
      a.night!.tick(1 / 60, () => ({ mx: 0, my: 0, dash: false }));
      a.world!.events.length = 0;
    }
  });
const setup = async (page: Page): Promise<void> => {
  await skipIntro(page, 3);
  await page.goto('/?seed=11');
  await page.locator('#screen-title [data-act="party"]').click();
  await expect(page.locator('#screen-party')).toBeVisible();
};
const board = '#screen-board';

test('one captain against the crew: a round, the board, the cup and a rematch', async ({ page }) => {
  await setup(page);
  // Two games out of the hat, and a crew that is half asleep.
  await page.locator('[data-game="beams"]').click();
  await page.locator('[data-game="dodge"]').click();
  await expect(page.locator('[data-game="dodge"]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-level="0"]').click();
  expect(await on(page, (a) => a.save.party)).toMatchObject({ level: 0, off: ['beams', 'dodge'] });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.locator('#screen-party [data-act="fly"]').click();
  await expect.poll(() => on(page, (a) => a.world?.party?.phase)).toBe('play');
  expect(await on(page, (a) => [a.night!.names[0], a.world!.players.length, a.world!.enemies.length])).toEqual(['YOU', 4, 0]);

  await on(page, (a) => a.pause());
  await expect(page.locator('#screen-pause')).toContainText('Party games');
  await page.locator('#screen-pause [data-act="resume"]').click();

  await finish(page);
  await expect(page.locator(board)).toContainText('Next:', { timeout: 15_000 });
  await expect(page.locator(`${board} .party-table li`)).toHaveCount(4);
  await expect(page.locator(`${board} .party-table li.won`)).not.toHaveCount(0);
  // Leave it alone, and it goes on by itself.
  await expect.poll(() => on(page, (a) => a.state), { timeout: 15_000 }).toBe('playing');

  for (let i = 0; i < 12 && !(await on(page, (a) => a.night!.match.over)); i++) {
    await finish(page);
    await expect(page.locator(board)).toBeVisible({ timeout: 15_000 });
    if (await on(page, (a) => a.night!.match.over)) break;
    await page.waitForTimeout(700);
    await page.locator(`${board} [data-act="next"]`).click();
    await expect.poll(() => on(page, (a) => a.state)).toBe('playing');
  }
  await expect(page.locator(`${board} h2`)).toContainText('cup');
  expect(await on(page, (a) => a.save.party.nights)).toBe(1);
  // The podium ignores presses for a moment, like the results do.
  await page.waitForTimeout(1100);
  await page.locator(`${board} [data-act="rematch"]`).click();
  await expect.poll(() => on(page, (a) => [a.state, ...a.night!.match.stars])).toEqual(['playing', 0, 0, 0, 0]);
});

test('knocked out is not out of the game', async ({ page }) => {
  await setup(page);
  await page.locator('#screen-party [data-act="fly"]').click();
  await expect.poll(() => on(page, (a) => a.world?.party?.phase)).toBe('play');
  await on(page, (a) => (a.world!.party as unknown as { knockOut(w: World, p: object, by: number): void }).knockOut(a.world!, a.world!.players[0]!, 1));
  await expect.poll(() => on(page, (a) => a.renderer.callouts.items.map((c) => c.text))).toContain('YOU ARE OUT');
  expect(await on(page, (a) => [a.state, a.world!.players[0]!.alive, a.world!.party!.phase])).toEqual(['playing', false, 'play']);
  // The dash key throws now. Counted as thrown: with a rival right there, a cushion is gone before anybody looks.
  await on(page, (a) => {
    const w = a.world!, update = w.update.bind(w), seen = window as unknown as { tossed: number };
    seen.tossed = 0;
    w.update = (...tick) => {
      const before = w.events.length;
      update(...tick);
      seen.tossed += w.events.slice(before).filter((e) => e.t === 'party' && e.e === 'toss' && e.pid === 0).length;
    };
  });
  await expect.poll(() => on(page, (a) => a.world!.players[0]!.dashCharges), { timeout: 15_000 }).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { tossed: number }).tossed)).toBe(0);
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => (window as unknown as { tossed: number }).tossed)).toBe(1);
});

test('two keyboards gather round, with or without the crew', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'co-op needs keyboards or gamepads');
  await setup(page);
  await page.locator('#screen-party [data-act="gather"]').click();
  const lobby = page.locator('#screen-lobby');
  await expect(lobby).toContainText('Gather Round');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(lobby.locator('[data-lobby="leave"]')).toHaveCount(2);
  await page.waitForTimeout(400);
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect.poll(() => on(page, (a) => a.world?.party?.phase), { timeout: 15_000 }).toBe('play');
  expect(await on(page, (a) => a.night!.names.slice(0, 2))).toEqual(['P1', 'P2']);
  expect(await on(page, (a) => a.world!.players.length)).toBe(4);

  // Each keyboard half steers its own ship.
  await on(page, (a) => a.world!.players.forEach((p, i) => Object.assign(p, { x: 0, y: (i - 1.5) * 110, vx: 0, vy: 0 })));
  await page.keyboard.down('KeyD');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(() => on(page, (a) => a.world!.players[0]!.x - a.world!.players[1]!.x)).toBeGreaterThan(60);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ArrowLeft');
});

test('two captains share one phone, face to face', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await setup(page);
  await page.locator('[data-act="across"][data-crew=""]').tap();
  await expect.poll(() => on(page, (a) => a.world?.party?.phase)).toBe('play');
  expect(await on(page, (a) => a.night!.names)).toEqual(['P1', 'P2']);
  // Each at their own end of the screen, which is also where their thumbs are.
  const start = await on(page, (a) => a.world!.players.map((p) => Math.sign(p.y)));
  expect(start).toEqual([1, -1]);

  const cdp = await page.context().newCDPSession(page);
  const { width: w, height: h } = page.viewportSize()!;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await on(page, (a) => a.world!.players.forEach((p) => Object.assign(p, { x: 0, vx: 0, vy: 0 })));
  // Two thumbs at once: the near one pulls right, the far one left.
  await touch('touchStart', [[80, h - 90]]);
  await touch('touchStart', [[80, h - 90], [w - 80, 90]]);
  await touch('touchMove', [[130, h - 90], [w - 130, 90]]);
  await expect.poll(() => on(page, (a) => Math.min(a.world!.players[0]!.x, -a.world!.players[1]!.x))).toBeGreaterThan(40);
  await touch('touchEnd', []);

  // The far captain's button is upside down, at the top left.
  await on(page, (a) => a.world!.players.forEach((p, i) => Object.assign(p, { x: 0, y: i === 0 ? 150 : -150, vx: 0, vy: 0, dashCharges: 1 })));
  const button = await on(page, (a) => { const { renderer: r } = a as unknown as { renderer: { dpr: number; seats: { w: number; h: number; dash: { x: number; y: number }[] } } }, d = r.seats.dash[1]!; return [(r.seats.w - d.x) / r.dpr, (r.seats.h - d.y) / r.dpr] as [number, number]; });
  await touch('touchStart', [button]);
  await touch('touchEnd', []);
  await expect.poll(() => on(page, (a) => a.world!.players.map((p) => p.dashCharges))).toEqual([1, 0]);

  // The far captain wins, and the board turns round to them.
  await on(page, (a) => { const { party } = a.world!; (party as unknown as { end(w: World, won: (c: object) => boolean): void }).end(a.world!, (c) => c === party!.crew[1]); });
  await expect(page.locator(`${board} .party-board`)).toHaveClass(/turned/, { timeout: 15_000 });
  await expect(page.locator(`${board} h2`)).toHaveText('P2 wins the round');
});
