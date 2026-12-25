import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BOSS_KINDS } from '../src/game/content/enemies';
import { ROW, RULE, SHAPES } from '../src/game/content/rules';
import { makeRunConfig } from '../src/game/runconfig';
import type { GameEvent, RuleId } from '../src/game/types';
import { applyOffer, generateOffers } from '../src/game/upgrades';
import { World } from '../src/game/world';
import { achievementDef } from '../src/meta/achievements';
import { doorOpen } from '../src/meta/doors';
import { HOUSE_CORES, KEPT_MIXES, applyHouse, houseBest, mixesFlown, normalizeHouse, surprise, toggleRule } from '../src/meta/house';
import { resultFromWorld, type RunResult } from '../src/meta/result';
import { ROW_CORES, ROW_LENGTH, ROW_MEDALS, betterRow, isRow, rowBest, rowClock, rowMedal } from '../src/meta/row';
import { runCard } from '../src/meta/runcard';
import { defaultSave, migrate, type SaveData } from '../src/meta/save';
import { trailOpen } from '../src/meta/trials';
import { rowGap } from '../src/render/rowhud';
import { STORY } from '../src/story/script';
import { StoryDirector } from '../src/story/director';
import { houseHtml } from '../src/ui/house';
import { rowCard, rowResult } from '../src/ui/row';
import { DT } from './helpers';

const still = { mx: 0, my: 0, dash: false };
const row = (seed = 5, more: Partial<Parameters<typeof makeRunConfig>[0]> = {}): World => new World(makeRunConfig({ seed, rank: 5, house: ['row'], ...more }));

interface Seen { came: { kind: string; at: number }[]; bouts: number[]; sectors: number[]; victory: number; over: number; hulls: number[] }

/** Flies on, safe and unarmed; every captain lasts `fight` seconds. */
function walk(w: World, fight = 1, until = 400): Seen {
  const seen: Seen = { came: [], bouts: [], sectors: [], victory: 0, over: 0, hulls: [] };
  w.addXp = () => {};
  const met = new Map<number, number>();
  while (!w.gameOver && w.time < until) {
    for (const p of w.players) { p.hp = p.stats.maxHp; p.invuln = 1; p.pendingCaches = 0; }
    w.pendingLevelUps = 0;
    w.update(DT, w.coop ? w.players.map(() => still) : still);
    for (const ev of w.events as GameEvent[]) {
      if (ev.t === 'bout') seen.bouts.push(ev.n);
      if (ev.t === 'sector') seen.sectors.push(ev.index);
      if (ev.t === 'victory') seen.victory = w.time;
    }
    w.events.length = 0;
    for (const e of w.enemies) {
      if (!BOSS_KINDS.has(e.kind) || e.dead) continue;
      if (!met.has(e.id)) {
        met.set(e.id, w.time);
        seen.came.push({ kind: e.kind, at: w.time });
        seen.hulls.push(e.maxHp);
      } else if (w.time - met.get(e.id)! >= fight) w.killEnemy(e);
    }
  }
  seen.over = w.time;
  return seen;
}

