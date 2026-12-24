import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Director } from '../src/game/director';
import { RULE } from '../src/game/content/rules';
import { MAX_WEAPON_LEVEL } from '../src/game/content/weapons';
import { makeRunConfig } from '../src/game/runconfig';
import type { GameEvent } from '../src/game/types';
import { applyOffer, generateOffers, offerText, offerTitle } from '../src/game/upgrades';
import { World } from '../src/game/world';
import { applyHouse, isBreak } from '../src/meta/house';
import { offersHelp, shipsFlown, unlockedShips } from '../src/meta/progression';
import { rankXpNeeded } from '../src/meta/rank';
import { resultFromWorld, type RunResult } from '../src/meta/result';
import { RunTape } from '../src/meta/runcard';
import { defaultSave } from '../src/meta/save';
import { SHIP_IDS } from '../src/game/content/ships';
import { STORY } from '../src/story/script';
import { StoryDirector } from '../src/story/director';
import { breakMeta, houseHtml } from '../src/ui/house';
import { DT } from './helpers';

const still = { mx: 0, my: 0, dash: false };
const brew = (more: Partial<Parameters<typeof makeRunConfig>[0]> = {}): World => new World(makeRunConfig({ seed: 5, rank: 5, house: ['coffee'], ...more }));

/** Flies on, safe and unarmed; captains leave as soon as they are here. */
function untilTheEnd(w: World): { captains: number[]; sectors: number[]; victory: number } {
  const seen = { captains: [] as number[], sectors: [] as number[], victory: 0 };
  w.addXp = () => {};
  while (!w.victory && w.time < 700) {
    for (const p of w.players) { p.hp = p.stats.maxHp; p.invuln = 1; }
    w.update(DT, still);
    for (const ev of w.events as GameEvent[]) {
      if (ev.t === 'boss') seen.captains.push(Math.round(w.time));
      if (ev.t === 'sector') seen.sectors.push(ev.index);
      if (ev.t === 'victory') seen.victory = w.time;
    }
    w.events.length = 0;
    for (const e of [...w.enemies]) if (e.boss || w.enemies.length > 60) w.damageEnemy(e, 1e9, false, 1, 0, 0, false, 0);
    for (const p of w.players) p.pendingCaches = 0;
  }
  return seen;
}

describe('Coffee Break: the storm', () => {
  it('is whole: three captains, four sectors and a victory in four minutes', () => {
    const { captains, sectors, victory } = untilTheEnd(brew());
    expect(captains).toEqual([72, 144, 216]);
    expect(sectors).toEqual([1, 2, 3]);
    expect(victory).toBeCloseTo(240, 0);
  });

  it('runs the director at two and a half times the clock, and a normal run not at all', () => {
    const cfg = { seed: 1, rank: 5 };
    const long = new Director(makeRunConfig(cfg));
    const short = new Director(makeRunConfig({ ...cfg, house: ['coffee'] }));
    for (const t of [0, 30, 100, 200, 260]) {
      expect(short.hpMult(t)).toBeCloseTo(long.hpMult(t * 2.5), 9);
      expect(short.dmgMult(t)).toBeCloseTo(long.dmgMult(t * 2.5), 9);
      expect(short.speedMult(t)).toBeCloseTo(long.speedMult(t * 2.5), 9);
      expect(short.rate(t)).toBeCloseTo(long.rate(t * 2.5), 9);
    }
    // On the pilot's own clock, for the bar at the top of the screen.
    expect(short.nextBossInfo(0)!.at).toBe(long.nextBossInfo(0)!.at / 2.5);
    expect(short.bossHpMult()).toBeCloseTo(long.bossHpMult() * RULE.coffee.captain, 9);
    const w = new World(makeRunConfig(cfg));
    w.time = 77;
    expect([w.pace, w.brisk, w.age]).toEqual([1, 1, 77]);
  });
});

