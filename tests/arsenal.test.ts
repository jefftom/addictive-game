import { describe, expect, it } from 'vitest';
import { FENCE_REACH, fencePairs } from '../src/game/arsenal';
import { PASSIVE_IDS, RELICS, RELIC_IDS } from '../src/game/content/passives';
import { RESONANCES, RESONANCE_IDS, activeResonances, wouldResonate } from '../src/game/content/resonances';
import { WEAPONS, WEAPON_IDS } from '../src/game/content/weapons';
import { JACKPOT, echoChance, relicDamage, resonates, rollCache, trophyBonus } from '../src/game/relics';
import { makeRunConfig } from '../src/game/runconfig';
import type { Enemy, RelicId, WeaponId } from '../src/game/types';
import { applyOffer, offerCandidates } from '../src/game/upgrades';
import { World, type PlayerState } from '../src/game/world';

const DT = 1 / 60;
const STILL = { mx: 0, my: 0, dash: false };

/** A quiet arena: one pilot, one weapon (or none), nothing spawning. */
function arena(weapon?: WeaponId, evolved = false, level = evolved ? 5 : 1, rank = 10): { w: World; p: PlayerState } {
  const w = new World(makeRunConfig({ seed: 9, rank }));
  const p = w.players[0]!;
  p.build.weapons = weapon ? [{ id: weapon, level, evolved, refits: [], timer: 0, phase: 0 }] : [];
  w.director.update = () => {};
  w.signals.update = () => {};
  p.stats.crit = 0;
  return { w, p };
}

/** A sturdy target that stays where it is put. */
function dummy(w: World, x: number, y: number, hp = 1e6): Enemy {
  const e = w.spawnEnemy('drifter', x, y)!;
  Object.assign(e, { hp, maxHp: hp, speed: 0, damage: 0, spawnT: 0, mass: 1e9 });
  return e;
}

function run(w: World, seconds: number, input = STILL): void {
  for (let i = 0; i < seconds * 60; i++) w.update(DT, input);
}

const lost = (e: Enemy): number => e.maxHp - e.hp;

describe('weapon table', () => {
  it('gives every weapon five levels, matching texts and its own passive partner', () => {
    for (const id of WEAPON_IDS) {
      const d = WEAPONS[id];
      expect(d.levels, id).toHaveLength(5);
      expect(d.levelText, id).toHaveLength(4);
      expect(PASSIVE_IDS).toContain(d.evolvesWith);
    }
    // Every passive evolves exactly one weapon, so none is a dead pick.
    expect(new Set(WEAPON_IDS.map((id) => WEAPONS[id].evolvesWith)).size).toBe(PASSIVE_IDS.length);
  });

  it('puts every weapon to work on a target in reach', () => {
    for (const id of WEAPON_IDS) for (const evolved of [false, true]) {
      const { w, p } = arena(id, evolved);
      // The wake needs a moving ship; blades and mines need company.
      const reach = id === 'orbit' ? (evolved ? WEAPONS.orbit.evolved : WEAPONS.orbit.levels[0]!).extra : id === 'mines' ? 30 : 120;
      const e = dummy(w, reach, 0);
      const t = 6;
      for (let i = 0; i < t * 60; i++) w.update(DT, id === 'wake' ? { mx: Math.floor(i / 40) % 2 ? -1 : 1, my: 0, dash: false } : STILL);
      expect(lost(e), `${id}${evolved ? '*' : ''}`).toBeGreaterThan(0);
      expect(p.run.damage).toBeGreaterThan(0);
    }
  });
});

describe('Rebound Disc', () => {
  it('cuts once on the way out, once on the way home, then is caught', () => {
    const { w } = arena('disc');
    const e = dummy(w, 130, 0);
    let cuts = 0;
    for (let i = 0; i < 95; i++) {
      w.events.length = 0;
      w.update(DT, STILL);
      cuts += w.events.filter((ev) => ev.t === 'hit').length;
    }
    expect(cuts).toBe(2);
    expect(w.projectiles).toHaveLength(0);
    expect(lost(e)).toBeGreaterThan(2 * 15 * 0.9);
  });

  it('grows with every cut once evolved, up to a limit', () => {
    const { w } = arena('disc', true);
    for (let i = 0; i < 30; i++) dummy(w, 60 + i * 7, 0);
    w.update(DT, STILL);
    const first = w.projectiles.find((pr) => pr.kind === 'disc' && Math.abs(pr.vy) < 1)!;
    const before = first.r;
    let top = before;
    for (let i = 0; i < 80; i++) {
      w.update(DT, STILL);
      top = Math.max(top, first.r);
    }
    expect(top).toBeGreaterThan(before * 1.5);
    expect(top).toBeLessThanOrEqual(before * 2.2 + 1e-6);
  });
});

