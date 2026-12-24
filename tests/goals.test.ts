import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BOSS_KINDS, ENEMIES } from '../src/game/content/enemies';
import { SHIPS, SHIP_IDS } from '../src/game/content/ships';
import { MAX_STORM, STORM, STORM_RULES, stormPrize, stormScore, stormToughness } from '../src/game/content/storm';
import { SHIP_ULT } from '../src/game/content/ults';
import { Director } from '../src/game/director';
import { makeRunConfig } from '../src/game/runconfig';
import type { EnemyKind } from '../src/game/types';
import { World } from '../src/game/world';
import { GUIDE, GUIDE_GROUPS, GUIDE_PRIZES, applyGuide, guideFinds, guideFound, nextGuidePrize } from '../src/meta/guide';
import { LEND_MASTERY, MASTERY_XP, MAX_MASTERY, PAINT_MASTERY, fittedUlt, masteryFraction, masteryLevel, paintOf, ultChoices, wornPaint } from '../src/meta/mastery';
import { PAINT_IDS } from '../src/meta/paint';
import { applyRun } from '../src/meta/progression';
import { resultFromWorld, type RunResult } from '../src/meta/result';
import { defaultSave, migrate, type SaveData } from '../src/meta/save';
import { goalUnlocks, guideHtml, masteryHtml, stormHtml, stormMeta } from '../src/ui/goals';

const DT = 1 / 60;
const STILL = { mx: 0, my: 0, dash: false };

function result(over: Partial<RunResult> = {}): RunResult {
  return {
    score: 200000, time: 605, level: 30, kills: 2000, elites: 12, bossesKilled: [], dashKills: 20, perfects: 4, gems: 900, maxCombo: 80,
    evolutions: 1, coresCollected: 6, hitsTaken: 9, longestNoHit: 40, maxWeapons: 4, victory: true, daily: false, ship: 'spark', hard: false, coreGain: 1,
    ...over,
  };
}

const fly = (save: SaveData, over: Partial<RunResult> = {}) => applyRun(save, result(over), new Rng(1), '2026-01-01');