describe('Coffee Break: every upgrade counts twice', () => {
  it('and the card says so', () => {
    const w = brew();
    const [gun] = w.players[0]!.build.weapons;
    const cards = Array.from({ length: 40 }, () => generateOffers(w, 3)).flat();
    const own = cards.find((o) => o.kind === 'weapon' && o.id === gun!.id)!;
    expect(own).toMatchObject({ level: 3, from: 1, isNew: false });
    expect(offerText(own)).toBe(`${offerText({ ...own, from: 1, level: 2 } as typeof own)}. ${offerText({ ...own, from: 2, level: 3 } as typeof own)}`);
    applyOffer(w, own);
    expect(gun!.level).toBe(3);
    const fresh = cards.find((o) => o.kind === 'weapon' && o.isNew)!;
    expect(fresh).toMatchObject({ level: 2, from: 0 });
    applyOffer(w, fresh);
    expect(w.players[0]!.build.weapons[1]!.level).toBe(2);
    const passive = cards.find((o) => o.kind === 'passive')!;
    expect(offerText(passive)).toMatch(/\. Twice$/);
    applyOffer(w, passive);
    expect(Object.values(w.players[0]!.build.passives)).toEqual([2]);
  });

  it('never past the top, and tuning doubles too', () => {
    const w = brew();
    const gun = w.players[0]!.build.weapons[0]!;
    gun.level = MAX_WEAPON_LEVEL - 1;
    const last = Array.from({ length: 40 }, () => generateOffers(w, 3)).flat().find((o) => o.kind === 'weapon' && o.id === gun.id)!;
    expect(last).toMatchObject({ level: MAX_WEAPON_LEVEL, from: MAX_WEAPON_LEVEL - 1 });
    applyOffer(w, last);
    expect(gun.level).toBe(MAX_WEAPON_LEVEL);
    const tune = { kind: 'tune', id: 'hull', size: 2, times: 2 } as const;
    expect(offerTitle(tune)).toContain('×4');
    expect(offerText(tune)).toContain('+32');
    applyOffer(w, tune);
    expect(w.players[0]!.build.tunes.hull).toBe(4);
  });

  it('a squad stops for fewer cards that count three times', () => {
    const players = [{ ship: 'spark' }, { ship: 'vanguard' }] as const;
    const w = brew({ players: [...players] });
    const long = new World(makeRunConfig({ seed: 5, rank: 5, players: [...players] }));
    expect(w.xpNext).toBe(Math.round(4 * w.scaling.xpReq * RULE.coffee.squad.xp));
    expect(w.xpNext).toBeGreaterThan(2 * long.xpNext);
    const cards = Array.from({ length: 40 }, () => generateOffers(w, 3, false, 1)).flat();
    const fresh = cards.find((o) => o.kind === 'weapon' && o.isNew)!;
    expect(fresh).toMatchObject({ level: 3, from: 0 });
    applyOffer(w, fresh, 1);
    expect(w.players[1]!.build.weapons[1]!.level).toBe(3);
    expect(w.players[0]!.build.weapons).toHaveLength(1);
    expect(offerText(cards.find((o) => o.kind === 'passive')!)).toMatch(/\. Three times$/);
  });

  it('a normal run knows nothing of it', () => {
    const w = new World(makeRunConfig({ seed: 5, rank: 5 }));
    for (const o of Array.from({ length: 40 }, () => generateOffers(w, 3)).flat()) {
      expect(o).not.toHaveProperty('from');
      expect(o).not.toHaveProperty('times');
      if ((o.kind === 'weapon' || o.kind === 'passive') && o.isNew) expect(o.level).toBe(1);
    }
  });
});

