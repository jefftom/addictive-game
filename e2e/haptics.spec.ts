import { expect, test, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

/** Counts what a real motor would have been asked to do. */
async function motors(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const g = window as unknown as { __felt: string[]; __pad: { buttons: { pressed: boolean; value: number }[] } | null };
    g.__felt = [];
    g.__pad = null;
    Object.defineProperty(navigator, 'vibrate', { value: (ms: number) => g.__felt.push(`phone ${ms}`) > 0, configurable: true });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [g.__pad, null, null, null], configurable: true });
  });
}
const felt = (page: Page) => page.evaluate(() => (window as unknown as { __felt: string[] }).__felt.splice(0));

test('a phone taps on a dash, and the slider silences it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch');
  await skipIntro(page);
  await motors(page);
  await page.goto('/?fx=0');
  await page.locator('#screen-title [data-act="play"]').tap();
  await page.waitForFunction(() => ((window as unknown as { shardstorm: { world: { time: number } | null } }).shardstorm.world?.time ?? 0) > 0.3);
  const tapDash = async () => {
    const at = await page.evaluate(() => {
      const a = (window as unknown as { shardstorm: { renderer: { hud: { dashButton: { x: number; y: number } | null }; dpr: number }; world: { players: { dashCharges: number; invuln: number }[] } } }).shardstorm;
      a.world.players[0]!.dashCharges = 1;
      a.world.players[0]!.invuln = 1e9;
      const b = a.renderer.hud.dashButton!;
      return { x: b.x / a.renderer.dpr, y: b.y / a.renderer.dpr };
    });
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForTimeout(400);
  };
  await felt(page);
  await tapDash();
  expect((await felt(page)).some((f) => f.startsWith('phone'))).toBe(true);
  await page.evaluate(() => {
    const a = (window as unknown as { shardstorm: { save: { settings: { vibration: number } }; applySettings(s: unknown): void } }).shardstorm;
    a.save.settings.vibration = 0;
    a.applySettings(a.save.settings);
  });
  await felt(page);
  await tapDash();
  expect(await felt(page)).toEqual([]);
});

test('a gamepad rumbles for the pilot holding it, and the settings slider gives a taste', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'gamepad');
  await skipIntro(page);
  await motors(page);
  await page.goto('/?fx=0');
  await page.evaluate(() => {
    const g = window as unknown as { __felt: string[]; __pad: unknown };
    g.__pad = {
      index: 0, connected: true, id: 'fake', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      vibrationActuator: { playEffect: (kind: string, o: { strongMagnitude: number }) => { g.__felt.push(`${kind} ${o.strongMagnitude.toFixed(2)}`); return Promise.resolve('complete'); } },
    };
  });
  // Held for whole frames: the game reads the pads once a frame, however long that takes.
  const press = (b: number) =>
    page.evaluate(async (b) => {
      for (const v of [1, 0]) {
        (window as unknown as { __pad: { buttons: unknown[] } }).__pad.buttons[b] = { pressed: !!v, value: v };
        for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done));
      }
    }, b);
  await page.locator('#screen-title [data-act="settings"]').click();
  await press(13); // the pad is the device in use
  await felt(page);
  await page.locator('#set-vibration').fill('50');
  expect(await felt(page)).toEqual(['dual-rumble 0.35']);
  await page.keyboard.press('Escape');
  await page.locator('#screen-title [data-act="play"]').click();
  await page.waitForFunction(() => ((window as unknown as { shardstorm: { world: { time: number } | null } }).shardstorm.world?.time ?? 0) > 0.3);
  await press(0);
  await felt(page);
  await page.evaluate(() => { const w = (window as unknown as { shardstorm: { world: { players: { invuln: number; dashT: number }[]; hurtPlayer(d: number, x: number, y: number, pid: number): void } } }).shardstorm.world; w.players[0]!.invuln = 0; w.players[0]!.dashT = 0; w.hurtPlayer(5, 0, 0, 0); });
  await expect.poll(async () => (await felt(page)).join()).toContain('dual-rumble 0.40');
});
