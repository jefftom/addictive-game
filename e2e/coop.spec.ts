import { expect, test, type Page } from '@playwright/test';

/**
 * Local co-op flow with two keyboard pilots (kbA = WASD + Space, kbB = arrows +
 * Enter/RightShift). Desktop project only: co-op needs keyboards or gamepads.
 */

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

/** Vanguard and Tempest unlocked; the tutorial already seen. */
const SEED_SAVE = {
  version: 1,
  ship: 'spark',
  achievements: { survive3: 1, combo150: 1 },
  stats: { runs: 4, bestScore: 4321, bestTime: 200, bestCombo: 160 },
  tutorialDone: true,
  // Skip the first-launch story crawl (covered by story.spec.ts).
  story: { introSeen: true },
};

type Pilot = { x: number; y: number; ship: string; downed: boolean; dashId: number; build: number };
type Snap = { state: string; n: number; pilots: Pilot[]; zoom: number; time: number };

async function snap(page: Page): Promise<Snap> {
  return page.evaluate(() => {
    const app = (window as unknown as { shardstorm: Record<string, unknown> }).shardstorm;
    type W = {
      time: number;
      zoom: number;
      players: {
        x: number;
        y: number;
        ship: string;
        downed: boolean;
        dashId: number;
        build: { weapons: { level: number }[]; passives: Record<string, number>; relics: string[] };
      }[];
    };
    const w = app.world as W | null;
    const pilots = (w?.players ?? []).map((p) => ({
      x: p.x,
      y: p.y,
      ship: p.ship,
      downed: p.downed,
      dashId: p.dashId,
      // Sum of weapon levels + passive levels + relics: +1 for every non-filler pick.
      build: p.build.weapons.reduce((a, b) => a + b.level, 0) + Object.values(p.build.passives).reduce((a, b) => a + b, 0) + p.build.relics.length,
    }));
    return { state: app.state as string, n: pilots.length, pilots, zoom: w?.zoom ?? 1, time: w?.time ?? 0 };
  });
}

/** Debug helpers run against the live world (the e2e harness handle from main.ts). */
async function onWorld(page: Page, fn: string, arg?: unknown): Promise<void> {
  await page.evaluate(
    ([body, a]) => {
      const w = (window as unknown as { shardstorm: { world: unknown } }).shardstorm.world;
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      new Function('w', 'a', body as string)(w, a);
    },
    [fn, arg] as const,
  );
}

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'co-op needs keyboards or gamepads');
  await page.addInitScript((save) => {
    if (!localStorage.getItem('shardstorm.save')) localStorage.setItem('shardstorm.save', JSON.stringify(save));
  }, SEED_SAVE);
});

async function joinTwoAndLaunch(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('#screen-title [data-act="coop"]').click();
  await expect(page.locator('#screen-lobby')).toBeVisible();
  await page.keyboard.press('Space'); // kbA joins as P1
  await page.keyboard.press('Enter'); // kbB joins as P2
  const joined = page.locator('#screen-lobby .slot-card:not(.empty)');
  await expect(joined).toHaveCount(2);
  await expect(joined.nth(0)).toContainText('Keyboard · WASD');
  await expect(joined.nth(1)).toContainText('Keyboard · Arrows');
  await expect(joined.nth(0).locator('h3')).toHaveText('Glimmer of Hope');
  await expect(joined.nth(1).locator('h3')).toHaveText('Immovable Object');
  await page.keyboard.press('ArrowRight'); // P2 cycles ship; P1 is untouched
  await expect(joined.nth(1).locator('h3')).toHaveText('Already Gone');
  await expect(page.locator('#screen-lobby .slot-art canvas')).toHaveCount(2);
  await expect(joined.nth(0).locator('h3')).toHaveText('Glimmer of Hope');
  await page.keyboard.press('Space'); // P1 ready
  await expect(page.locator('#screen-lobby .lobby-status')).toContainText('P2');
  await page.keyboard.press('Enter'); // P2 ready
  await expect(page.locator('#screen-lobby .lobby-status.go')).toBeVisible();
  await expect.poll(async () => (await snap(page)).state, { timeout: 6000 }).toBe('playing');
  // Keep both pilots alive and in place for the checks below, in empty space: a squad's first real level-up comes
  // after about 5 s, and on a slow machine it would open a second round of picks behind the forced one.
  await onWorld(page, 'for (const p of w.players) p.invuln = 1e9; w.director.update = () => {}; for (const e of w.enemies) e.dead = true;');
}