describe('Sentry Buoys', () => {
  it('never keeps more than its limit and retires the oldest first', () => {
    const { w, p } = arena('buoys');
    dummy(w, 200, 0);
    const spots = new Set<number>();
    for (let i = 0; i < 12 * 60; i++) {
      w.update(DT, { mx: 0, my: 1, dash: false });
      expect(w.sentries.length).toBeLessThanOrEqual(2);
      for (const b of w.sentries) spots.add(Math.round(b.y));
      w.enemies[0]!.y = p.y;
    }
    expect(spots.size).toBeGreaterThan(2);
  });

  it('joins only neighbours in reach, and the beam cuts what crosses it', () => {
    const mk = (x: number, y: number) => ({ x, y, life: 9, max: 9, fireT: 99, angle: 0, owner: 0 });
    expect(fencePairs([mk(0, 0), mk(100, 0)], 0)).toHaveLength(1);
    expect(fencePairs([mk(0, 0), mk(100, 0), mk(50, 90)], 0)).toHaveLength(3);
    expect(fencePairs([mk(0, 0), mk(FENCE_REACH + 1, 0)], 0)).toHaveLength(0);
    expect(fencePairs([mk(0, 0), mk(100, 0)], 1)).toHaveLength(0);
    const { w } = arena('buoys', true);
    w.players[0]!.build.weapons[0]!.timer = 99;
    w.sentries = [mk(300, -150), mk(300, 150)];
    const on = dummy(w, 300, 0);
    const off = dummy(w, 420, 0);
    run(w, 1);
    expect(lost(on)).toBeGreaterThan(0);
    expect(lost(off)).toBe(0);
  });
});

describe('Plasma Wake', () => {
  it('burns only behind a moving ship and fades out', () => {
    const { w } = arena('wake');
    run(w, 1);
    expect(w.patches).toHaveLength(0);
    run(w, 1, { mx: 1, my: 0, dash: false });
    expect(w.patches.length).toBeGreaterThan(3);
    run(w, 2.5);
    expect(w.patches).toHaveLength(0);
  });

  it('burns an enemy at a fixed rate however many patches overlap it', () => {
    const { w, p } = arena('wake');
    p.build.weapons[0]!.timer = 99;
    const e = dummy(w, 200, 0);
    const f = { x: 200, y: 0, r: 40, life: 9, max: 9, tickT: 0, every: 0.4, damage: 10, evolved: false, owner: 0 };
    w.patches = [f, { ...f }, { ...f, x: 210 }];
    run(w, 4);
    expect(lost(e)).toBeGreaterThan(70);
    expect(lost(e)).toBeLessThan(125);
  });

  it('jumps from one enemy to the next once evolved, and never gets out of hand', () => {
    const row = (evolved: boolean): { w: World; left: () => number } => {
      const { w, p } = arena('wake', evolved);
      p.build.weapons[0]!.timer = 99;
      const line = Array.from({ length: 6 }, (_, i) => dummy(w, 200 + i * 45, 0));
      for (const e of line) e.hp = 1;
      w.patches = [{ x: 200, y: 0, r: 20, life: 2, max: 2, tickT: 0, every: 0.3, damage: 34, evolved, owner: 0 }];
      return { w, left: () => line.filter((e) => !e.dead).length };
    };
    const plain = row(false), phoenix = row(true);
    run(plain.w, 2);
    expect(plain.left()).toBe(5);
    run(phoenix.w, 0.2);
    // It takes a moment to catch, so the fire can be seen running along.
    expect(phoenix.left()).toBe(5);
    expect(phoenix.w.patches.filter((f) => f.pool)).toHaveLength(1);
    run(phoenix.w, 1.8);
    expect(phoenix.left()).toBe(0);
    run(phoenix.w, 2);
    expect(phoenix.w.patches).toHaveLength(0);

    const crowd = arena('wake', true).w;
    crowd.players[0]!.build.weapons[0]!.timer = 99;
    for (let i = 0; i < 60; i++) dummy(crowd, 200 + (i % 10) * 6, (i / 10) * 6).hp = 1;
    crowd.patches = [{ x: 230, y: 20, r: 90, life: 2, max: 2, tickT: 0, every: 0.3, damage: 34, evolved: true, owner: 0 }];
    run(crowd, 0.2);
    expect(crowd.patches.filter((f) => f.pool)).toHaveLength(24);
  });
});

