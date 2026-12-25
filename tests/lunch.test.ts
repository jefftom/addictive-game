import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { botInput } from '../src/game/bot';
import { LUNCH, LUNCHES, LUNCH_IDS } from '../src/game/content/lunch';
import { ROUTES } from '../src/game/content/routes';
import { RELICS } from '../src/game/content/passives';
import { makePartyConfig, makeRunConfig, makeTrialConfig, type RunConfigInput } from '../src/game/runconfig';
import type { ControlInput, GameEvent, LunchId } from '../src/game/types';
import { PLAYER_RADIUS, World } from '../src/game/world';
import { RunLog, Replay } from '../src/game/replay';
import { dareConfig, dareFrom } from '../src/meta/dare';
import { decodeDare, encodeDare } from '../src/meta/darecode';
import { doorOpen } from '../src/meta/doors';
import { GUIDE, applyGuide, guideFinds } from '../src/meta/guide';
import { defaultSave } from '../src/meta/save';
import { LUNCH_LINES } from '../src/story/lunch';

const DT = 1 / 60;
const still: ControlInput = { mx: 0, my: 0, dash: false };

const launch = (cfg: Partial<RunConfigInput> = {}): World => new World(makeRunConfig({ seed: 7, rank: 9, lunch: true, ...cfg }));

function run(w: World, seconds: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    for (const e of w.enemies) e.dead = true;
    w.update(DT, still);
    out.push(...w.events);
    w.events.length = 0;
  }
  return out;
}

/** A run whose pilot has just had this for lunch. */
function fed(id: LunchId, cfg: Partial<RunConfigInput> = {}): World {
  const w = launch(cfg);
  run(w, LUNCH.ready);
  const p = w.players[0]!;
  w.lunches.boxes = [{ id, x: p.x, y: p.y }];
  run(w, 2 * DT);
  expect(p.lunch).toBe(id);
  return w;
}