test('two keyboard pilots join, fly independently, pick in turn, pause and finish', async ({ page }) => {
  const errors = trackErrors(page);
  await joinTwoAndLaunch(page);
  let s = await snap(page);
  expect(s.n).toBe(2);
  expect(s.pilots.map((p) => p.ship)).toEqual(['spark', 'tempest']);

  // Independent movement: WASD moves only P1, arrows only P2.
  let a = await snap(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  let b = await snap(page);
  expect(b.pilots[0]!.x - a.pilots[0]!.x).toBeGreaterThan(40);
  expect(Math.abs(b.pilots[1]!.x - a.pilots[1]!.x)).toBeLessThan(5);
  await page.waitForTimeout(400); // let P1 coast to a stop
  a = await snap(page);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowLeft');
  b = await snap(page);
  expect(a.pilots[1]!.x - b.pilots[1]!.x).toBeGreaterThan(40);
  expect(Math.abs(b.pilots[0]!.x - a.pilots[0]!.x)).toBeLessThan(5);

  // Dash keys belong to one pilot each.
  a = await snap(page);
  await page.keyboard.press('ShiftRight');
  await expect.poll(async () => (await snap(page)).pilots[1]!.dashId).toBeGreaterThan(a.pilots[1]!.dashId);
  expect((await snap(page)).pilots[0]!.dashId).toBe(a.pilots[0]!.dashId);

  // A forced level-up opens a round: P1 picks, then P2. Other devices cannot pick for them.
  const before = await snap(page);
  await onWorld(page, 'w.addXp(w.xpNext, 0);');
  await expect(page.locator('#screen-levelup .lu-who')).toContainText('P1');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); // kbB: not P2's turn
  await page.keyboard.press('Numpad1');
  await page.keyboard.press('Space'); // a dash key never picks
  await page.waitForTimeout(150);
  await expect(page.locator('#screen-levelup .lu-who')).toContainText('P1');
  await page.keyboard.press('Digit1'); // P1 takes card 1
  await expect(page.locator('#screen-levelup .lu-who')).toContainText('P2');
  await expect(page.locator('#screen-levelup .lu-chip.done')).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE'); // kbA: not P1's turn any more
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(150);
  await expect(page.locator('#screen-levelup .lu-who')).toContainText('P2');
  await page.keyboard.press('Enter'); // P2 takes the focused card
  await expect.poll(async () => (await snap(page)).state).toBe('playing');
  const after = await snap(page);
  expect(after.pilots[0]!.build).toBe(before.pilots[0]!.build + 1);
  expect(after.pilots[1]!.build).toBe(before.pilots[1]!.build + 1);

  // Pause shows both builds; resume.
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-pause')).toBeVisible();
  await expect(page.locator('#screen-pause .pilot-build')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snap(page)).state).toBe('playing');

  // Downed and revived: P2 goes down, P1 flies over and revives them.
  await onWorld(page, 'const p = w.players[1]; p.invuln = 0; p.dashT = 0; p.shieldReady = false; p.revivesUsed = 99; w.hurtPlayer(1e9, p.x, p.y, 1);');
  await expect.poll(async () => (await snap(page)).pilots[1]!.downed).toBe(true);
  expect((await snap(page)).state).toBe('playing');
  await expect(page.locator('#sr-announce')).toContainText('P2 is down');
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: { renderer: { callouts: { items: { text: string }[] } } } }).shardstorm.renderer.callouts.items.map(c => c.text))).toContain('● P2 DOWN');
  await expect(page.locator('#toasts')).not.toContainText('is down');
  await onWorld(page, 'const [p1, p2] = w.players; p1.x = p2.x + 10; p1.y = p2.y;');
  await expect.poll(async () => (await snap(page)).pilots[1]!.downed, { timeout: 8000 }).toBe(false);
  await expect(page.locator('#sr-announce')).toContainText('P2 is back in the fight');

  // End the run: co-op results, and the squad record is saved apart from solo.
  await onWorld(page, 'w.score = 2468; w.time = Math.max(w.time, 45);');
  await page.locator('#pause-btn').click();
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results')).toBeVisible();
  await expect(page.locator('#screen-results .coop-table tbody tr')).toHaveCount(2);
  await expect(page.locator('#screen-results .coop-table .pilot-ship canvas')).toHaveCount(2);
  // An award each: P1 got P2 back up.
  await expect(page.locator('.award-card')).toHaveCount(2);
  await expect(page.locator('.award-card').first()).toContainText('Guardian Angel');
  await expect(page.locator('#screen-results')).toContainText('Co-op · 2 captains');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save') ?? '{}'));
  expect(saved.version).toBe(2);
  expect(saved.coop.runs).toBe(1);
  expect(saved.coop.best['2']).toBeGreaterThanOrEqual(2468); // the clock keeps scoring until the pause
  expect(saved.coop.revives).toBe(1);
  expect(saved.coop.lastRoster).toEqual([
    { device: 'kbA', ship: 'spark' },
    { device: 'kbB', ship: 'tempest' },
  ]);
  expect(saved.stats.bestScore).toBe(4321);
  expect(saved.stats.runs).toBe(5);

  // Play again keeps the squad.
  await page.waitForTimeout(1000);
  await page.locator('#screen-results [data-act="again"]').click();
  await expect.poll(async () => (await snap(page)).state).toBe('playing');
  s = await snap(page);
  expect(s.pilots.map((p) => p.ship)).toEqual(['spark', 'tempest']);
  expect(errors).toEqual([]);
});