describe('Coffee Break: a real run, only shorter', () => {
  const flown = (time: number, more: Partial<RunResult> = {}): RunResult => {
    const w = brew();
    w.time = time;
    w.score = 60_000;
    w.runStats.kills = 2500;
    return { ...resultFromWorld(w), ...more };
  };

  it('counts for rank, mastery, totals and ships, and for no record of the long one', () => {
    const s = defaultSave();
    s.stats.kills = 1e6;
    s.stats.kills -= 1000;
    const { missions, storm, pace } = JSON.parse(JSON.stringify(s));
    const sum = applyHouse(s, flown(200));
    expect(sum.rankXpGained).toBeGreaterThan(0);
    expect(s.rank > 1 || s.rankXp > 0).toBe(true);
    expect(sum.mastery.map((m) => m.ship)).toEqual(shipsFlown(flown(200)));
    expect(s.stats.kills).toBe(1e6 + 1500);
    expect(sum.totalCores).toBe(sum.rewards.reduce((a, b) => a + b.amount, 0));
    expect(s.cores).toBe(sum.totalCores);
    expect([s.stats.runs, s.stats.bestScore, s.stats.victories, s.stats.bestTime]).toEqual([1, 0, 0, 0]);
    expect({ missions: s.missions, storm: s.storm, pace: s.pace }).toEqual({ missions, storm: { ...storm, unlocked: s.storm.unlocked }, pace });
  });

  it('can bring home a new ship', () => {
    const s = defaultSave();
    const locked = SHIP_IDS.filter((id) => !unlockedShips(s).includes(id));
    s.rankXp = rankXpNeeded(1) - 1;
    s.stats.kills = 9000;
    const sum = applyHouse(s, flown(120));
    expect(sum.unlockedShips).toContain('tug');
    expect(sum.unlockedShips.every((id) => locked.includes(id))).toBe(true);
    expect(sum.rankUps.length).toBeGreaterThan(0);
  });

  it('only on its own: with any other twist nothing is at stake again', () => {
    expect([isBreak(['coffee']), isBreak(['coffee', 'swarm']), isBreak(['swarm']), isBreak([]), isBreak(undefined)]).toEqual([true, false, false, false, false]);
    const s = defaultSave();
    const sum = applyHouse(s, flown(240, { house: ['coffee', 'swarm'], victory: true }));
    expect([sum.rankXpGained, sum.mastery.length, s.rankXp, s.stats.kills, sum.achievements.length]).toEqual([0, 0, 0, 0, 0]);
  });

  it('Still Warm: for whoever sees the end of it', () => {
    const s = defaultSave();
    expect(applyHouse(s, flown(239)).achievements.map((a) => a.id)).not.toContain('stillwarm');
    expect(applyHouse(s, flown(240.02, { victory: true })).achievements.map((a) => a.id)).toContain('stillwarm');
  });

  it('offers softer hits only to those who have not met a captain', () => {
    const s = defaultSave();
    s.stats.runs = 5;
    expect(offersHelp(applyHouse(s, flown(50)), s)).toBe(true);
    expect(offersHelp(applyHouse(s, flown(80)), s)).toBe(false);
  });

  it('says how close it was', () => {
    const s = defaultSave();
    expect(applyHouse(s, flown(225)).nearMiss).toBe('15 seconds from the end of the storm.');
    expect(applyHouse(s, flown(100, { facing: { name: 'Prism Warden', left: 0.12 } as RunResult['facing'] })).nearMiss).toBe('Prism Warden had 12% of its hull left.');
    expect(applyHouse(s, flown(100)).nearMiss).toBeNull();
  });
});

describe('Coffee Break: around it', () => {
  it('the run card has four minutes', () => {
    const tape = new RunTape();
    const w = brew();
    for (const t of [10, 70, 130, 200]) { w.time = t; tape.frame(w); }
    expect(tape.marks(240, false)).toEqual(['clean', 'clean', 'clean', 'clean']);
    expect(tape.marks(130, true)).toEqual(['clean', 'clean', 'lost', 'none']);
  });

  it('the crew knows the kettle is on', () => {
    const said = (short: boolean): string[] => {
      const d = new StoryDirector(new Rng(1));
      const out = new Set<string>();
      d.startRun({ ships: ['spark'], short });
      for (let t = 0; t < 40; t += 0.1) {
        d.update(0.1);
        if (d.current) out.add(d.current.text);
      }
      return [...out];
    };
    const lines = STORY.barks.coffee_start.map((l) => l.text);
    expect(said(true).filter((t) => lines.includes(t))).toHaveLength(1);
    expect(said(false).filter((t) => lines.includes(t))).toHaveLength(0);
    expect(STORY.victoryShort.paragraphs.join(' ')).toContain('Four minutes');
  });

  it('has a button of its own, with a best score once there is one', () => {
    const s = defaultSave();
    expect(breakMeta(s)).toBe('The whole storm in 4:00');
    s.house.best['1:coffee'] = { score: 12345, time: 200, runs: 1 };
    expect(breakMeta(s)).toMatch(/^4:00 · best 12.345$/);
    s.house.on = ['coffee'];
    expect(houseHtml(s, false, false)).toContain('it earns rank and mastery too');
    s.house.on = ['coffee', 'ice'];
    expect(houseHtml(s, false, false)).toContain('stay exactly where they are');
  });
});