describe('packed lunch', () => {
  it('floats round the ship at launch: in view, clear of the pilot, and apart from each other', () => {
    for (const [halfW, halfH] of [[700, 400], [235, 490], [490, 235]] as const) {
      for (let seed = 0; seed < 40; seed++) {
        const w = launch({ seed });
        w.viewHalfW = halfW;
        w.viewHalfH = halfH;
        run(w, 0.1);
        const { boxes } = w.lunches;
        expect(new Set(boxes.map((b) => b.id)).size).toBe(1 + LUNCH.spare);
        boxes.forEach((b, i) => {
          expect(Math.hypot(b.x, b.y)).toBeGreaterThan(LUNCH.radius + PLAYER_RADIUS + 60);
          expect(Math.abs(b.x)).toBeLessThan(halfW - LUNCH.radius);
          expect(Math.abs(b.y)).toBeLessThan(halfH - LUNCH.radius);
          // Below the ship is where hints and, on a wide screen, the crew are written.
          expect(b.y).toBeLessThan(1);
          for (const o of boxes.slice(i + 1)) expect(Math.hypot(o.x - b.x, o.y - b.y)).toBeGreaterThan(2 * LUNCH.radius + 2 * PLAYER_RADIUS + 20);
        });
      }
    }
  });

  it('for a squad no box is behind the captains\' own panels, and none on top of another', () => {
    for (let n = 2; n <= 4; n++) {
      const w = launch({ seed: 5, players: Array.from({ length: n }, () => ({ ship: 'spark' as const })) });
      run(w, 0.1);
      const { boxes } = w.lunches, c = w.teamCenter();
      expect(boxes).toHaveLength(n + LUNCH.spare);
      boxes.forEach((b, i) => {
        expect(b.y - c.y).toBeLessThan(w.effHalfH() * 0.45);
        for (const p of w.players) expect(Math.hypot(b.x - p.x, b.y - p.y)).toBeGreaterThan(LUNCH.radius + PLAYER_RADIUS + 30);
        for (const o of boxes.slice(i + 1)) expect(Math.hypot(o.x - b.x, o.y - b.y)).toBeGreaterThan(2 * LUNCH.radius + 60);
      });
    }
  });

  it('the same seed packs the same boxes, and the storm around them is the one it would have been', () => {
    const ids = (w: World): LunchId[] => (run(w, 0.1), w.lunches.boxes.map((b) => b.id));
    expect(ids(launch({ seed: 5 }))).toEqual(ids(launch({ seed: 5 })));
    const seen = new Set(Array.from({ length: 60 }, (_, seed) => ids(launch({ seed }))).flat());
    expect(seen.size).toBe(LUNCH_IDS.length);
    // Left alone, they change nothing.
    const a = launch({ seed: 9 }), b = launch({ seed: 9, lunch: false });
    for (let i = 0; i < 12 * 60; i++) for (const w of [a, b]) (w.update(DT, still), (w.events.length = 0));
    expect([a.players[0]!.lunch, a.runStats.kills, a.xp, a.enemies.map((e) => [e.x, e.y])]).toEqual([null, b.runStats.kills, b.xp, b.enemies.map((e) => [e.x, e.y])]);
  });

  it('one each: the first box flown into is the one, and the rest go back', () => {
    const w = launch();
    run(w, LUNCH.ready + 0.1);
    const p = w.players[0]!, [box, ...rest] = w.lunches.boxes;
    p.x = box!.x;
    p.y = box!.y;
    const ev = run(w, 0.1);
    expect(ev.filter((e) => e.t === 'lunch')).toEqual([{ t: 'lunch', id: box!.id, x: box!.x, y: box!.y, pid: 0 }]);
    expect(ev.find((e) => e.t === 'lunchover')).toEqual({ t: 'lunchover', left: rest });
    expect([p.lunch, w.lunches.eaten, w.lunches.boxes]).toEqual([box!.id, [box!.id], []]);
  });

  it('waits a moment before anybody can take one, and does not wait for ever', () => {
    const w = launch();
    run(w, 0.1);
    const p = w.players[0]!, { x, y } = w.lunches.boxes[0]!;
    Object.assign(p, { x, y });
    run(w, LUNCH.ready - 0.3);
    expect(p.lunch).toBeNull();
    Object.assign(p, { x: 0, y: 0 });
    expect(run(w, LUNCH.stay).some((e) => e.t === 'lunchover')).toBe(true);
    Object.assign(p, { x, y });
    run(w, 1);
    expect([p.lunch, w.lunches.boxes]).toEqual([null, []]);
  });

  it('a squad finds two more boxes than captains, and everybody gets one of their own', () => {
    for (const n of [2, 3, 4]) {
      const w = launch({ players: Array.from({ length: n }, () => ({ ship: 'spark' as const })) });
      run(w, LUNCH.ready + 0.1);
      expect(w.lunches.boxes).toHaveLength(n + LUNCH.spare);
      const [first] = w.lunches.boxes;
      for (const p of w.players) for (const b of w.lunches.boxes) expect(Math.hypot(b.x - p.x, b.y - p.y), `${n} captains`).toBeGreaterThan(LUNCH.radius + p.r + 20);
      // Two at the same box: one of them has it.
      for (const p of w.players.slice(0, 2)) Object.assign(p, { x: first!.x, y: first!.y });
      run(w, DT);
      expect(w.players.filter((p) => p.lunch === first!.id)).toHaveLength(1);
      for (const p of w.players) {
        if (p.lunch) continue;
        const b = w.lunches.boxes[0]!;
        Object.assign(p, { x: b.x, y: b.y });
        run(w, DT);
      }
      expect(new Set(w.players.map((p) => p.lunch)).size).toBe(n);
      expect(w.lunches.boxes).toEqual([]);
    }
  });

  it('every lunch does what the label says', () => {
    const plain = launch({ lunch: false }).players[0]!;
    const of = (id: LunchId) => fed(id).players[0]!;
    expect(of('stew').build.weapons[0]!.level).toBe(3);
    expect([of('sandwich').rerolls - plain.rerolls, of('sandwich').jettisons - plain.jettisons]).toEqual([3, 2]);
    expect(of('tin').build.relics).toHaveLength(1);
    expect(of('cake').pendingCaches).toBe(1);
    expect(of('fish').stats.magnet).toBeCloseTo(plain.stats.magnet * 2);
    expect(of('peppers').stats.damage).toBeCloseTo(plain.stats.damage * 1.25);
    expect(of('peppers').stats.maxHp).toBe(Math.round(plain.stats.maxHp * 0.8));
    expect(of('cocoa').stats.maxHp - plain.stats.maxHp).toBe(30);
    expect(of('cocoa').hp).toBeCloseTo(plain.hp + 30, 1);
    expect(of('cocoa').stats.regen).toBeGreaterThan(plain.stats.regen);
    expect(of('battery').ultCharge).toBeGreaterThanOrEqual(0.5);
    expect(of('battery').stats.ultGain).toBeCloseTo(plain.stats.ultGain * 1.4);
    expect(of('espresso').stats.dashCooldown).toBeCloseTo(plain.stats.dashCooldown * 0.7);
    expect([fed('basket').routes.mods.rate, fed('basket').routes.mods.xp]).toEqual([1.25, 1.15]);
  });

  it('lasts through level-ups and on every road taken', () => {
    const w = fed('peppers');
    const p = w.players[0]!;
    p.build.passives.power = 1;
    w.refreshStats(0);
    const other = launch({ lunch: false });
    other.players[0]!.build.passives.power = 1;
    other.refreshStats(0);
    expect(p.stats.damage).toBeCloseTo(other.players[0]!.stats.damage * 1.25);
    const b = fed('basket');
    b.routes.active = 'rush';
    expect(b.routes.mods.rate).toBeCloseTo(ROUTES.rush.mods.rate * 1.25);
    b.routes.active = null;
    expect(b.routes.mods.rate).toBeCloseTo(1.25);
  });

  it('the Mystery Tin holds a different relic now and then, and waits until relics are open', () => {
    const relics = new Set(Array.from({ length: 30 }, (_, seed) => fed('tin', { seed }).players[0]!.build.relics[0]!));
    expect(relics.size).toBeGreaterThan(8);
    for (const id of relics) expect(RELICS[id]).toBeDefined();
    for (let seed = 0; seed < 60; seed++) {
      const w = launch({ seed, rank: 1 });
      run(w, 0.1);
      expect(w.lunches.boxes.map((b) => b.id)).not.toContain('tin');
    }
  });

  it('is off in Trials, party games and Captains\' Row, and on everywhere else once two runs are flown', () => {
    expect([makeTrialConfig('rings').lunch, makePartyConfig('shove', 1, [{ ship: 'spark' }, { ship: 'spark' }]).lunch]).toEqual([false, false]);
    expect(makeRunConfig({ seed: 1, lunch: true, house: ['row'] }).lunch).toBe(false);
    expect(makeRunConfig({ seed: 1 }).lunch).toBe(false);
    for (const cfg of [{ house: ['coffee'] }, { house: ['glass', 'popcorn'] }, { daily: 'swarm' }] as const) expect(makeRunConfig({ seed: 1, lunch: true, ...cfg } as RunConfigInput).lunch).toBe(true);
    const s = defaultSave();
    expect([0, 1, 2, 9].map((n) => ((s.stats.runs = n), doorOpen(s, 'lunch')))).toEqual([false, false, true, true]);
  });

  it('a bot has its lunch too, whatever ship it flies', () => {
    for (let seed = 0; seed < 8; seed++) {
      const w = launch({ seed });
      const rng = new Rng(seed);
      for (let i = 0; i < 12 * 60 && !w.players[0]!.lunch; i++) (w.update(DT, botInput(w, rng, { skill: 0.6 })), (w.events.length = 0));
      expect(w.players[0]!.lunch, `seed ${seed}`).not.toBeNull();
    }
  });

  it('a recording of a run has the same lunch', () => {
    const cfg = makeRunConfig({ seed: 11, rank: 9, lunch: true });
    const w = new World(cfg), log = new RunLog(cfg), rng = new Rng(3);
    for (let i = 0; i < 15 * 60; i++) (log.tick(w, botInput(w, rng, { skill: 1 })), (w.events.length = 0));
    log.close(w);
    expect(w.players[0]!.lunch).not.toBeNull();
    const back = new Replay(RunLog.unpack(log.pack(w)));
    while (back.tick < log.ticks && back.ok) (back.step(), (back.world.events.length = 0));
    expect([back.ok, back.world.players[0]!.lunch, back.world.score]).toEqual([true, w.players[0]!.lunch, w.score]);
  });

  it('a dare puts out the same boxes, and an old one still has none', () => {
    const line = { at: [], time: 300, score: 5000 };
    const cfg = makeRunConfig({ seed: 77, rank: 9, storm: 3, lunch: true });
    for (const bell of [null, 'hydra'] as const) {
      const d = dareFrom({ ...cfg, bell }, line)!;
      const back = decodeDare(encodeDare(d))!;
      expect([back.lunch, back.storm, back.bell ?? null]).toEqual([true, 3, bell]);
      expect(dareConfig(back).lunch).toBe(true);
    }
    const old = decodeDare(encodeDare(dareFrom({ ...cfg, lunch: false }, line)!))!;
    expect([old.lunch, dareConfig(old).lunch]).toEqual([undefined, false]);
  });

  it('goes into the Field Guide', () => {
    const save = defaultSave();
    const found = applyGuide(save, guideFinds(fed('cocoa')));
    expect(found.fresh.map((g) => g.key)).toContain('lunch:cocoa');
    expect(GUIDE.filter((g) => g.group === 'lunch')).toHaveLength(LUNCH_IDS.length);
  });

  it('every cook has something to say, and every label is short', () => {
    for (const id of LUNCH_IDS) {
      expect(LUNCH_LINES[id].length).toBeGreaterThanOrEqual(2);
      const { pay, price } = LUNCHES[id];
      expect(pay.length, id).toBeLessThanOrEqual(30);
      expect((price ?? '').length, id).toBeLessThanOrEqual(30);
    }
  });
});
