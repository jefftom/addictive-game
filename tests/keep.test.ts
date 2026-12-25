import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { botInput, botPick } from '../src/game/bot';
import { RunLog, fingerprint } from '../src/game/replay';
import { makeRunConfig } from '../src/game/runconfig';
import { applyOffer, generateOffers } from '../src/game/upgrades';
import { World } from '../src/game/world';
import { Comeback, KEEP_KEY, dropRun, finishRun, isFinished, keepRun, keptRun, type KeptRun } from '../src/meta/keep';
import { resultFromWorld } from '../src/meta/result';
import { RunTape } from '../src/meta/runcard';
import { FINISHED, SAVE_KEY, defaultSave, migrate } from '../src/meta/save';
import { memoryStorage, safeStorage, type SaveStorage } from '../src/platform/storage';
import { endingOf } from '../src/story/memory';

/** The first few seconds of a run, before there are any cards to choose. */
function fly(): { w: World; tape: RunTape; kept: KeptRun } {
  const cfg = makeRunConfig({ seed: 41, rank: 6 });
  const w = new World(cfg), log = new RunLog(cfg), tape = new RunTape(), rng = new Rng(8);
  log.act({ t: 'view', halfW: (w.viewHalfW = 500), halfH: (w.viewHalfH = 400) });
  while (w.time < 3) {
    log.tick(w, botInput(w, rng, { skill: 0.9 }));
    tape.frame(w);
    w.events.length = 0;
  }
  expect(w.hasPendingPicks()).toBe(false);
  return { w, tape, kept: { log: log.pack(w), at: { time: w.time, level: w.level, score: w.score, ship: 'spark' }, daily: null, dare: null, goal: 'pulse', result: resultFromWorld(w), ending: endingOf(w, true) } };
}

describe('a run that is kept for later', () => {
  it('waits on the device next to the save, one at a time', () => {
    const at = memoryStorage(), { kept } = fly();
    expect(KEEP_KEY).not.toBe(SAVE_KEY);
    expect(keptRun(at)).toBeNull();
    expect(keepRun(kept, at)).toBe(true);
    expect(keptRun(at)).toEqual(JSON.parse(JSON.stringify(kept)));
    keepRun({ ...kept, goal: null }, at);
    expect(keptRun(at)!.goal).toBeNull();
    dropRun(at);
    expect(keptRun(at)).toBeNull();
  });

  it('is over once, however many tabs hold it', () => {
    const save = defaultSave();
    expect([isFinished(save, 'a'), isFinished(save, undefined), isFinished(save, '')]).toEqual([false, false, false]);
    for (const id of ['a', undefined, '', 'b', 'a']) finishRun(save, id);
    expect(save.finished).toEqual(['b', 'a']);
    for (let i = 0; i < 40; i++) finishRun(save, `run${i}`);
    expect(save.finished).toHaveLength(FINISHED);
    expect(isFinished(migrate(JSON.parse(JSON.stringify(save))), 'run39')).toBe(true);
    expect(migrate({ ...save, finished: [3, null, 'x'.repeat(400), 'ok'] as never }).finished).toEqual(['ok']);
    expect(migrate({ ...save, finished: 'a' as never }).finished).toEqual([]);
  });

  it('never gets in the way of the save', () => {
    const { kept } = fly();
    const full: SaveStorage = { ...memoryStorage(), kept: () => false };
    expect(keepRun(kept, full)).toBe(false);
    expect(keptRun(full)).toBeNull();
    // A browser that stores nothing at all is not one to leave a run with either.
    const closed = safeStorage(null);
    expect(keepRun(kept, closed)).toBe(false);
    expect(keptRun(closed)).toBeNull();
  });

  it('still counts, as it stands, when it has got too long to be flown again', () => {
    const at = memoryStorage(), { kept } = fly();
    keepRun(kept, at);
    const later = { ...kept, log: 'x'.repeat(2_000_000), at: { ...kept.at, score: 9_000_000 } };
    expect(keepRun(later, at)).toBe(false);
    expect(keptRun(at)).toMatchObject({ log: '', over: true, at: { score: 9_000_000 } });
    expect(at.getItem(KEEP_KEY)!.length).toBeLessThan(20_000);
  });

  it('is not made out of anything else', () => {
    for (const junk of ['', 'null', '[]', '{}', '{"log":"x"}', '{"log":"x","at":{"time":9},"result":{}}', '{"log":"x","at":{"time":9},"result":{"bossesKilled":[]}}']) {
      const at = memoryStorage();
      at.setItem(KEEP_KEY, junk);
      expect(keptRun(at)).toBeNull();
    }
  });

  it('comes back a slice at a time, with everything that watched it', () => {
    const { w, tape, kept } = fly();
    let ticks = 0;
    const back = new Comeback(kept, (on) => { expect(on.time).toBeGreaterThan(0); ticks++; });
    let clock = 0;
    back.build(1, () => (clock += 0.4));
    expect(back.state).toBe('building');
    expect(back.progress).toBeGreaterThan(0);
    expect(back.progress).toBeLessThan(1);
    while (back.state === 'building') back.build(5);
    expect(back.state).toBe('ready');
    expect(back.progress).toBe(1);
    expect(ticks).toBe(back.log.ticks);
    expect(fingerprint(back.world)).toBe(fingerprint(w));
    expect(back.world.events).toEqual([]);
    expect(back.tape.marks(3, false)).toEqual(tape.marks(3, false));
    // The recording goes on from here.
    expect(back.log.end).toBeNull();
  });

  it('still shows what the last card set off', () => {
    const cfg = makeRunConfig({ seed: 77, rank: 9, workshop: { hull: 3, might: 3, reach: 3, haste: 2, growth: 3 } });
    const w = new World(cfg), log = new RunLog(cfg), rng = new Rng(8);
    log.act({ t: 'view', halfW: (w.viewHalfW = 640), halfH: (w.viewHalfH = 360) });
    // Up to the first evolution, and not a tick further.
    while (w.time < 500 && !w.events.some((e) => e.t === 'evolve')) {
      w.events.length = 0;
      if (!w.hasPendingPicks()) {
        log.tick(w, botInput(w, rng, { skill: 0.9 }));
        continue;
      }
      log.act({ t: 'open' });
      const r = w.beginPick()!, offers = generateOffers(w, 3, r.cache, r.pid);
      const i = offers.indexOf(botPick(w, offers, rng, r.pid));
      log.act({ t: 'take', i });
      applyOffer(w, offers[i]!, r.pid);
    }
    expect(w.events.map((e) => e.t)).toEqual(['evolve']);
    const back = new Comeback({ ...fly().kept, log: log.pack(w) });
    while (back.state === 'building') back.build(50);
    expect(back.state).toBe('ready');
    expect(back.world.events).toEqual(w.events);
  });

  it('says so when it does not come out the same', () => {
    const { kept } = fly();
    const other = JSON.parse(kept.log) as { end: number };
    other.end++;
    for (const log of [JSON.stringify(other), 'not a run']) {
      const back = new Comeback({ ...kept, log });
      for (let i = 0; i < 1000 && back.state === 'building'; i++) back.build(5);
      expect(back.state).toBe('failed');
    }
  });
});
