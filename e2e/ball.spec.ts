import { expect, test } from '@playwright/test';

interface Ship { x: number; y: number; ship: string; dashBuffer: number; ultCharge: number; ultT: number; ball: { x: number; y: number; vx: number; vy: number; fed: number } | null }
interface World { time: number; director: { update(): void }; addXp(): void; players: Ship[]; spawnEnemy(kind: string, x: number, y: number): { hp: number; spawnT: number } | null }
type Win = Window & { shardstorm: { world: World | null } };

test('the Wide Load is picked in the hangar, throws its ball on a dash, and the ball grows on what it flattens', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const press = (sel: string) => page.locator(sel)[isMobile ? 'tap' : 'click']();
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, achievements: { kills10k: 1 }, stats: { runs: 3, kills: 10400 }, story: { introSeen: true } })));
  await page.goto('/?fx=0&seed=3');

  await press('#screen-title [data-act="hangar"]');
  // The secret one still waits behind it.
  await expect(page.locator('#screen-hangar [data-ship]').last()).toHaveAttribute('data-ship', 'carton');
  await expect(page.locator('[data-ship="tug"]')).toContainText('Captain Winifred Wallop');
  await press('[data-ship="tug"] button');
  await press('#screen-hangar [data-act="back"]');
  await press('#screen-title [data-act="play"]');
  await expect.poll(() => page.evaluate(() => (window as unknown as Win).shardstorm.world?.players[0]?.ship)).toBe('tug');

  const fed = () => page.evaluate(() => (window as unknown as Win).shardstorm.world!.players[0]!.ball!.fed);
  await page.evaluate(() => {
    const w = (window as unknown as Win).shardstorm.world!;
    w.director.update = () => {};
    w.addXp = () => {};
    const p = w.players[0]!;
    // A row of them, straight ahead.
    for (let i = 0; i < 8; i++) w.spawnEnemy('drifter', p.x + 150 + i * 26, p.y)!.spawnT = 0;
    p.dashBuffer = 0.15;
  });
  await expect.poll(fed).toBeGreaterThan(2);

  await page.evaluate(() => {
    const p = (window as unknown as Win).shardstorm.world!.players[0]!;
    p.ultCharge = 1;
  });
  if (isMobile) await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', bubbles: true })));
  else await page.keyboard.press('KeyQ');
  // Out on a much longer lead, then home again.
  const gap = () => page.evaluate(() => {
    const p = (window as unknown as Win).shardstorm.world!.players[0]!;
    return Math.hypot(p.ball!.x - p.x, p.ball!.y - p.y);
  });
  await expect.poll(gap, { timeout: 15000 }).toBeGreaterThan(280);
  await expect.poll(gap, { timeout: 15000 }).toBeLessThan(200);
  expect(errors).toEqual([]);
});
