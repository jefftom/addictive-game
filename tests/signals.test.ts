import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { DOUBLE_AFFIX_AT, HOARDER, VOLATILE, WARD_SHARE } from '../src/game/content/affixes';
import { BEACON, GATES, SIGNALS, SIGNAL_BOSS_QUIET, SIGNAL_FIRST, SIGNAL_IDS } from '../src/game/content/signals';
import { rollAffixes } from '../src/game/affixes';
import { makeRunConfig } from '../src/game/runconfig';
import type { AffixId, ControlInput, Enemy, GameEvent, SignalId } from '../src/game/types';
import { World } from '../src/game/world';

const DT = 1 / 60;
const still: ControlInput = { mx: 0, my: 0, dash: false };

/** A world where the test controls every enemy and signal. */
function quietWorld(seed = 1): World {
  const w = new World(makeRunConfig({ seed }));
  const d = w.director as unknown as Record<string, unknown>;
  d.openingDone = true;
  d.surgeT = d.eliteT = d.nextOvertimeBoss = 1e9;
  d.budget = -1e9;
  d.bossIdx = 99;
  (w.signals as unknown as Record<string, unknown>).nextT = 1e9;
  w.parades.update = () => {};
  w.players[0]!.build.weapons.length = 0;
  return w;
}

function run(w: World, seconds: number, each?: () => ControlInput): GameEvent[] {
  const out: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT, each?.() ?? still);
    out.push(...w.events);
    w.events.length = 0;
  }
  return out;
}

function elite(w: World, affixes: AffixId[], x = 200, y = 0): Enemy {
  const e = w.spawnEnemy('drifter', x, y, true, affixes)!;
  e.spawnT = 0;
  return e;
}

describe('elite affixes', () => {
  it('spares the first elite, then gives one twist, then two different ones', () => {
    for (let seed = 1; seed <= 40; seed++) {
      expect(rollAffixes(new Rng(seed), 0, 45, false)).toEqual([]);
      expect(rollAffixes(new Rng(seed), 0, 45, true)).toHaveLength(1);
      expect(rollAffixes(new Rng(seed), 1, 95, false)).toHaveLength(1);
      const two = rollAffixes(new Rng(seed), 6, DOUBLE_AFFIX_AT, false);
      expect(new Set(two).size).toBe(2);
    }
  });

  it('always draws the same amount from the seeded stream', () => {
    const next = [0, 1, 6].map((i) => {
      const rng = new Rng(9);
      rollAffixes(rng, i, i * 60, false);
      return rng.next();
    });
    expect(new Set(next).size).toBe(1);
  });

  it('Warded: fire has to chew through the shield, a dash shatters it at once', () => {
    const w = quietWorld();
    const a = elite(w, ['warded']);
    expect(a.ward).toBeCloseTo(a.maxHp * WARD_SHARE);
    w.damageEnemy(a, a.ward / 2, false, 0, 0, 0, false, 0);
    expect(a.hp).toBe(a.maxHp);
    w.damageEnemy(a, a.ward + 7, false, 0, 0, 0, false, 0);
    expect(a.ward).toBe(0);
    expect(a.hp).toBeCloseTo(a.maxHp - 7);
    const b = elite(w, ['warded']);
    w.damageEnemy(b, 1, false, 0, 0, 0, true, 0);
    expect(b.ward).toBe(0);
    expect(b.hp).toBeCloseTo(b.maxHp - 1);
    expect(w.events.filter((e) => e.t === 'wardbreak')).toHaveLength(2);
  });

  it('Volatile: the blast comes after a fuse and hurts pilots and aliens alike', () => {
    const w = quietWorld();
    const p = w.players[0]!;
    const e = elite(w, ['volatile'], 80, 0);
    const other = w.spawnEnemy('brute', 120, 60)!;
    w.killEnemy(e, false, 0);
    expect(w.hazards).toHaveLength(1);
    p.invuln = 0;
    run(w, VOLATILE.fuse * 0.8);
    expect(p.hp).toBe(p.stats.maxHp);
    p.x = p.y = 0;
    p.invuln = 0;
    other.x = 120;
    other.y = 60;
    const events = run(w, VOLATILE.fuse * 0.4);
    expect(events.some((ev) => ev.t === 'blast')).toBe(true);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
    expect(other.hp).toBeLessThan(other.maxHp);
    expect(w.hazards).toHaveLength(0);
  });

  it('a blast can be dashed through, and names itself when it ends a run', () => {
    const w = quietWorld();
    const p = w.players[0]!;
    p.invuln = 5;
    w.addHazard({ kind: 'meteor', x: 0, y: 0, r: 80, fuse: 0.05, hurt: 1e6, damage: 1, owner: 0 });
    run(w, 0.2);
    expect(w.gameOver).toBe(false);
    p.invuln = 0;
    w.engineSpent = true;
    w.addHazard({ kind: 'meteor', x: p.x, y: p.y, r: 80, fuse: 0.05, hurt: 1e6, damage: 1, owner: 0 });
    run(w, 0.2);
    expect(w.defeat?.cause).toEqual({ kind: 'blast', hazard: 'meteor' });
  });

  it('Commander: brings an escort, hurries it along, and its fall breaks it', () => {
    const w = quietWorld();
    const c = elite(w, ['commander'], 600, 0);
    const escort = w.enemies.filter((e) => !e.elite);
    expect(escort.length).toBeGreaterThanOrEqual(5);
    run(w, 0.5);
    const loner = w.spawnEnemy(escort[0]!.kind, -600, 0)!;
    loner.spawnT = escort[0]!.spawnT = 0;
    const from = { ex: escort[0]!.x, ey: escort[0]!.y, lx: loner.x, ly: loner.y };
    run(w, 0.2);
    const moved = (e: Enemy, x: number, y: number): number => Math.hypot(e.x - x, e.y - y);
    expect(moved(escort[0]!, from.ex, from.ey)).toBeGreaterThan(moved(loner, from.lx, from.ly) * 1.1);
    w.killEnemy(c, false, 0);
    expect(escort.every((e) => e.dead || e.hp < e.maxHp * 0.5)).toBe(true);
    expect(loner.hp).toBe(loner.maxHp);
  });

  it('Hoarder: swallows loose shards and pays them back with interest', () => {
    const w = quietWorld();
    const e = elite(w, ['hoarder'], 700, 0);
    e.speed = 0;
    e.xp = 0;
    for (let i = 0; i < 6; i++) w.dropXp(760, i * 8, 5);
    run(w, 2);
    expect(e.hoard).toBe(30);
    expect(w.pickups.filter((p) => p.kind === 'xp')).toHaveLength(0);
    w.killEnemy(e, false, 0);
    const back = w.pickups.filter((p) => p.kind === 'xp').reduce((n, p) => n + p.value, 0);
    expect(back).toBeCloseTo(30 * HOARDER.interest);
  });
});

