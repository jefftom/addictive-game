import { describe, expect, it } from 'vitest';
import { ENEMIES, GATEKEEPERS, VICTORY_TIME } from '../src/game/content/enemies';
import { LIMERICKS, VERSES } from '../src/game/content/verses';
import { Director } from '../src/game/director';
import { OVERLORD_AT, READING, laneX, nextLine, reading, verseLines, verseOf } from '../src/game/facetius';
import { makeRunConfig } from '../src/game/runconfig';
import type { Enemy, GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { ACHIEVEMENTS } from '../src/meta/achievements';
import { defaultSave } from '../src/meta/save';

const DT = 1 / 60;
const STILL = { mx: 0, my: 0, dash: false };

/** An unarmed pilot with a very long hull bar, and the Overlord about to open his book. */
function stage(over: Partial<Enemy> = {}, players = 1): { w: World; e: Enemy } {
  const ships = Array.from({ length: players }, () => ({ ship: 'spark' as const }));
  const w = new World(makeRunConfig(players > 1 ? { seed: 9, rank: 10, players: ships } : { seed: 9, rank: 10 }));
  w.director.update = () => {};
  w.signals.update = () => {};
  for (const p of w.players) {
    p.build.weapons = [];
    p.stats.maxHp = p.hp = 1e5;
    p.stats.armor = 0;
    p.invuln = 0;
  }
  const e = Object.assign(w.spawnEnemy('facetius', 0, -300)!, { spawnT: 0, stateT: 0, fireT: 99, ...over });
  w.boss = e;
  return { w, e };
}

/** Runs until the reading ends, `each` before every tick; returns everything that happened. */
function recital(w: World, e: Enemy, each: () => void = () => {}): GameEvent[] {
  const seen: GameEvent[] = [];
  w.update(DT, STILL);
  expect(reading(e)).not.toBeNull();
  for (let i = 0; i < 60 * 20 && reading(e); i++) {
    each();
    w.update(DT, STILL);
    seen.push(...w.events.splice(0));
  }
  expect(reading(e)).toBeNull();
  return seen;
}

describe('the collected works', () => {
  it('scan: one letter and two halves for every line, and both lanes in every poem', () => {
    for (const v of [...VERSES, ...LIMERICKS]) {
      expect(v.rhyme, v.title).toMatch(/^[AB]+$/);
      expect(new Set(v.rhyme).size, v.title).toBe(2);
      expect(v.lines, v.title).toHaveLength(v.rhyme.length);
      expect(v.title.length).toBeLessThanOrEqual(26);
      for (const [a, b] of v.lines) for (const half of [a, b]) expect(half, half).toMatch(/^[A-Z' .]{2,24}$/);
    }
    for (const v of VERSES) expect(v.rhyme).toHaveLength(4);
    for (const v of LIMERICKS) expect(v.rhyme).toHaveLength(5);
  });
});

describe('Overlord Facetius', () => {
  it('comes once, a minute into Overtime, and leaves the rematches to the captains', () => {
    const config = makeRunConfig({ seed: 3, rank: 10 });
    const w = new World(config);
    const d = new Director(config);
    (d as unknown as { bossIdx: number }).bossIdx = 3;
    expect(d.nextBossInfo(VICTORY_TIME)).toEqual({ kind: 'facetius', name: 'Overlord Facetius', at: OVERLORD_AT });
    const met: string[] = [];
    for (let t = VICTORY_TIME; t < 1000; t += 0.5) {
      w.time = t;
      w.events.length = 0;
      d.update(w, 0.5);
      for (const ev of w.events) if (ev.t === 'boss') met.push(`${ev.name} ${t}`);
      for (const e of w.enemies) e.dead = true;
      w.enemies.length = 0;
      w.boss = null;
    }
    expect(met[0]).toBe(`Overlord Facetius ${OVERLORD_AT}`);
    expect(met.filter((m) => m.startsWith('Overlord'))).toHaveLength(1);
    expect(met[1]).toMatch(/ 780$/);
    expect(d.nextBossInfo(700)!.name).not.toBe('Overlord Facetius');
  });

  it.each([[1, 1], [0.4, 1], [1, 3], [0.4, 3]])('never touches a squad that reads the rhyme (hull %f, %i pilots)', (hull, players) => {
    const { w, e } = stage({}, players);
    e.hp = e.maxHp * hull;
    const all = recital(w, e, () => {
      const poem = reading(e)!;
      expect(poem.angry).toBe(hull < 0.5);
      for (const p of w.players) {
        const next = nextLine(poem, p.y);
        if (next) p.x = laneX(poem, next.letter);
      }
    });
    expect(w.runStats.hitsTaken).toBe(0);
    expect(all.filter((ev) => ev.t === 'verseline')).toHaveLength(hull < 0.5 ? 5 : 4);
    // Nobody stopped him: a round of applause, and a crowd.
    expect(all.some((ev) => ev.t === 'applause')).toBe(true);
    expect(w.enemies.filter((x) => x.kind === 'drifter').length).toBeGreaterThan(5);
  });

  it('cuts whoever stands between the lanes, and nobody outruns it', () => {
    for (const vy of [0, 260]) {
      const { w, e } = stage();
      const p = w.players[0]!;
      const x = p.x;
      recital(w, e, () => {
        p.x = x;
        p.y += vy * DT;
        p.invuln = 0;
      });
      expect(w.runStats.hitsTaken, `running at ${vy}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('leaves enough time to change lanes without a dash', () => {
    const slowest = Math.min(...(['spark', 'vanguard', 'tempest', 'bastion', 'phantom'] as const).map((ship) => new World(makeRunConfig({ seed: 1, ship })).players[0]!.stats.speed));
    const width = 2 * READING.lane - 2 * READING.gap + 40;
    expect(width / slowest).toBeLessThan(READING.tempoMad * 0.8);
  });

  it('sulks when two of his lines are dashed through, and forgets his armour', () => {
    const { w, e } = stage();
    const p = w.players[0]!;
    const x = p.x;
    const all = recital(w, e, () => {
      p.x = x;
      // Always mid-dash: every line that arrives is heckled.
      p.dashT = 0.1;
      p.dashDirX = p.dashDirY = 0;
    });
    const heckles = all.filter((ev) => ev.t === 'heckle');
    expect(heckles.map((h) => h.t === 'heckle' && h.sulk)).toEqual([false, true]);
    expect(w.runStats).toMatchObject({ sulks: 1, hitsTaken: 0 });
    expect(all.some((ev) => ev.t === 'applause')).toBe(false);
    expect(e.state).toBe(2);
    p.dashT = 0;
    e.hp = e.maxHp;
    e.heat = 0;
    w.damageEnemy(e, 100, false, 0, 1, 0);
    expect(e.maxHp - e.hp).toBeCloseTo(100 * READING.sulkDamage);
    for (let i = 0; i < 60 * (READING.sulk + 0.2); i++) w.update(DT, STILL);
    expect(e.state).toBe(0);
    e.hp = e.maxHp;
    w.damageEnemy(e, 100, false, 0, 1, 0);
    expect(e.maxHp - e.hp).toBeCloseTo(100);
  });

  it('is not one line heckled twice', () => {
    const { w, e } = stage();
    const p = w.players[0]!;
    const x = p.x;
    let done = false;
    recital(w, e, () => {
      p.x = x;
      p.invuln = 0;
      p.dashT = done ? 0 : 0.1;
      p.dashDirX = p.dashDirY = 0;
      p.perfectThisDash = false;
      if (verseLines(reading(e)!).some((l) => l.y > p.y + 40)) done = true;
    });
    expect(w.runStats.sulks).toBe(0);
  });

  it('works through the book, and swaps to limericks below half hull', () => {
    const { w, e } = stage();
    const titles: string[] = [];
    for (let n = 0; n < 5; n++) {
      e.stateT = 0;
      w.update(DT, STILL);
      titles.push(verseOf(reading(e)!).title);
      e.state = 0;
    }
    expect(new Set(titles).size).toBe(VERSES.length);
    expect(titles[4]).toBe(titles[0]);
    e.hp = e.maxHp * 0.3;
    e.stateT = 0;
    w.update(DT, STILL);
    expect(LIMERICKS.map((v) => v.title)).toContain(verseOf(reading(e)!).title);
  });

  it('makes the other aliens listen', () => {
    const far = (read: boolean): number => {
      const { w, e } = stage(read ? {} : { stateT: 99 });
      const d = Object.assign(w.spawnEnemy('drifter', 500, 0)!, { spawnT: 0 });
      for (let i = 0; i < 30; i++) w.update(DT, STILL);
      expect(!!reading(e)).toBe(read);
      return 500 - d.x;
    };
    expect(far(true)).toBeLessThan(far(false) * 0.7);
  });

  it('pays like a finale and does not count as one of the six', () => {
    expect(GATEKEEPERS).toHaveLength(6);
    expect(GATEKEEPERS).not.toContain('facetius');
    const { w, e } = stage();
    e.hp = 1;
    w.damageEnemy(e, 10, false, 0, 1, 0);
    expect(w.runStats.bossesKilled).toEqual(['facetius']);
    expect(w.pickups.filter((x) => x.kind === 'core').reduce((n, x) => n + x.value, 0)).toBe(100);
    const save = defaultSave();
    save.guide.seen = Object.fromEntries([...GATEKEEPERS.slice(1), 'facetius'].map((k) => [`captain:${k}`, 1]));
    const fullcast = ACHIEVEMENTS.find((a) => a.id === 'fullcast')!;
    expect(fullcast.check(save, null as never)).toBe(false);
    save.guide.seen[`captain:${GATEKEEPERS[0]}`] = 1;
    expect(fullcast.check(save, null as never)).toBe(true);
    expect(ENEMIES.facetius.hp).toBeGreaterThan(ENEMIES.voidheart.hp);
  });
});