describe('Storm Level rules', () => {
  const at = (storm: number) => new Director(makeRunConfig({ seed: 4, rank: 10, storm }));

  it('numbers each rule by the level that adds it', () => {
    expect(STORM_RULES).toHaveLength(MAX_STORM + 1);
    const levels = [STORM.breeze, STORM.crowd, STORM.promotions, STORM.guards, STORM.rations, STORM.nightmare, STORM.twists, STORM.surges, STORM.early, STORM.double];
    expect(levels).toEqual(Array.from({ length: MAX_STORM }, (_, i) => i + 1));
  });

  it('never eases off from one level to the next', () => {
    for (let level = 1; level <= MAX_STORM; level++) {
      const lo = at(level - 1), hi = at(level);
      for (const t of [30, 180, 420, 599]) {
        expect(hi.hpMult(t)).toBeGreaterThan(lo.hpMult(t));
        expect(hi.dmgMult(t)).toBeGreaterThan(lo.dmgMult(t));
        expect(hi.speedMult(t)).toBeGreaterThanOrEqual(lo.speedMult(t));
        expect(hi.rate(t)).toBeGreaterThanOrEqual(lo.rate(t));
      }
      expect(stormScore(level)).toBeGreaterThan(stormScore(level - 1));
    }
  });

  it('builds the head start up instead of landing it on the first wave', () => {
    const lo = at(STORM.early - 1), hi = at(STORM.early);
    const step = stormToughness(STORM.early) / stormToughness(STORM.early - 1);
    expect(hi.hpMult(0)).toBeCloseTo(lo.hpMult(0) * step, 6);
    expect(hi.rate(0)).toBeCloseTo(lo.rate(0), 6);
    expect(hi.rate(STORM.headBy)).toBeCloseTo(lo.rate(STORM.headBy + STORM.headStart), 6);
  });

  it('clamps the level, and flies the Daily Run at Fair Weather', () => {
    expect(makeRunConfig({ seed: 1, rank: 1, storm: 99 }).storm).toBe(MAX_STORM);
    expect(makeRunConfig({ seed: 1, rank: 1, storm: -3 }).storm).toBe(0);
    const daily = makeRunConfig({ seed: 1, rank: 1, storm: 8, daily: 'blitz' });
    expect([daily.storm, daily.hardMode]).toEqual([0, false]);
    expect(makeRunConfig({ seed: 1, rank: 1, storm: STORM.nightmare }).hardMode).toBe(true);
    expect(makeRunConfig({ seed: 1, rank: 1, storm: STORM.nightmare - 1 }).hardMode).toBe(false);
  });

  /** Runs to just past a gate with a pilot nothing can kill and no weapons. */
  function gate(storm: number, time: number): World {
    const w = new World(makeRunConfig({ seed: 12, rank: 10, storm }));
    w.players[0]!.build.weapons = [];
    w.players[0]!.stats.maxHp = w.players[0]!.hp = 1e9;
    (w.director as unknown as { bossIdx: number }).bossIdx = time > 500 ? 2 : 0;
    w.signals.update = () => {};
    w.time = time - 0.5;
    for (let i = 0; i < 90; i++) w.update(DT, STILL);
    return w;
  }
  const captains = (w: World) => w.enemies.filter((e) => !e.dead && BOSS_KINDS.has(e.kind));

  it('sends bodyguards with a captain', () => {
    const elites = (w: World) => w.enemies.filter((e) => e.elite).length;
    expect(elites(gate(STORM.guards, 180)) - elites(gate(STORM.guards - 1, 180))).toBeGreaterThanOrEqual(1);
  });

  it('sends two captains to the last gate, and one to the others', () => {
    expect(captains(gate(STORM.double, 540))).toHaveLength(2);
    expect(captains(gate(STORM.double - 1, 540))).toHaveLength(1);
    expect(captains(gate(STORM.double, 180))).toHaveLength(1);
  });

  it('keeps a captain on the boss bar until both have fallen', () => {
    const w = gate(STORM.double, 540);
    const [a, b] = captains(w);
    expect(w.boss).toBeTruthy();
    const first = w.boss === a ? a! : b!;
    const other = first === a ? b! : a!;
    w.killEnemy(first, false, 0);
    for (let i = 0; i < 5; i++) w.update(DT, STILL);
    expect(w.boss).toBe(other);
    w.killEnemy(other, false, 0);
    for (let i = 0; i < 5; i++) w.update(DT, STILL);
    expect(w.boss === null || w.boss.dead).toBe(true);
    expect(w.runStats.bossesKilled).toHaveLength(2);
  });
});

describe('the ladder', () => {
  it('opens on the first win and then one rung per win at the top', () => {
    const save = defaultSave();
    expect(fly(save, { victory: false, time: 300 }).storm.opened).toBeNull();
    expect(save.storm.unlocked).toBe(0);
    expect(fly(save).storm).toEqual({ level: 0, first: false, opened: 1 });
    expect(fly(save).storm.opened).toBeNull();
    const cores = fly(save, { storm: 1 });
    expect(cores.storm).toEqual({ level: 1, first: true, opened: 2 });
    expect(cores.rewards.find((r) => r.label === 'First win on Storm Level 1')?.amount).toBe(stormPrize(1));
    // A second ship earns its mark, not the prize again.
    expect(fly(save, { storm: 1, ship: 'vanguard' }).storm.first).toBe(false);
    expect(save.storm.won).toEqual({ spark: 1, vanguard: 1 });
    save.storm.unlocked = MAX_STORM;
    expect(fly(save, { storm: MAX_STORM }).storm.opened).toBeNull();
    expect(save.storm.unlocked).toBe(MAX_STORM);
  });

  it('keeps what older saves had earned', () => {
    const old = (over: object) => migrate({ ...defaultSave(), storm: undefined, ...over }).storm;
    expect(old({})).toEqual({ unlocked: 0, level: 0, won: {} });
    expect(old({ rank: 7 }).unlocked).toBe(1);
    expect(old({ stats: { victories: 1 } }).unlocked).toBe(1);
    expect(old({ rank: 9, settings: { hardMode: true } })).toEqual({ unlocked: STORM.nightmare, level: STORM.nightmare, won: {} });
    expect(old({ achievements: { nightmare: 1 } })).toEqual({ unlocked: STORM.nightmare, level: 0, won: {} });
    expect('hardMode' in migrate({ settings: { hardMode: true } }).settings).toBe(false);
  });

  it('repairs damaged ladder, loadout and guide data', () => {
    const s = migrate({ storm: { unlocked: 99, level: 'x', won: { spark: 3, nobody: 4, vanguard: 'a' } }, mastery: { spark: -4, vanguard: 50, x: 1 }, loadout: { ult: { spark: 'nope', vanguard: 'ram' }, paint: { spark: 'gold', tempest: 'ace' } }, guide: { seen: { 'enemy:drifter': 'many', 'enemy:brute': 3 }, paid: 40 } });
    expect(s.storm).toEqual({ unlocked: MAX_STORM, level: 0, won: { spark: 3 } });
    expect(s.mastery).toEqual({ vanguard: 50 });
    expect(s.loadout).toEqual({ ult: { vanguard: 'ram' }, paint: { tempest: 'ace' } });
    expect(s.guide).toEqual({ seen: { 'enemy:brute': 3 }, paid: 4 });
  });
});