describe("Captains' Row: the run", () => {
  it('is all seven, two by two from each gate and the Overlord last, with a breather between them', () => {
    const w = row();
    const seen = walk(w);
    const kinds = seen.came.map((c) => c.kind);
    expect([kinds.slice(0, 2).sort(), kinds.slice(2, 4).sort(), kinds.slice(4, 6).sort(), kinds[6]]).toEqual([['loom', 'warden'], ['hydra', 'magpie'], ['metronome', 'voidheart'], 'facetius']);
    expect(seen.bouts).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(seen.came[0]!.at).toBeCloseTo(ROW.first, 1);
    w.director.row!.falls.slice(0, 6).forEach((fell, i) => expect(seen.came[i + 1]!.at - fell).toBeCloseTo(ROW.gap, 1));
    // Won when the last one falls, over a moment later, and nobody dies for it.
    expect(seen.victory).toBeCloseTo(w.director.row!.falls[6]!, 5);
    expect(seen.over - seen.victory).toBeCloseTo(ROW.bow, 1);
    expect([w.victory, w.isUp(w.players[0]!)]).toEqual([true, true]);
    expect(seen.sectors).toEqual([1, 2, 3]);
  });

  it('puts a different one first from one seed to the next, and the same one every time for a seed', () => {
    const first = (seed: number): string => row(seed).director.row!.bouts.map((b) => b.cast[0]!.kind).join();
    expect(new Set(Array.from({ length: 24 }, (_, i) => first(i))).size).toBeGreaterThan(4);
    expect(first(9)).toBe(first(9));
  });

  it('is only as old as the captain in it: the storm stands still in a fight and hurries in between', () => {
    const w = row();
    const { row: r } = w.director;
    expect(w.age).toBeLessThan(ROW.ages[0]);
    const ages: number[] = [];
    const update = w.update.bind(w);
    w.update = (dt, input) => {
      update(dt, input);
      if (r!.fighting) ages.push(w.age);
      else if (!r!.done) expect(w.age).toBeLessThanOrEqual(ROW.ages[r!.beaten]! + 1e-9);
    };
    walk(w, 3);
    expect([...new Set(ages)]).toEqual([...ROW.ages]);
  });

  it('starts everyone off with cards, hands out more for every captain, and each counts twice', () => {
    const w = row(5, { players: [{ ship: 'spark' }, { ship: 'bastion' }] });
    expect(w.players.map((p) => w.pendingPicksFor(p.pid))).toEqual([ROW.cards, ROW.cards]);
    const solo = row();
    const p = solo.players[0]!;
    const offer = generateOffers(solo, 3).find((o) => o.kind === 'weapon')!;
    applyOffer(solo, offer);
    const gun = p.build.weapons.find((g) => 'id' in offer && g.id === offer.id)!;
    expect(gun.level).toBeGreaterThanOrEqual(2);
    const level = solo.level;
    const go = solo.director.row!;
    solo.addXp = () => {};
    while (go.beaten === 0) {
      p.hp = p.stats.maxHp;
      p.invuln = 1;
      solo.update(DT, still);
      if (solo.boss) solo.killEnemy(solo.boss);
    }
    expect(solo.level).toBe(level + ROW.spoils);
  });

  it('leaves out what would only be in the way: surges, signals, gates and the ten-minute mark', () => {
    const w = row();
    const names = new Set<string>();
    const update = w.update.bind(w);
    w.update = (dt, input) => {
      update(dt, input);
      for (const ev of w.events) names.add(ev.t);
      expect(w.signals.active).toBeNull();
    };
    const { came } = walk(w, 100, 700);
    expect(came.length).toBe(7);
    expect(w.time).toBeGreaterThan(600);
    expect(w.victory).toBe(w.director.row!.done);
    for (const t of ['surge', 'signal', 'gates', 'route'] as string[]) expect(names.has(t)).toBe(false);
  });

  it('is won for good: a lost engine comes back, and nothing hurts during the bow', () => {
    const w = row();
    const p = w.players[0]!;
    const go = w.director.row!;
    w.addXp = () => {};
    while (!go.done) {
      p.invuln = 1;
      w.update(DT, still);
      if (!w.boss) continue;
      if (go.beaten === go.bouts.length - 1) {
        // The last one goes down with the engine still out there.
        p.invuln = 0;
        p.shieldReady = false;
        p.stats.revives = p.revivesUsed;
        w.hurtPlayer(1e6, p.x - 10, p.y, 0, { kind: 'projectile' });
        expect(w.engine).not.toBeNull();
      }
      w.killEnemy(w.boss);
    }
    expect(w.engineSpent).toBe(true);
    expect(w.engine).toBeNull();
    // An engine handed in is not an engine caught.
    expect(w.runStats.catches).toBe(0);
    for (let i = 0; i < 5 / DT && !w.gameOver; i++) {
      p.invuln = 0;
      w.hurtPlayer(1e6, p.x - 10, p.y, 0, { kind: 'projectile' });
      w.update(DT, still);
    }
    expect([p.alive, w.defeat]).toEqual([true, null]);
    expect(p.hp).toBeGreaterThan(0);
  });

  it('mixes: with Double Booking they come in pairs, half a hull each', () => {
    const w = new World(makeRunConfig({ seed: 5, rank: 5, house: ['row', 'double'] }));
    const seen = walk(w);
    expect(w.director.row!.bouts.map((b) => b.cast.length)).toEqual([2, 2, 2, 1]);
    expect([seen.came.length, seen.bouts, w.victory]).toEqual([7, [1, 2, 3, 4], true]);
    const loneWarden = walk(row()).hulls[row().director.row!.bouts.findIndex((b) => b.cast[0]!.kind === 'hydra')]!;
    const paired = seen.hulls[seen.came.findIndex((c) => c.kind === 'hydra')]!;
    expect(paired).toBeCloseTo(loneWarden * RULE.double.hull, 3);
  });

  it('is one kind of run at a time, and never a Daily', () => {
    expect(makeRunConfig({ seed: 1, house: ['coffee', 'row', 'ice'] }).rules.filter((id) => SHAPES.includes(id))).toHaveLength(1);
    expect(new World(makeRunConfig({ seed: 1, daily: 'ice', house: ['row'] })).director.row).toBeNull();
    const s = defaultSave();
    toggleRule(s, 'coffee');
    toggleRule(s, 'ice');
    toggleRule(s, 'row');
    expect(s.house.on).toEqual(['ice', 'row']);
    toggleRule(s, 'coffee');
    expect(s.house.on).toEqual(['ice', 'coffee']);
    const rng = new Rng(3);
    for (let i = 0; i < 300; i++) {
      surprise(s, rng);
      expect(s.house.on.length).toBeGreaterThanOrEqual(1);
      expect(s.house.on.filter((id) => SHAPES.includes(id)).length).toBeLessThanOrEqual(1);
    }
  });
});

