import { expect, test } from '@playwright/test';
import type { Offer } from '../src/game/upgrades';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

interface Game {
  state: string;
  world: World;
  offers: Offer[];
  pick(i: number): void;
  frame(now: number): void;
  renderer: { callouts: { items: { text: string }[] }; unveils: { list: { t: number; name: string }[] } };
}
const game = (): Game => (window as unknown as { shardstorm: Game }).shardstorm;

test('an evolution waits for the last card, holds the run, and then brings its name', async ({ page, isMobile }) => {
  await skipIntro(page, 5);
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(`(${game})().world.time`)).toBeGreaterThan(0.2);
  const seen = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: Game }).shardstorm, w = a.world, p = w.players[0]!;
    // The real loop, with a clock of our own.
    window.requestAnimationFrame = () => 0;
    let now = performance.now();
    const run = (n: number): void => { for (let i = 0; i < n; i++) a.frame((now += 1000 / 60)); };
    w.director.update = () => {};
    p.build.weapons.splice(0, 9, { id: 'pulse', level: 5, evolved: false, timer: 0, phase: 0, refits: [] });
    p.build.passives = { overclock: 1 };
    // Two levels at once: one card after the other.
    w.addXp(w.xpNext);
    w.addXp(w.xpNext);
    run(2);
    const cards = document.querySelector('.offer.pair')?.textContent ?? '';
    const at = a.offers.findIndex((o) => o.kind === 'evolve');
    a.pick(at);
    const between = a.state;
    run(40);
    const waiting = a.renderer.unveils.list.length;
    a.pick(0);
    run(3);
    const time = w.time, shown = a.renderer.unveils.list.map((u) => u.name);
    run(20);
    const held = w.time - time, early = a.renderer.callouts.items.some((c) => c.text === 'PHOTON STORM');
    run(24);
    return { cards, at, between, waiting, state: a.state, shown, held, early, name: a.renderer.callouts.items.map((c) => c.text), moving: w.time - time };
  });
  expect(seen.at).toBeGreaterThanOrEqual(0);
  expect(seen.cards).toContain('Photon Storm');
  expect(seen).toMatchObject({ between: 'levelup', waiting: 0, state: 'playing', shown: ['Photon Storm'], held: 0, early: false });
  expect(seen.name).toContain('PHOTON STORM');
  expect(seen.moving).toBeGreaterThan(0);
});

test('a cache turns its cards over one by one, and none can be taken blind', async ({ page, isMobile }) => {
  await skipIntro(page, 5);
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(`(${game})().world.time`)).toBeGreaterThan(0.2);
  await page.evaluate(() => {
    const { world: w } = (window as unknown as { shardstorm: Game }).shardstorm;
    w.director.update = () => {};
    w.dropPickup('cache', w.players[0]!.x, w.players[0]!.y, 1);
  });
  const cards = page.locator('#screen-levelup.opening .offer');
  await expect(cards).toHaveCount(3);
  // Pressed while the cards still lie face down: nothing happens.
  const blind = await page.evaluate(() => {
    const ui = (window as unknown as { shardstorm: { ui: { shownAt: number } } }).shardstorm.ui;
    ui.shownAt = performance.now() - 450;
    document.querySelector<HTMLElement>('.offer')!.click();
    return (window as unknown as { shardstorm: Game }).shardstorm.state;
  });
  expect(blind).toBe('levelup');
  // Then all three are readable, and the first of them can be taken.
  for (let i = 0; i < 3; i++) await expect.poll(() => cards.nth(i).evaluate((el) => [getComputedStyle(el, '::after').opacity, getComputedStyle(el).transform])).toEqual(['0', i === 0 ? expect.any(String) : 'none']);
  await page.waitForTimeout(600);
  await cards.first().click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.world.players[0]!.pendingCaches)).toBe(0);
});

test('a captain comes in while the run stands still, and a dash cuts it short', async ({ page, isMobile }) => {
  await skipIntro(page, 5);
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(`(${game})().world.time`)).toBeGreaterThan(0.2);
  const seen = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: Game }).shardstorm, w = a.world;
    const input = (a as unknown as { input: { dashQueued: boolean } }).input;
    window.requestAnimationFrame = () => 0;
    let now = performance.now();
    const run = (n: number): number => { const from = w.time; for (let i = 0; i < n; i++) a.frame((now += 1000 / 60)); return w.time - from; };
    w.director.update = () => {};
    const stage = (): boolean => document.body.classList.contains('entrance');
    const come = (): void => w.director.spawnBoss(w, 'warden', 'Keeper of the First Gate');
    // Left alone, it takes its time; then the run moves on and the crew may speak again.
    come();
    run(1);
    const first = { moved: run(60), stage: stage(), after: run(60) > 0.3, then: stage() };
    w.boss!.dead = true;
    run(2);
    come();
    // Hammering on dash does not skip the name...
    input.dashQueued = true;
    const early = run(30);
    // ...but once it has been up for a moment, it does.
    const late = run(20);
    return { first, early, late, hold: w.hitstop, state: a.state };
  });
  expect(seen).toMatchObject({ first: { moved: 0, stage: true, after: true, then: false }, early: 0, state: 'playing' });
  expect(seen.late).toBeGreaterThan(0);
  expect(seen.hold).toBeLessThanOrEqual(0);
});