describe('ship mastery', () => {
  it('levels at the listed totals', () => {
    MASTERY_XP.forEach((xp, i) => expect(masteryLevel(xp)).toBe(i + 1));
    expect(masteryLevel(MASTERY_XP[1]! - 1)).toBe(1);
    expect(masteryFraction(1000)).toBeCloseTo(0.5);
    expect([masteryLevel(1e9), masteryFraction(1e9)]).toEqual([MAX_MASTERY, 1]);
  });

  it('goes to every ship that flew, once each', () => {
    const save = defaultSave();
    const pilot = { kills: 1, damage: 1, perfects: 0, dashKills: 0, downs: 0, revivesGiven: 0, maxWeapons: 2, evolutions: 0 };
    const sum = fly(save, { players: 3, team: [{ ...pilot, ship: 'spark' }, { ...pilot, ship: 'vanguard' }, { ...pilot, ship: 'spark' }] });
    expect(sum.mastery.map((m) => m.ship).sort()).toEqual(['spark', 'vanguard']);
    expect(save.mastery.spark).toBe(save.mastery.vanguard);
    expect(save.mastery.spark).toBeGreaterThan(0);
  });

  it('lends an ultimate from its mastery level, and flies it', () => {
    const save = defaultSave();
    save.loadout.ult.spark = SHIP_ULT.vanguard;
    expect(ultChoices(save, 'spark')).toEqual([SHIP_ULT.spark]);
    expect(fittedUlt(save, 'spark')).toBe(SHIP_ULT.spark);
    save.mastery.vanguard = MASTERY_XP[LEND_MASTERY - 1]!;
    expect(fittedUlt(save, 'spark')).toBe(SHIP_ULT.vanguard);
    const w = new World(makeRunConfig({ seed: 2, rank: 5, ship: 'spark', ult: fittedUlt(save, 'spark') }));
    const p = w.players[0]!;
    expect([p.ship, p.ult]).toEqual(['spark', SHIP_ULT.vanguard]);
    p.ultCharge = 1;
    w.update(DT, { ...STILL, ult: true });
    expect(p.ultT).toBeGreaterThan(0);
  });

  it('paints stay cool, readable and locked until earned', () => {
    const save = defaultSave();
    for (const ship of SHIP_IDS) {
      save.loadout.paint[ship] = 'ace';
      expect(wornPaint(save, ship)).toBe('stock');
      for (const p of PAINT_IDS.filter((id) => id !== 'stock')) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(paintOf(ship, p).color.slice(i, i + 2), 16)) as [number, number, number];
        // Warm hulls belong to the Lattice.
        expect(Math.max(g, b)).toBeGreaterThanOrEqual(r);
        expect(Math.max(r, g, b)).toBeGreaterThan(200);
      }
      save.mastery[ship] = MASTERY_XP[PAINT_MASTERY.ace - 1]!;
      expect(wornPaint(save, ship)).toBe('ace');
    }
    expect(paintOf('spark', 'stock').color).toBe(SHIPS.spark.color);
  });
});