describe('Orbit Blades', () => {
  it('get a second ring inside the first once evolved, turning the other way', () => {
    const { w, p } = arena('orbit', true);
    const at = (): { near: boolean; d: number; a: number }[] => w.blades.map((b) => ({ near: b.near, d: Math.hypot(b.x - p.x, b.y - p.y), a: Math.atan2(b.y - p.y, b.x - p.x) }));
    w.update(DT, STILL);
    const was = at();
    expect([was.filter((b) => !b.near).length, was.filter((b) => b.near).length]).toEqual([8, 4]);
    w.update(DT, STILL);
    const now = at();
    const turn = (i: number): number => Math.sin(now[i]!.a - was[i]!.a);
    expect(turn(0)).toBeGreaterThan(0);
    expect(turn(8)).toBeLessThan(0);
    expect(now[8]!.d).toBeLessThan(now[0]!.d * 0.6);
    const plain = arena('orbit').w;
    plain.update(DT, STILL);
    expect(plain.blades.some((b) => b.near)).toBe(false);
  });
});

describe('Starfall', () => {
  it('lands after its fuse and never touches a pilot', () => {
    const { w, p } = arena('starfall');
    const e = dummy(w, 30, 0);
    w.update(DT, STILL);
    expect(w.strikes).toHaveLength(2);
    expect(lost(e)).toBe(0);
    run(w, 1);
    expect(lost(e)).toBeGreaterThan(0);
    expect(p.hp).toBe(p.stats.maxHp);
  });
});

describe('relics', () => {
  const holding = (...relics: RelicId[]) => {
    const a = arena();
    a.p.build.relics = relics;
    a.w.refreshStats(0);
    a.p.stats.crit = 0;
    return a;
  };

  it('scales damage with the moment', () => {
    const { w, p } = holding('pristine');
    expect(relicDamage(w, p)).toBeCloseTo(1.25);
    p.hp = p.stats.maxHp * 0.5;
    expect(relicDamage(w, p)).toBe(1);
    p.build.relics = ['redalert'];
    expect(relicDamage(w, p)).toBeCloseTo(1.35);
    p.build.relics = ['crowd'];
    w.combo = 600;
    expect(relicDamage(w, p)).toBeCloseTo(1.35);
    p.build.relics = ['trophy'];
    p.trophies = 250;
    expect(relicDamage(w, p)).toBeCloseTo(1.025);
    p.trophies = 1e6;
    expect(trophyBonus(p)).toBeCloseTo(0.4);
    p.build.relics = ['trophy', 'pristine'];
    expect(trophyBonus(p)).toBeCloseTo(0.6);
  });

  it('counts trophies only while the wall is up', () => {
    const { w, p } = holding('vamp');
    w.killEnemy(dummy(w, 200, 0), false, 0);
    expect(p.trophies).toBe(0);
    p.build.relics.push('trophy');
    w.killEnemy(dummy(w, 200, 0), false, 0);
    expect(p.trophies).toBe(1);
  });

  it('chains Critical Mass blasts one after another without recursing', () => {
    const { w } = holding('shrapnel');
    const row = Array.from({ length: 12 }, (_, i) => dummy(w, 200 + i * 45, 0, 5));
    w.players[0]!.stats.crit = 1;
    w.update(DT, STILL);
    w.damageEnemy(row[0]!, 10, true, 1, 0, 0, false, 0);
    expect(row[0]!.dead).toBe(true);
    expect(row[1]!.dead).toBe(false);
    run(w, 1.5);
    expect(row.every((e) => e.dead)).toBe(true);
  });

  it('makes executions explode only as a Chain Reaction', () => {
    for (const both of [false, true]) {
      const { w } = holding(...((both ? ['exec', 'shrapnel'] : ['exec']) as RelicId[]));
      const e = dummy(w, 200, 0, 100);
      e.hp = 13;
      w.damageEnemy(e, 5, false, 1, 0, 0, false, 0);
      expect(e.dead).toBe(true);
      expect(w.sparks).toHaveLength(both ? 1 : 0);
    }
  });

  it('answers a hit, and a blocked one, with a Grudge blast', () => {
    const { w, p } = holding('grudge', 'shield');
    const e = dummy(w, 100, 0);
    p.invuln = 0;
    p.shieldReady = true;
    w.hurtPlayer(10, 50, 0, 0);
    expect(p.hp).toBe(p.stats.maxHp);
    run(w, 0.4);
    expect(lost(e)).toBeGreaterThan(0);
  });

  it('Greed Engine makes hits hurt more; Perpetual Motion keeps the combo', () => {
    const { w, p } = holding('greed');
    p.invuln = 0;
    w.hurtPlayer(20, 50, 0, 0);
    expect(p.stats.maxHp - p.hp).toBeCloseTo(27);
    p.build.relics = ['fever', 'comboeng'];
    p.invuln = 0;
    w.combo = 80;
    w.hurtPlayer(5, 50, 0, 0);
    expect(w.combo).toBe(80);
  });

  it('Encore speeds fire after an ultimate, and Split Prism adds one more of everything', () => {
    const { w, p } = holding('encore', 'split');
    expect(p.stats.amount).toBe(1);
    const base = w.cooldownMult(p);
    p.encoreT = 1;
    expect(w.cooldownMult(p)).toBeCloseTo(base / 1.6);
    run(w, 1.1);
    expect(w.cooldownMult(p)).toBeCloseTo(base);
  });

  it('Loaded Dice hands out its rerolls once', () => {
    const { w, p } = arena();
    const before = p.rerolls;
    applyOffer(w, { kind: 'relic', id: 'loaded' }, 0);
    applyOffer(w, { kind: 'relic', id: 'loaded' }, 0);
    expect(p.rerolls).toBe(before + 2);
  });
});