test('the lobby: leave, mouse controls and back to title', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.locator('#screen-title [data-act="coop"]').click();
  await page.keyboard.press('Enter'); // kbB joins first: P1
  await page.keyboard.press('Space'); // kbA: P2
  const joined = page.locator('#screen-lobby .slot-card:not(.empty)');
  await expect(joined).toHaveCount(2);
  await expect(joined.nth(0)).toContainText('Keyboard · Arrows');
  await page.keyboard.press('Backspace'); // kbB leaves; kbA moves up to P1
  await expect(joined).toHaveCount(1);
  await expect(joined.nth(0)).toContainText('Keyboard · WASD');
  await expect(joined.nth(0).locator('.slot-id')).toContainText('P1');
  // Mouse controls act for a slot too.
  await expect(joined.nth(0).locator('h3')).toHaveText('Immovable Object'); // keeps the ship it joined with
  await joined.nth(0).locator('[data-lobby="right"]').click();
  await expect(joined.nth(0).locator('h3')).toHaveText('Already Gone');
  // The helping hand: by key or by click, and only until the captain is ready.
  const help = joined.nth(0).locator('[data-lobby="help"]');
  await page.keyboard.press('KeyW');
  await expect(help).toContainText('A little');
  await help.click();
  await expect(help).toContainText('A lot');
  await joined.nth(0).locator('[data-lobby="ready"]').click();
  await expect(help).toBeDisabled();
  await joined.nth(0).locator('[data-lobby="leave"]').click();
  await expect(joined).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-title')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { shardstorm: { state: string } }).shardstorm.state)).toBe('title');
  expect(errors).toEqual([]);
});