const falls = (...at: number[]): number[] => at;
const FULL = falls(40, 75, 110, 145, 185, 220, 270);
/** The result of a row flown this far. */
function flown(at: number[], house: RuleId[] = ['row'], more: Partial<RunResult> = {}): RunResult {
  const w = new World(makeRunConfig({ seed: 5, rank: 5, house }));
  const r = resultFromWorld(w);
  return { ...r, time: (at.at(-1) ?? 0) + 5, score: 5000, victory: at.length === r.row?.of, ...(r.row ? { row: { ...r.row, falls: at } } : {}), ...more };
}

describe("Captains' Row: records", () => {
  it('further counts more than faster, and between two whole rows the clock decides', () => {
    expect(betterRow([50, 90], [10])).toBe(true);
    expect(betterRow([10], [50, 90])).toBe(false);
    expect([betterRow([50, 80], [40, 90]), betterRow([50, 90], [40, 90]), betterRow([], null), betterRow([30], null)]).toEqual([true, false, false, true]);
    expect([rowMedal([1, 2]), rowMedal(FULL), rowMedal([...FULL.slice(0, 6), 400]), rowMedal([...FULL.slice(0, 6), ROW_MEDALS.gold])]).toEqual([0, 2, 1, 3]);
    expect([rowClock(261.39), rowClock(59.96), rowClock(60)]).toEqual(['4:21.3', '0:59.9', '1:00.0']);
  });

  it('keeps the best attempt, pays for captains, and pays for each medal once', () => {
    const s = defaultSave();
    const first = applyHouse(s, flown(FULL.slice(0, 3)));
    expect(first.row).toEqual({ before: null, best: true, medal: 0, gained: false, trail: false });
    expect(first.rewards.find((l) => l.label.includes('captains'))!.amount).toBe(3 * ROW_CORES);
    expect(trailOpen(s, 'carpet')).toBe(false);

    const done = applyHouse(s, flown([...FULL.slice(0, 6), 300]));
    expect(done.row).toMatchObject({ before: FULL.slice(0, 3), best: true, medal: 1, gained: true, trail: true });
    expect(done.achievements.map((a) => a.id)).toEqual(['standing']);
    expect(done.rewards.map((l) => l.label)).toEqual(['Flown for the fun of it', '7 captains beaten', 'Bronze medal']);

    const gold = applyHouse(s, flown([...FULL.slice(0, 5), 200, 239]));
    expect(gold.rewards.map((l) => l.label).slice(2)).toEqual(['Silver medal', 'Gold medal']);
    expect(gold.achievements.map((a) => a.id)).toEqual(['speeddate']);
    const again = applyHouse(s, flown(FULL));
    expect(again.row).toMatchObject({ best: false, medal: 3, gained: false, trail: false });
    expect(again.rewards).toHaveLength(2);
    expect(rowBest(s)!.at(-1)).toBe(239);
    expect(again.totalCores).toBe(Math.round((275 / 60) * HOUSE_CORES) + 7 * ROW_CORES);
    // Nothing a real run counts has moved.
    expect([s.rankXp, s.stats.runs, s.stats.bestScore, s.stats.victories]).toEqual([0, 0, 0, 0]);
    expect(achievementDef('standing')!.progress!(s)).toEqual([7, ROW_LENGTH]);
  });

  it('medals and achievements are for the plain row; a mix still keeps its own best', () => {
    const s = defaultSave();
    const sum = applyHouse(s, flown([60, 120, 180, 230], ['row', 'double']));
    expect(sum.row).toMatchObject({ best: true, medal: 0, gained: false });
    expect([sum.achievements, rowBest(s), mixesFlown(s)]).toEqual([[], null, 1]);
    expect(houseBest(s, ['double', 'row'], 1)!.falls).toEqual([60, 120, 180, 230]);
    s.house.on = ['row', 'double'];
    expect(houseHtml(s, false, false)).toContain('3:50.0');
    expect([isRow(['row']), isRow(['row', 'ice']), isRow(undefined)]).toEqual([true, false, false]);
  });

  it('says what the next go could reach, and never scolds', () => {
    const near = (at: number[], more: Partial<RunResult> = {}, before?: number[]): string | null => {
      const s = defaultSave();
      if (before) applyHouse(s, flown(before));
      return applyHouse(s, flown(at, ['row'], more)).nearMiss;
    };
    expect(near([...FULL.slice(0, 6), 290.2])).toBe('6 seconds from silver.');
    expect(near([...FULL.slice(0, 6), 279.5], {}, FULL)).toBe('9.5 seconds short of your best time.');
    expect(near(FULL.slice(0, 6))).toBe('One captain from the end of the row.');
    expect(near(FULL.slice(0, 5), { facing: { name: 'The Metronome', left: 0.08 } })).toBe('The Metronome had 8% of its hull left.');
    expect(near(FULL.slice(0, 2))).toBeNull();
  });

  it('survives the save: good splits come back, nonsense does not, and forty silly mixes do not push it out', () => {
    const s = defaultSave();
    applyHouse(s, flown(FULL));
    const best = { ...s.house.best };
    for (let i = 0; i < KEPT_MIXES + 5; i++) best[`${(i % 4) + 1}:${['swarm', 'giants', 'hyper', 'glass', 'rich', 'ice', 'tidy', 'comets', 'front', 'double', 'dark', 'popcorn'][i % 12]}+${i < 24 ? 'arsenal' : 'headline'}`] = { score: 1, time: 1, runs: 1 };
    const back = normalizeHouse(JSON.parse(JSON.stringify({ on: ['coffee', 'row'], best })));
    expect(back.best['1:row']!.falls).toEqual(FULL);
    expect(back.on).toEqual(['coffee']);
    const bad = (raw: unknown): unknown => normalizeHouse({ best: { '1:row': { score: 1, time: 1, runs: 1, falls: raw } } }).best['1:row']!.falls;
    expect([bad([5, 4]), bad(['a']), bad([]), bad([1, 2, 3, 4, 5, 6, 7, 8]), bad({}), bad([-1]), bad([Infinity])]).toEqual(Array(7).fill(undefined));
  });

  it('a trail that was won stays on after a restart', () => {
    const s: SaveData = defaultSave();
    for (const trail of ['laurel', 'carpet'] as const) {
      s.settings.trail = trail;
      expect(migrate(JSON.parse(JSON.stringify(s))).settings.trail).toBe(trail);
    }
    s.settings.trail = 'toString' as never;
    expect(migrate(JSON.parse(JSON.stringify(s))).settings.trail).toBe('default');
  });

  it('opens after the fifth run, or with the first win', () => {
    const s = defaultSave();
    expect([doorOpen(s, 'row'), rowCard(s)]).toEqual([false, '']);
    s.stats.victories = 1;
    expect(rowCard(s)).toContain('for all seven');
    applyHouse(s, flown(FULL));
    expect(rowCard(s)).toContain('Best 4:30.0');
    expect(rowCard(s)).toContain('Gold at 04:00');
  });
});

