import { expect, test } from '@playwright/test';
import { skipIntro } from './helpers';

test('the first captain is explained once, clear of the touch buttons', async ({ page, isMobile }) => {
  await skipIntro(page);
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } })));
  await page.goto('/?autoplay&seed=11&warp=179');
  await page.locator('#screen-title [data-act="play"]').click();
  const line = page.locator('#tutorial');
  await expect(line).toContainText('RINGS LEAVE GAPS', { timeout: 20_000 });
  if (isMobile) {
    const box = (await line.boundingBox())!;
    const ult = await page.evaluate(() => {
      const r = (window as unknown as { shardstorm: { renderer: { dpr: number; arena: { ultButton: { y: number; r: number } } } } }).shardstorm.renderer;
      return (r.arena.ultButton.y - r.arena.ultButton.r) / r.dpr;
    });
    expect(box.y + box.height).toBeLessThanOrEqual(ult);
  }
  // Mission toasts wait until the line is gone. They come and go, so note whether it was when this one appears.
  await page.evaluate(() => {
    const seen = window as unknown as { heldBack?: string; shardstorm: { ui: { toast(text: string): void } } };
    const toasts = document.getElementById('toasts')!, said = document.getElementById('tutorial')!;
    // A level-up covers the line for a moment without ending it, so ask the line itself.
    new MutationObserver(() => {
      if (toasts.textContent!.includes('Held back')) seen.heldBack ??= said.hidden ? 'after the line' : 'too early';
    }).observe(toasts, { childList: true, subtree: true });
    seen.shardstorm.ui.toast('Held back');
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { heldBack?: string }).heldBack), { timeout: 40_000 }).toBe('after the line');
});

test('news in flight comes two at a time, clear of the ship, and none of it is lost', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shardstorm.save', JSON.stringify({ version: 2, tutorialDone: true, story: { introSeen: true } })));
  await page.goto('/');
  await page.locator('#screen-title [data-act="play"]').click();
  await page.waitForFunction(() => ((window as unknown as { shardstorm: { world: { time: number } | null } }).shardstorm.world?.time ?? 0) > 0.3);
  const seen = await page.evaluate(async () => {
    const { ui, world } = (window as unknown as { shardstorm: { ui: { toast(text: string): void }; world: { addXp(): void; players: { invuln: number }[] } } }).shardstorm;
    world.addXp = () => {};
    world.players[0]!.invuln = 60;
    for (let i = 1; i <= 4; i++) ui.toast(`News ${i}, long enough to need a second line on a phone`);
    const texts = new Set<string>();
    let most = 0, top = Infinity;
    const until = performance.now() + 7000;
    while (performance.now() < until) {
      const all = [...document.querySelectorAll('.toast')];
      most = Math.max(most, all.length);
      for (const t of all) { texts.add(t.textContent!.slice(1, 7)); top = Math.min(top, t.getBoundingClientRect().top); }
      await new Promise((r) => setTimeout(r, 60));
    }
    return { texts: [...texts].sort(), most, below: top - innerHeight / 2 };
  });
  expect(seen.texts.filter((t) => t.startsWith('News'))).toEqual(['News 1', 'News 2', 'News 3', 'News 4']);
  expect(seen.most).toBeLessThanOrEqual(2);
  expect(seen.below).toBeGreaterThan(20);
});