test('a squad goes by name: picked with a key, typed with the mouse, and remembered', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('shardstorm.save') ?? '{}');
    save.captain = { id: 'aaaa', name: 'Ada', seat: 0, saw: {} };
    save.crew = [{ version: 2, captain: { id: 'bbbb', name: 'Moose', seat: 1, saw: {} } }];
    localStorage.setItem('shardstorm.save', JSON.stringify(save));
  });
  await page.reload();
  await page.locator('#screen-title [data-act="coop"]').click();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  const id = page.locator('#screen-lobby .slot-id');
  // Whoever is flying sat down first; the next name on offer is the other captain on this device.
  await expect(id.nth(0)).toContainText('Ada');
  await expect(id.nth(1)).toContainText('P2');
  await page.keyboard.press('Slash');
  await expect(id.nth(1)).toContainText('Moose');
  await page.locator('[data-slot="1"] [data-lobby="name"]').click();
  // These would be ship, ready and leave keys.
  await page.keyboard.type('Ed Q');
  // The other captain is not held up, and does not interrupt.
  await page.evaluate(() => (window as unknown as { shardstorm: { onMenu(slot: string, a: string): void } }).shardstorm.onMenu('kbA', 'confirm'));
  await expect(page.locator('[data-slot="0"]')).toHaveClass(/ready/);
  await expect(page.locator('.slot-name-box')).toBeFocused();
  await page.keyboard.type('.');
  await page.keyboard.press('Enter');
  await expect(id.nth(1)).toContainText('Ed Q.');
  await expect(page.locator('#screen-lobby .slot-card:not(.empty)')).toHaveCount(2);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await snap(page)).state, { timeout: 8000 }).toBe('playing');
  await onWorld(page, 'const p = w.players[1]; p.invuln = 0; p.dashT = 0; p.shieldReady = false; p.revivesUsed = 99; w.hurtPlayer(1e9, p.x, p.y, 1);');
  await expect(page.locator('#sr-announce')).toContainText('Ed Q. is down');
  await expect.poll(() => page.evaluate(() => (window as unknown as { shardstorm: { renderer: { callouts: { items: { text: string }[] } } } }).shardstorm.renderer.callouts.items.map((c) => c.text))).toContain('● ED Q. DOWN');
  await onWorld(page, 'w.time = Math.max(w.time, 45);');
  await page.locator('#pause-btn').click();
  await page.locator('#screen-pause [data-act="quit"]').click();
  await expect(page.locator('#screen-results .coop-table')).toContainText('Ed Q.');
  const roster = await page.evaluate(() => JSON.parse(localStorage.getItem('shardstorm.save') ?? '{}').coop.lastRoster.map((r: { name?: string }) => r.name));
  expect(roster).toEqual(['Ada', 'Ed Q.']);
  expect(errors).toEqual([]);
});

/** Fake standard-mapping gamepads the page polls through `navigator.getGamepads`. */
async function fakePads(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Pad = { index: number; connected: boolean; id: string; mapping: string; axes: number[]; buttons: { pressed: boolean; value: number }[] };
    const pads: (Pad | null)[] = [null, null, null, null];
    const g = window as unknown as Record<string, unknown>;
    g.__plug = (i: number) => {
      pads[i] = { index: i, connected: true, id: `fake ${i}`, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    };
    g.__unplug = (i: number) => {
      pads[i] = null;
    };
    g.__btn = (i: number, b: number, down: boolean) => {
      const p = pads[i];
      if (p) p.buttons[b] = { pressed: down, value: down ? 1 : 0 };
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => pads.slice(), configurable: true });
  });
}

async function padPress(page: Page, i: number, button: number): Promise<void> {
  const btn = (down: boolean) =>
    page.evaluate(([i, b, d]) => (window as unknown as { __btn: (i: number, b: number, d: boolean) => void }).__btn(i, b, d), [i, button, down] as const);
  // The game reads the pads once a frame: on a busy machine a frame can outlast any fixed pause.
  const frames = () => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await btn(true);
  await page.waitForTimeout(90);
  await frames();
  await btn(false);
  await page.waitForTimeout(90);
  await frames();
}

/** Two presses on neighbouring frames, timed inside the page: a slow machine must not turn a mash into two decisions. */
const padMash = (page: Page, i: number, button: number) =>
  page.evaluate(async ([i, b]) => {
    const btn = (window as unknown as { __btn: (i: number, b: number, d: boolean) => void }).__btn;
    for (const down of [true, false, true, false]) {
      btn(i, b, down);
      await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    }
  }, [i, button] as const);