describe('signals', () => {
  const start = (w: World, id: SignalId): void => {
    w.signals.start(w, id);
  };

  it('come one at a time, in shuffled rounds, and never around a capital ship', () => {
    const seen: SignalId[] = [];
    for (const seed of [3, 4]) {
      const w = new World(makeRunConfig({ seed }));
      const p = w.players[0]!;
      while (w.time < 330) {
        p.hp = p.stats.maxHp;
        w.update(DT, still);
        for (const ev of w.events) {
          if (ev.t !== 'signal') continue;
          expect(w.time).toBeGreaterThanOrEqual(SIGNAL_FIRST - DT);
          expect(w.boss).toBeNull();
          expect((w.nextBoss()?.at ?? Infinity) - w.time).toBeGreaterThan(SIGNAL_BOSS_QUIET - DT * 2);
          seen.push(ev.id);
        }
        w.events.length = 0;
        if (w.boss) w.killEnemy(w.boss, false, 0);
        // Only the timetable matters here: keep the arena light.
        if (w.enemies.length > 60 && w.signals.active?.id !== 'courier') w.enemies.length = 0;
        w.pendingLevelUps = 0;
      }
    }
    expect(seen.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < seen.length / 2; i++) expect(seen[i]).not.toBe(seen[i - 1]);
  });

  it('leave the seeded spawn and loot streams exactly as they were', () => {
    const streams = (id: SignalId | null): string => {
      const w = quietWorld(7);
      if (id) start(w, id);
      run(w, 3);
      return JSON.stringify([w.spawnRng, w.lootRng]);
    };
    const untouched = streams(null);
    for (const id of SIGNAL_IDS) expect(streams(id), id).toBe(untouched);
  });

  it('beacon: holding the circle pays a cache; leaving it alone costs nothing', () => {
    const w = quietWorld();
    start(w, 'beacon');
    const s = w.signals.active!;
    const p = w.players[0]!;
    const events = run(w, BEACON.hold + 1, () => {
      p.x = s.x;
      p.y = s.y;
      p.invuln = 1;
      return still;
    });
    expect(events).toContainEqual(expect.objectContaining({ t: 'signalend', id: 'beacon', ok: true }));
    expect(w.runStats.signals).toBe(1);
    expect(events.some((e) => e.t === 'pickup' && e.kind === 'cache') || w.pickups.some((k) => k.kind === 'cache')).toBe(true);

    const idle = quietWorld();
    start(idle, 'beacon');
    const hp = idle.players[0]!.hp;
    const missed = run(idle, SIGNALS.beacon.limit + 1);
    expect(missed).toContainEqual(expect.objectContaining({ t: 'signalend', id: 'beacon', ok: false }));
    expect(idle.runStats.signals).toBe(0);
    expect(idle.players[0]!.hp).toBe(hp);
  });

  it('kill order: brings its own prey and pays in Overdrive', () => {
    const w = quietWorld();
    start(w, 'hunt');
    const goal = w.signals.active!.goal;
    expect(w.enemies.length).toBeGreaterThanOrEqual(goal * 0.5);
    for (let i = 0; i < goal; i++) w.killEnemy(w.spawnEnemy('drifter', 900, 900)!, false, 0);
    run(w, DT);
    expect(w.signals.active).toBeNull();
    expect(w.overdriveT).toBeGreaterThan(7);
  });

  it('meteor shower: marks every strike before it lands and pays more for a clean dodge', () => {
    const reward = (hit: boolean): number => {
      const w = quietWorld();
      const p = w.players[0]!;
      start(w, 'meteors');
      let marked = 0;
      const events = run(w, SIGNALS.meteors.limit + 0.5, () => {
        marked = Math.max(marked, w.hazards.length);
        p.invuln = 1;
        return still;
      });
      expect(marked).toBeGreaterThan(1);
      expect(events.filter((e) => e.t === 'blast').length).toBeGreaterThan(20);
      expect(w.hazards).toHaveLength(0);
      if (hit) {
        start(w, 'meteors');
        w.signals.struck();
        w.runStats.coresCollected = 0;
        w.pickups.length = 0;
        return run(w, SIGNALS.meteors.limit + 2, () => {
          p.invuln = 1;
          return still;
        }).filter((e) => e.t === 'pickup' && e.kind === 'core').length;
      }
      return run(w, 2).concat(events).filter((e) => e.t === 'pickup' && e.kind === 'core').length;
    };
    expect(reward(false)).toBeGreaterThan(reward(true));
  });

  it('slipstream: each gate buys time and speed, the last one pays', () => {
    const w = quietWorld();
    start(w, 'slipstream');
    const p = w.players[0]!;
    const base = w.moveSpeed(p);
    let boosted = 0;
    for (let g = 0; g < GATES.count; g++) {
      const s = w.signals.active!;
      expect(s.progress).toBe(g);
      p.x = s.x;
      p.y = s.y;
      w.update(DT, still);
      boosted = Math.max(boosted, w.moveSpeed(p));
    }
    expect(boosted).toBeCloseTo(base * GATES.boost);
    expect(w.signals.active).toBeNull();
    expect(w.runStats.signals).toBe(1);

    const missed = quietWorld();
    start(missed, 'slipstream');
    run(missed, SIGNALS.slipstream.limit + 0.5);
    expect(missed.signals.active).toBeNull();
    expect(missed.runStats.signals).toBe(0);
  });

  it('courier: harmless, spills loot as it is hit, escapes when its time is up', () => {
    const w = quietWorld();
    const p = w.players[0]!;
    start(w, 'courier');
    const e = w.enemies.find((o) => o.kind === 'courier')!;
    run(w, 1);
    e.x = p.x;
    e.y = p.y;
    p.invuln = 0;
    run(w, DT);
    expect(p.hp).toBe(p.stats.maxHp);
    w.damageEnemy(e, e.maxHp * 0.5, false, 0, 0, 0, false, 0);
    expect(w.pickups.filter((k) => k.kind === 'core').length).toBeGreaterThanOrEqual(2);
    e.x = p.x + 400;
    w.damageEnemy(e, e.maxHp, false, 0, 0, 0, false, 0);
    const events = run(w, DT);
    expect(events).toContainEqual(expect.objectContaining({ t: 'signalend', id: 'courier', ok: true }));
    expect(w.runStats).toMatchObject({ couriers: 1, signals: 1 });
    expect(w.pickups.some((k) => k.kind === 'cache')).toBe(true);

    const gone = quietWorld();
    start(gone, 'courier');
    const late = run(gone, SIGNALS.courier.limit + 6);
    expect(late).toContainEqual(expect.objectContaining({ t: 'signalend', id: 'courier', ok: false }));
    expect(gone.enemies.some((o) => o.kind === 'courier')).toBe(false);
    expect(gone.runStats.kills).toBe(0);
  });

  it('work for a full squad, with a downed pilot never counted as holding the beacon', () => {
    const w = new World(makeRunConfig({ seed: 5, players: [{ ship: 'spark' }, { ship: 'vanguard' }] }));
    w.signals.start(w, 'beacon');
    const s = w.signals.active!;
    const q = w.players[1]!;
    q.downed = true;
    q.x = s.x;
    q.y = s.y;
    w.update(DT, [still, still]);
    expect(w.signals.active!.lit).toBe(false);
  });
});