describe('resonances', () => {
  it('pairs two different real relics, no pair twice', () => {
    const seen = new Set<string>();
    for (const id of RESONANCE_IDS) {
      const [a, b] = RESONANCES[id].needs;
      expect(RELICS[a] && RELICS[b]).toBeTruthy();
      expect(a).not.toBe(b);
      seen.add([a, b].sort().join('+'));
    }
    expect(seen.size).toBe(RESONANCE_IDS.length);
  });

  it('announces a pair once, when the second relic lands', () => {
    const { w, p } = arena();
    applyOffer(w, { kind: 'relic', id: 'split' }, 0);
    expect(w.events.some((e) => e.t === 'resonance')).toBe(false);
    expect(echoChance(p)).toBe(0);
    expect(wouldResonate(p.build.relics, 'echo').map((r) => r.id)).toEqual(['doublevision']);
    applyOffer(w, { kind: 'relic', id: 'echo' }, 0);
    expect(w.events.filter((e) => e.t === 'resonance')).toEqual([{ t: 'resonance', id: 'doublevision', pid: 0 }]);
    expect(activeResonances(p.build.relics).map((r) => r.id)).toEqual(['doublevision']);
    expect(resonates(p, 'doublevision')).toBe(true);
    expect(echoChance(p)).toBe(0.4);
  });

  it('pulls a matching relic into offers more often', () => {
    const { w, p } = arena();
    const weight = (id: RelicId) => offerCandidates(w, false, 0).find((c) => c.offer.kind === 'relic' && c.offer.id === id)!.weight;
    const before = weight('shield');
    p.build.relics = ['glass'];
    expect(weight('shield')).toBeCloseTo(before * 1.8);
    expect(RELIC_IDS.length).toBe(25);
  });
});

describe('cache jackpots', () => {
  it('pays one to three picks and never stays dry for long', () => {
    const { w, p } = arena();
    let dry = 0;
    const seen = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const n = rollCache(w, p);
      seen[n]!++;
      dry = n > 1 ? 0 : dry + 1;
      expect(dry).toBeLessThanOrEqual(JACKPOT.pity);
    }
    expect(seen[0]).toBe(0);
    expect(seen[3]! / 4000).toBeGreaterThan(0.035);
    expect(seen[3]! / 4000).toBeLessThan(0.065);
    expect(seen[1]).toBeGreaterThan(seen[2]!);
  });

  it('queues the whole haul for whoever opened it', () => {
    const w = new World(makeRunConfig({ seed: 3, rank: 10, players: [{ ship: 'spark' }, { ship: 'tempest' }] }));
    w.dryCaches = JACKPOT.pity;
    const q = w.players[1]!;
    w.dropPickup('cache', q.x, q.y, 1);
    for (let i = 0; i < 40; i++) w.update(DT, [STILL, STILL]);
    expect(q.cacheHaul).toBeGreaterThan(1);
    expect(q.pendingCaches).toBe(q.cacheHaul);
    expect(w.players[0]!.pendingCaches).toBe(0);
  });
});