const plug = (page: Page, i: number, on: boolean) =>
  page.evaluate(([i, on]) => (window as unknown as Record<string, (i: number) => void>)[on ? '__plug' : '__unplug']!(i), [i, on] as const);

test('a controller that drops on a level-up: another captain picks for it, then the run pauses until it is back', async ({ page }) => {
  const errors = trackErrors(page);
  await fakePads(page);
  await page.goto('/');
  await plug(page, 0, true);
  await plug(page, 1, true);
  await page.locator('#screen-title [data-act="coop"]').click();
  await expect(page.locator('#screen-lobby')).toBeVisible();
  await expect(page.locator('#screen-lobby [data-act="back"]')).toContainText('Ⓑ');
  for (const i of [0, 1]) await padPress(page, i, 0); // join
  await expect(page.locator('#screen-lobby .slot-card:not(.empty)')).toHaveCount(2);
  for (const i of [0, 1]) await padPress(page, i, 0); // ready
  await expect.poll(async () => (await snap(page)).state, { timeout: 6000 }).toBe('playing');
  await onWorld(page, 'for (const p of w.players) p.invuln = 1e9; w.addXp(w.xpNext, 0);');
  await expect(page.locator('#screen-levelup .lu-who')).toContainText('P1');

  // P2's controller drops during P1's pick: no pause yet (a level-up is on screen).
  await plug(page, 1, false);
  await expect(page.locator('#toasts')).toContainText("P2's controller disconnected");
  await page.waitForTimeout(400);
  await padPress(page, 0, 0); // P1 takes the focused card
  await expect(page.locator('#screen-levelup .lu-who')).toContainText('P2');
  await expect(page.locator('#screen-levelup .lu-lost')).toContainText('Controller 2 is disconnected');
  await page.waitForTimeout(400);
  const before = await snap(page);
  await padMash(page, 0, 0); // P1's controller picks for P2; the second press must not dismiss the pause that follows
  await expect.poll(async () => (await snap(page)).state).toBe('paused');
  expect((await snap(page)).pilots[1]!.build).toBe(before.pilots[1]!.build + 1);
  await expect(page.locator('#screen-pause .pause-note')).toContainText("P2's controller disconnected");
  await page.waitForTimeout(300);
  expect((await snap(page)).state).toBe('paused');

  // Plugging it back in updates the note; Start resumes.
  await plug(page, 1, true);
  await expect(page.locator('#screen-pause .pause-note.ok')).toContainText("P2's controller is back");
  await padPress(page, 1, 9);
  await expect.poll(async () => (await snap(page)).state).toBe('playing');
  expect(errors).toEqual([]);
});

test('two ultimates fired together tie a rope between the ships', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/?seed=5');
  await page.locator('#screen-title [data-act="coop"]').click();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(page.locator('#screen-lobby .slot-card:not(.empty)')).toHaveCount(2);
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await snap(page)).state, { timeout: 10_000 }).toBe('playing');
  type Squad = { shardstorm: { world: { addXp(n: number): void; tag: { t: number; members: number[] }; players: { ultCharge: number; invuln: number }[] } } };
  await page.evaluate(() => {
    const w = (window as unknown as Squad).shardstorm.world;
    w.addXp = () => {};
    for (const p of w.players) { p.ultCharge = 1; p.invuln = 60; }
  });
  // P1's key, then P2's, a moment later.
  await page.keyboard.press('q');
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => (window as unknown as Squad).shardstorm.world.tag.t)).toBeLessThanOrEqual(0);
  await page.keyboard.press('Slash');
  await expect.poll(() => page.evaluate(() => (window as unknown as Squad).shardstorm.world.tag.members)).toEqual([0, 1]);
  await expect.poll(() => page.evaluate(() => (window as unknown as Squad).shardstorm.world.tag.members), { timeout: 15_000 }).toEqual([]);
  expect(errors).toEqual([]);
});
