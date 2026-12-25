import { expect, test } from '@playwright/test';
import type { Offer } from '../src/game/upgrades';
import type { World } from '../src/game/world';
import { skipIntro } from './helpers';

interface Game {
  state: string;
  world: World;
  offers: Offer[];
  pick(i: number): void;
  pause(): void;
  frame(now: number): void;
  renderer: { callouts: { items: { text: string; sub: string }[] } };
}

test('the first evolution names the ship, and the registry keeps the name', async ({ page, isMobile }) => {
  await skipIntro(page, 5);
  await page.goto('/?fx=0&seed=3');
  await page.locator('#screen-title [data-act="play"]')[isMobile ? 'tap' : 'click']();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: Game }).shardstorm.world.time)).toBeGreaterThan(0.2);
  const seen = await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: Game }).shardstorm, w = a.world, p = w.players[0]!;
    // The real loop, with a clock of our own.
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    let now = performance.now();
    const run = (n: number): void => { for (let i = 0; i < n; i++) a.frame((now += 1000 / 60)); };
    w.director.update = () => {};
    w.enemies.length = 0;
    p.build.weapons.splice(0, 9, { id: 'pulse', level: 5, evolved: false, timer: 0, phase: 0, refits: [] });
    p.build.passives = { overclock: 1, magnet: 2 };
    w.addXp(w.xpNext);
    w.addXp = () => {};
    run(2);
    const card = document.querySelector('.offer .hull-hint')?.textContent ?? '';
    a.pick(a.offers.findIndex((o) => o.kind === 'evolve'));
    let said: { text: string; sub: string } | undefined, frames = 0;
    for (; frames < 1200 && !said; frames++) {
      p.invuln = 9;
      run(1);
      said = a.renderer.callouts.items.map(({ text, sub }) => ({ text, sub })).find((c) => c.text.startsWith('THE CLINGY'));
    }
    a.pause();
    window.requestAnimationFrame = raf;
    requestAnimationFrame((t) => a.frame(t));
    return { card, said, seconds: frames / 60, crew: document.querySelector('.comms')?.textContent ?? '' };
  });
  expect(seen.card).toContain('The Clingy Doorbell');
  expect(seen.card).toContain('A new name');
  expect(seen.said).toEqual({ text: 'THE CLINGY DOORBELL', sub: 'Your ship has a name · New in the registry' });
  // After the new weapon has had its moment, and before anybody has forgotten about it.
  expect(seen.seconds).toBeGreaterThan(2.5);
  expect(seen.seconds).toBeLessThan(12);

  await expect(page.locator('#screen-pause .hull-name')).toHaveText('The Clingy Doorbell');
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results .results-head .hull-name')).toHaveText('The Clingy Doorbell');
  await expect(page.locator('#screen-results .name-unlock')).toContainText('1 of 121');
  await expect(page.locator('#res-rewards')).toContainText('A new name on the hull');
  await expect(async () => {
    await page.locator('#screen-results [data-act="registry"]').click();
    await expect(page.locator('#screen-log .plates')).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(page.locator('.plate .flown')).toHaveText('Clingy');
  await expect(page.locator('.plate .free')).toHaveCount(120);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('shardstorm.save')!) as { registry: object }).registry)).toEqual({ 'pulse.magnet': 1 });
});