it('a finished run leaves a save that reloads unchanged', () => {
  for (const over of [{ score: 0, time: 0, victory: false }, { storm: 1 }]) {
    const save = migrate({ tutorialDone: true });
    fly(save, { ...over, finds: { 'enemy:drifter': 2 } });
    const text = JSON.stringify(save);
    expect(JSON.stringify(migrate(JSON.parse(text)))).toBe(text);
  }
});

describe('Field Guide', () => {
  it('has one written entry and hint for everything', () => {
    expect(new Set(GUIDE.map((g) => g.key)).size).toBe(GUIDE.length);
    for (const g of GUIDE) for (const s of [g.name, g.icon, g.text, g.hint]) expect(s.length, g.key).toBeGreaterThan(0);
    for (const k of Object.keys(ENEMIES) as EnemyKind[]) expect(GUIDE.some((g) => g.key.endsWith(`:${k}`)), k).toBe(true);
    expect(GUIDE_GROUPS.every((g) => GUIDE.some((e) => e.group === g.id))).toBe(true);
  });

  it('reads finds from a run, using only known keys', () => {
    const w = new World(makeRunConfig({ seed: 3, rank: 10 }));
    const p = w.players[0]!;
    p.build.relics = ['glass', 'shield'];
    p.build.weapons[0]!.evolved = true;
    w.killEnemy(w.spawnEnemy('drifter', 300, 0)!, false, 0);
    w.killEnemy(w.spawnEnemy('warden', 300, 0)!, false, 0);
    const finds = guideFinds(w);
    expect(finds['enemy:drifter']).toBe(1);
    expect(finds['captain:warden']).toBe(1);
    expect(finds[`weapon:${p.build.weapons[0]!.id}`]).toBe(1);
    expect(finds[`evolution:${p.build.weapons[0]!.id}`]).toBe(1);
    const keys = new Set(GUIDE.map((g) => g.key));
    expect(Object.keys(finds).filter((k) => !keys.has(k))).toEqual([]);
    expect(resultFromWorld(w).finds).toEqual(finds);
  });

  it('counts, reports only new entries and pays each prize once', () => {
    const save = defaultSave();
    expect(applyGuide(save, { 'enemy:drifter': 5, 'enemy:unknown': 9 })).toEqual({ fresh: [GUIDE.find((g) => g.key === 'enemy:drifter')], cores: 0 });
    expect(applyGuide(save, { 'enemy:drifter': 2 }).fresh).toEqual([]);
    expect(save.guide.seen).toEqual({ 'enemy:drifter': 7 });
    const all = Object.fromEntries(GUIDE.map((g) => [g.key, 1]));
    expect(applyGuide(save, all).cores).toBe(GUIDE_PRIZES.reduce((n, p) => n + p.cores, 0));
    expect(applyGuide(save, all).cores).toBe(0);
    expect([guideFound(save), nextGuidePrize(save)]).toEqual([GUIDE.length, null]);
  });
});

describe('goal screens', () => {
  it('locks the ladder until it opens, then offers every open level', () => {
    const save = defaultSave();
    expect(stormMeta(save)).toContain('Win once');
    expect(stormHtml(save).match(/disabled/g)).toHaveLength(MAX_STORM);
    save.storm = { unlocked: 4, level: 2, won: { spark: 3 } };
    expect(stormMeta(save)).toContain('LEVEL 4 OPEN');
    expect(stormHtml(save).match(/disabled/g)).toHaveLength(MAX_STORM - 4);
  });

  it('hides what has not been met and shows the choices mastery opened', () => {
    const save = defaultSave();
    expect(guideHtml(save)).not.toContain('Metronome');
    save.guide.seen['captain:metronome'] = 1;
    expect(guideHtml(save)).toContain('Metronome');
    expect(masteryHtml(save, 'spark')).not.toContain('data-ult');
    save.mastery.vanguard = MASTERY_XP[LEND_MASTERY - 1]!;
    expect(masteryHtml(save, 'spark')).toContain(`data-ult="${SHIP_ULT.vanguard}"`);
  });

  it('announces a new rung, mastery and guide entries', () => {
    const save = defaultSave();
    const sum = fly(save, { score: 5e6, finds: { 'enemy:drifter': 3 } });
    const lines = goalUnlocks(sum).join('');
    for (const text of ['STORM LEVEL 1', 'MASTERY 2', 'FIELD GUIDE +1']) expect(lines).toContain(text);
  });
});
