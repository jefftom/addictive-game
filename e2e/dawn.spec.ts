import { expect, test } from '@playwright/test';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

interface Game {
  state: string;
  world: World;
  frame(now: number): void;
  renderer: { callouts: { items: { text: string }[] } };
}
const game = (): Game => (window as unknown as { shardstorm: Game }).shardstorm;

test('the light breaks at ten minutes, and the victory screen waits until it has settled', async ({ page, isMobile }) => {
  await skipIntro(page, 5);
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(`(${game})().world.time`)).toBeGreaterThan(0.2);
  const seen = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: Game }).shardstorm, w = a.world;
    window.requestAnimationFrame = () => 0;
    let now = performance.now();
    const run = (n: number): void => { for (let i = 0; i < n; i++) a.frame((now += 1000 / 60)); };
    w.addXp = () => {};
    w.director.update = () => {};
    w.time = 599.7;
    for (let i = 0; i < 12; i++) w.spawnEnemy('brute', 400 * Math.cos(i), 400 * Math.sin(i));
    run(30);
    const names = (): string[] => a.renderer.callouts.items.map((c) => c.text);
    const breaks = { won: w.victory, state: a.state, names: names() };
    // Nothing is picked while it rolls out, and nothing else is announced.
    w.players[0]!.pendingCaches = 1;
    w.events.push({ t: 'surge' });
    run(90);
    const rolls = { state: a.state, names: names() };
    let n = 0;
    while (a.state === 'playing' && n++ < 400) run(1);
    return { breaks, rolls, state: a.state, left: w.enemies.length, dawn: w.dawn, time: w.time };
  });
  expect(seen).toMatchObject({ breaks: { won: true, state: 'playing', names: ['THE LIGHT HOLDS'] }, rolls: { state: 'playing', names: ['THE LIGHT HOLDS'] }, state: 'victory', left: 0, dawn: 0 });
  expect(seen.time).toBeGreaterThan(602);
  await expect(page.locator('#screen-victory')).toBeVisible();
  // The cache that was waiting is opened by whoever flies on.
  await page.waitForTimeout(1100);
  await page.locator('#screen-victory [data-act="continue"]')[isMobile ? 'tap' : 'click']();
  await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: Game }).shardstorm;
    for (let i = 1; i < 5; i++) a.frame(performance.now() + i * 17);
  });
  await expect.poll(() => page.evaluate(`(${game})().state`)).toBe('levelup');
});