describe("Captains' Row: telling it", () => {
  it('shows the split against the best attempt, on the field and afterwards', () => {
    expect([rowGap([40], FULL), rowGap([42, 70], FULL), rowGap([], FULL), rowGap([40], null), rowGap([1, 2], [1])]).toEqual([0, -5, null, null, null]);
    const s = defaultSave();
    applyHouse(s, flown(FULL));
    const html = rowResult(applyHouse(s, flown([42, 70])));
    expect(html).toContain('Captain by captain');
    expect(html).toContain('▼2.0s');
    expect(html).toContain('▲5.0s');
    expect(html.match(/class="left"/g)).toHaveLength(5);
    expect(rowResult(applyHouse(defaultSave(), flown([], ['coffee'])))).toBe('');
  });

  it('puts crowns on the run card', () => {
    expect(runCard(flown(FULL.slice(0, 2)), [])).toContain('👑👑💥⬛⬛⬛⬛');
    const card = runCard(flown(FULL), []);
    expect(card).toContain('👑👑👑👑👑👑👑');
    expect(card).toContain('🏆 4:30.0');
  });

  it('has the crew keep it to a line each: there is a queue', () => {
    const d = new StoryDirector(new Rng(4));
    d.startRun({ ships: ['spark'], row: true });
    const sources: string[] = [];
    const listen = (seconds: number): void => {
      for (let i = 0; i < seconds * 10; i++) {
        d.update(0.1);
        for (const m of d.consumeShown()) sources.push(`${m.source} ${m.speaker.id}`);
      }
    };
    listen(5);
    d.signal({ kind: 'sector', index: 1 });
    d.onEvent({ t: 'boss', name: 'The Hydra', title: '' } as GameEvent);
    listen(8);
    d.onEvent({ t: 'bossdead', x: 0, y: 0, name: 'The Hydra' });
    d.onEvent({ t: 'victory' });
    listen(8);
    expect(sources.filter((x) => x.startsWith('row_start'))).toHaveLength(1);
    expect(sources.filter((x) => x.startsWith('boss_intro'))).toEqual(['boss_intro:hydra hydra']);
    expect(sources.filter((x) => x.startsWith('boss_defeat'))).toEqual(['boss_defeat:hydra hydra']);
    expect(sources.some((x) => x.startsWith('sector'))).toBe(false);
    expect(STORY.barks.row_start.length).toBeGreaterThanOrEqual(5);
  });
});
