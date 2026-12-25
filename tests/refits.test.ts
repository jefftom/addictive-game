import { describe, expect, it } from 'vitest';
import { REFIT, REFITS, REFIT_IDS } from '../src/game/content/refits';
import { MAX_PASSIVES, MAX_PASSIVE_LEVEL, MAX_RELICS, PASSIVE_IDS, RELIC_IDS, TUNES } from '../src/game/content/passives';
import { MAX_WEAPONS, WEAPONS, WEAPON_IDS } from '../src/game/content/weapons';
import { makeRunConfig } from '../src/game/runconfig';
import type { Bullet, Enemy, RefitId } from '../src/game/types';
import { applyOffer, generateOffers, offerCandidates, offerKey, offerRarity, offerText, offerTitle, type Offer } from '../src/game/upgrades';
import { World, type PlayerState } from '../src/game/world';
import { ACHIEVEMENTS } from '../src/meta/achievements';
import { GUIDE } from '../src/meta/guide';

const DT = 1 / 60;
const STILL = { mx: 0, my: 0, dash: false };

/** A quiet arena with one maxed weapon, carrying the refit or not. */
function arena(refit: RefitId, fitted = true, evolved = false): { w: World; p: PlayerState } {
  const w = new World(makeRunConfig({ seed: 9, rank: 10 }));
  const p = w.players[0]!;
  p.build.weapons = [{ id: REFITS[refit].weapon, level: 5, evolved, refits: fitted ? [refit] : [], timer: 0, phase: 0 }];
  w.director.update = () => {};
  w.signals.update = () => {};
  p.stats.crit = 0;
  return { w, p };
}

function dummy(w: World, x: number, y: number, hp = 1e6): Enemy {
  const e = w.spawnEnemy('drifter', x, y)!;
  Object.assign(e, { hp, maxHp: hp, speed: 0, damage: 0, spawnT: 0, mass: 1e9 });
  return e;
}

function run(w: World, seconds: number, input = STILL): void {
  for (let i = 0; i < seconds * 60; i++) w.update(DT, input);
}

const lost = (e: Enemy): number => e.maxHp - e.hp;

/** Damage to targets set up by `place`, with the refit and without it. */
function compare(refit: RefitId, seconds: number, place: (w: World) => Enemy[], evolved = false): { on: number[]; off: number[] } {
  const go = (fitted: boolean): number[] => {
    const { w } = arena(refit, fitted, evolved);
    const targets = place(w);
    run(w, seconds);
    return targets.map(lost);
  };
  return { on: go(true), off: go(false) };
}

describe('refit table', () => {
  it('has two for every weapon, and a Field Guide entry for each', () => {
    for (const id of WEAPON_IDS) expect(REFIT_IDS.filter((r) => REFITS[r].weapon === id), id).toHaveLength(2);
    expect(new Set(REFIT_IDS.map((id) => REFITS[id].name)).size).toBe(REFIT_IDS.length);
    for (const id of REFIT_IDS) expect(GUIDE.find((g) => g.key === `refit:${id}`)?.text).toBe(`${REFITS[id].text}.`);
  });

  it('says what the numbers say', () => {
    expect(REFITS.coldfront.text).toContain(`${Math.round((1 - REFIT.chill) * 100)}% slower for ${REFIT.coldFor} s`);
    expect(REFITS.stickyfloor.text).toContain(`${Math.round((1 - REFIT.chill) * 100)}% slower`);
    expect(REFITS.swatter.text).toContain('two a second');
    expect(1 / REFIT.swatEvery).toBe(2);
    expect(REFITS.crescendo.text).toContain(`${REFIT.crescendo * 100}%`);
    expect(REFITS.repairdock.text).toContain(`${REFIT.dock.heal} HP`);
    expect(REFITS.scorched.text).toContain(`${REFIT.scorch.life} s`);
    expect(REFITS.twinkle.text).toContain(`${REFIT.twinkle.chance * 100}%`);
  });
});

describe('refit cards', () => {
  const refitsIn = (w: World): RefitId[] => offerCandidates(w, false).flatMap((c) => (c.offer.kind === 'refit' ? [c.offer.id] : []));

  it('come up once the weapon is at its top level, evolved or not, until both are fitted', () => {
    const { w, p } = arena('bankshot', false);
    p.build.weapons[0]!.level = 4;
    expect(refitsIn(w)).toEqual([]);
    p.build.weapons[0]!.level = 5;
    expect(refitsIn(w)).toEqual(['rearguard', 'bankshot']);
    applyOffer(w, { kind: 'refit', id: 'bankshot' }, 0);
    expect(p.build.weapons[0]!.refits).toEqual(['bankshot']);
    applyOffer(w, { kind: 'evolve', id: 'pulse' }, 0);
    expect(p.build.weapons[0]!.refits).toEqual(['bankshot']);
    expect(refitsIn(w)).toEqual(['rearguard']);
    applyOffer(w, { kind: 'refit', id: 'rearguard' }, 0);
    expect(refitsIn(w)).toEqual([]);
  });

  it('read like cards', () => {
    const o: Offer = { kind: 'refit', id: 'twinkle' };
    expect(offerKey(o)).toBe('refit:twinkle');
    expect(offerTitle(o)).toBe('Twinkle, Twinkle');
    expect(offerText(o)).toMatch(/\.$/);
    expect(offerRarity(o)).toBe('rare');
  });

  it('do nothing to a pilot who has not got the weapon', () => {
    const { w, p } = arena('bankshot', false);
    applyOffer(w, { kind: 'refit', id: 'twinkle' }, 0);
    expect(p.build.weapons.map((x) => x.refits)).toEqual([[]]);
  });

  it('have an achievement for six in one run', () => {
    const a = ACHIEVEMENTS.find((x) => x.id === 'aftermarket')!;
    const finds = (n: number) => Object.fromEntries(REFIT_IDS.slice(0, n).map((id) => [`refit:${id}`, 1]));
    expect(a.check({} as never, { finds: finds(5) } as never)).toBe(false);
    expect(a.check({} as never, { finds: finds(6) } as never)).toBe(true);
  });
});

describe('tuning card sizes', () => {
  it('come in ones, twos and fours, and add up to what they say', () => {
    const { w, p } = arena('bankshot', false);
    // A full build with everything fitted: only filler is left.
    p.build.weapons = WEAPON_IDS.slice(0, MAX_WEAPONS).map((id) => ({ id, level: 5, evolved: true, refits: REFIT_IDS.filter((r) => REFITS[r].weapon === id), timer: 0, phase: 0 }));
    p.build.passives = Object.fromEntries(PASSIVE_IDS.slice(0, MAX_PASSIVES).map((id) => [id, MAX_PASSIVE_LEVEL]));
    p.build.relics = RELIC_IDS.slice(0, MAX_RELICS);
    const sizes: Record<number, number> = {};
    for (let i = 0; i < 1000; i++) {
      for (const o of generateOffers(w, 3)) if (o.kind === 'tune') sizes[o.size] = (sizes[o.size] ?? 0) + 1;
    }
    expect(Object.keys(sizes)).toEqual(['1', '2', '4']);
    expect(sizes[1]!).toBeGreaterThan(sizes[2]!);
    expect(sizes[2]!).toBeGreaterThan(sizes[4]!);
    applyOffer(w, { kind: 'tune', id: 'hull', size: 1 }, 0);
    const before = p.stats.maxHp;
    applyOffer(w, { kind: 'tune', id: 'hull', size: 4 }, 0);
    expect(p.stats.maxHp).toBe(before + 32);
    expect(offerText({ kind: 'tune', id: 'hull', size: 4 })).toContain('+32');
    expect(offerTitle({ kind: 'tune', id: 'guns', size: 2 })).toBe(`${TUNES.guns.name} ×2`);
    expect(offerRarity({ kind: 'tune', id: 'guns', size: 1 })).toBe('common');
    expect(offerRarity({ kind: 'tune', id: 'guns', size: 2 })).toBe('rare');
    expect(offerRarity({ kind: 'tune', id: 'guns', size: 4 })).toBe('epic');
  });
});

describe('Pulse Blaster refits', () => {
  it('Tail Gunner covers the back', () => {
    const { on, off } = compare('rearguard', 1, (w) => [dummy(w, 200, 0), dummy(w, -300, 0)]);
    expect(off[1]).toBe(0);
    expect(on[1]).toBeGreaterThan(0);
    expect(on[0]! / off[0]!).toBeCloseTo(1, 1);
  });

  it('Bank Shot sends a spent bolt on to someone out of the line of fire', () => {
    const { on, off } = compare('bankshot', 1.5, (w) => [
      dummy(w, 150, 190),
      ...Array.from({ length: WEAPONS.pulse.levels[4]!.pierce + 1 }, (_, i) => dummy(w, 90 + i * 30, 0)),
    ]);
    expect(off[0]).toBe(0);
    expect(on[0]).toBeGreaterThan(0);
  });
});

describe('Orbit Blades refits', () => {
  it('Outer Ring adds half as many blades, further out', () => {
    const { w, p } = arena('outerring');
    run(w, DT);
    const far = w.blades.map((b) => Math.hypot(b.x - p.x, b.y - p.y));
    const inner = Math.min(...far);
    const outer = far.filter((d) => d > inner * 1.2);
    const n = WEAPONS.orbit.levels[4]!.count;
    expect(far).toHaveLength(n + Math.ceil(n / 2));
    expect(outer).toHaveLength(Math.ceil(n / 2));
    expect(outer[0]! / inner).toBeCloseTo(REFIT.outer.radius, 1);
  });

  it('Fly Swatter clears shots that touch a blade, and only those', () => {
    for (const fitted of [true, false]) {
      const { w } = arena('swatter', fitted);
      run(w, DT);
      const b = w.blades[0]!;
      const shot = (x: number, y: number): Bullet => ({ x, y, vx: 0, vy: 0, r: 5, damage: 1, life: 5, dead: false } as Bullet);
      const near = shot(b.x, b.y), far = shot(b.x * 5 + 300, b.y * 5 + 300);
      w.bullets.push(near, far);
      w.events.length = 0;
      run(w, DT);
      expect(near.dead).toBe(fitted);
      expect(far.dead).toBe(false);
      expect(w.events.some((e) => e.t === 'swat')).toBe(fitted);
    }
  });

  it('Fly Swatter needs a moment between swats', () => {
    const { w } = arena('swatter');
    run(w, DT);
    const n = 10;
    let swats = 0;
    for (let i = 0; i < 60 * REFIT.swatEvery * n; i++) {
      const b = w.blades[0]!;
      w.bullets.length = 0;
      w.bullets.push({ x: b.x, y: b.y, vx: 0, vy: 0, r: 30, damage: 0, life: 5, dead: false } as Bullet);
      w.events.length = 0;
      w.update(DT, STILL);
      swats += w.events.filter((e) => e.t === 'swat').length;
    }
    expect(swats).toBeGreaterThanOrEqual(n - 1);
    expect(swats).toBeLessThanOrEqual(n + 1);
  });
});

describe('Nova refits', () => {
  it('Undertow brings the shards home', () => {
    for (const fitted of [true, false]) {
      const { w } = arena('undertow', fitted);
      dummy(w, 100, 0);
      w.dropPickup('xp', 110, 60, 1);
      run(w, 0.8);
      expect(w.pickups.every((pk) => pk.magnetized)).toBe(fitted);
    }
  });

  it('Cold Front slows what it hits for a while, but not captains', () => {
    const { w } = arena('coldfront');
    const e = dummy(w, 90, 0);
    const boss = dummy(w, 0, 90);
    boss.boss = true;
    run(w, 0.7);
    expect(e.chillT).toBeGreaterThan(REFIT.coldFor - 1);
    expect(boss.chillT).toBe(0);
    w.players[0]!.build.weapons = [];
    run(w, REFIT.coldFor + 0.1);
    expect(e.chillT).toBeLessThanOrEqual(0);
  });

  it('a chilled enemy covers 60% of the ground', () => {
    const go = (cold: boolean): number => {
      const { w } = arena('coldfront', false);
      w.players[0]!.build.weapons = [];
      const e = dummy(w, 600, 0);
      Object.assign(e, { speed: 80, mass: 1, chillT: cold ? 9 : 0 });
      run(w, 1);
      return 600 - e.x;
    };
    expect(go(true) / go(false)).toBeCloseTo(REFIT.chill, 1);
  });
});

describe('Arc Lightning refits', () => {
  const line = (w: World): Enemy[] => [100, 170, 240, 310].map((x) => dummy(w, x, 0));

  it('Big Finish blows up the end of the chain', () => {
    const { w } = arena('bigfinish');
    line(w);
    let blasts = 0;
    for (let i = 0; i < 20; i++) {
      w.events.length = 0;
      w.update(DT, STILL);
      blasts += w.events.filter((e) => e.t === 'explode').length;
    }
    expect(blasts).toBeGreaterThan(0);
  });

  it('Crescendo grows with every jump', () => {
    const { on, off } = compare('crescendo', 0.1, line);
    expect(on[0]).toBeCloseTo(off[0]!, 5);
    expect(on[1]! / off[1]!).toBeGreaterThan(on[0]! / off[0]!);
    expect(on[2]! / off[2]!).toBeGreaterThan(on[1]! / off[1]!);
  });
});

describe('Rebound Disc refits', () => {
  it('Round Trip sends a caught disc out one more time, and no more', () => {
    const cuts = (fitted: boolean): number => {
      const { w, p } = arena('roundtrip', fitted);
      dummy(w, 130, 0);
      run(w, DT);
      p.build.weapons = [];
      let n = 0;
      for (let i = 0; i < 6 * 60; i++) {
        w.events.length = 0;
        w.update(DT, STILL);
        n += w.events.filter((e) => e.t === 'hit').length;
      }
      expect(w.projectiles).toHaveLength(0);
      return n;
    };
    expect(cuts(true)).toBeGreaterThan(cuts(false));
    // Out and back, twice.
    expect(cuts(true)).toBeLessThanOrEqual(WEAPONS.disc.levels[4]!.count * 4);
  });

  it('Turning Point goes off where the disc turns', () => {
    const { w } = arena('turningpoint');
    dummy(w, 130, 0);
    let at: { x: number; y: number } | null = null;
    for (let i = 0; i < 90 && !at; i++) {
      w.events.length = 0;
      w.update(DT, STILL);
      const e = w.events.find((ev) => ev.t === 'explode');
      if (e?.t === 'explode') at = e;
    }
    expect(Math.hypot(at!.x, at!.y)).toBeGreaterThan(130);
  });
});

describe('Seeker Swarm refits', () => {
  it('Party Popper bursts into three sparks', () => {
    const { w, p } = arena('partypopper');
    dummy(w, 160, 0);
    run(w, DT);
    const missiles = w.projectiles.filter((x) => x.kind === 'missile').length;
    p.build.weapons = [];
    let sparks = 0;
    const seen = new Set<object>();
    for (let i = 0; i < 180; i++) {
      w.update(DT, STILL);
      for (const pr of w.projectiles) {
        if (pr.kind !== 'bolt' || seen.has(pr)) continue;
        seen.add(pr);
        sparks++;
      }
    }
    expect(missiles).toBeGreaterThan(0);
    expect(sparks).toBe(missiles * REFIT.sparks.count);
  });

  it('Big Game hurts elites three times as much and captains twice', () => {
    for (const [flag, factor] of [['elite', 3], ['boss', 2], [null, 1]] as const) {
      const direct = (fitted: boolean): number => {
        const { w, p } = arena('biggame', fitted);
        const e = dummy(w, 160, 0);
        if (flag) e[flag] = true;
        let first = 0;
        run(w, DT);
        p.build.weapons = [];
        for (let i = 0; i < 180 && first === 0; i++) {
          w.update(DT, STILL);
          first = lost(e);
        }
        return first;
      };
      expect(direct(true) / direct(false), String(flag)).toBeCloseTo(factor, 1);
    }
  });
});

describe('Gravity Mines refits', () => {
  it('Mines With Legs come closer', () => {
    const at = (fitted: boolean): number => {
      const { w, p } = arena('crawlers', fitted);
      const e = dummy(w, 260, 0);
      run(w, DT);
      p.build.weapons = [];
      run(w, 1.5);
      const m = w.mines[0]!;
      return Math.hypot(e.x - m.x, e.y - m.y);
    };
    expect(at(true)).toBeLessThan(at(false) - 40);
  });

  it('Scorched Space burns on after the blast', () => {
    const { w } = arena('scorched');
    const e = dummy(w, 20, 0);
    let after = -1;
    for (let i = 0; i < 240; i++) {
      w.update(DT, STILL);
      if (after < 0 && w.patches.length > 0) {
        w.players[0]!.build.weapons = [];
        w.mines.length = 0;
        after = lost(e);
        break;
      }
    }
    expect(after).toBeGreaterThan(0);
    run(w, REFIT.scorch.life + 0.1);
    expect(lost(e)).toBeGreaterThan(after);
    expect(w.patches).toHaveLength(0);
  });
});

describe('Prism Lance refits', () => {
  it('Second Take fires again from where it stood', () => {
    const { w, p } = arena('secondtake');
    const e = dummy(w, 200, 0);
    run(w, DT);
    p.build.weapons = [];
    p.x = -400;
    const once = lost(e);
    run(w, REFIT.take - 0.05);
    expect(lost(e)).toBeCloseTo(once, 5);
    run(w, 0.2);
    expect(lost(e)).toBeGreaterThan(once * 1.9);
  });

  it('Windscreen Wiper sweeps across its target, one way and then the other', () => {
    const { on, off } = compare('wiper', 0.6, (w) => [dummy(w, 300, 0), dummy(w, 300, 75), dummy(w, 300, -75)]);
    expect(off.slice(1)).toEqual([0, 0]);
    expect(Math.max(on[1]!, on[2]!)).toBeGreaterThan(0);
    const { w } = arena('wiper');
    dummy(w, 300, 0);
    const turns = new Set<number>();
    for (let i = 0; i < 60 * 8; i++) {
      w.update(DT, STILL);
      for (const b of w.beams) turns.add(Math.sign(b.sweep!));
    }
    expect([...turns].sort()).toEqual([-1, 1]);
  });
});

describe('Sentry Buoys refits', () => {
  it('Repair Dock mends whoever is close, and no faster for two buoys', () => {
    const healed = (buoys: number, away = 0): number => {
      const { w, p } = arena('repairdock');
      p.hp = 10;
      p.stats.regen = 0;
      for (let i = 0; i < buoys; i++) w.sentries.push({ x: away, y: 0, life: 9, max: 9, fireT: 9, angle: 0, owner: 0 });
      run(w, 2);
      return p.hp - 10;
    };
    expect(healed(1)).toBeCloseTo(REFIT.dock.heal * 2, 1);
    expect(healed(2)).toBeCloseTo(healed(1), 5);
    expect(healed(1, REFIT.dock.reach + 40)).toBe(0);
  });

  it("Dead Man's Switch goes off when the battery dies", () => {
    for (const fitted of [true, false]) {
      const { w } = arena('deadman', fitted);
      const e = dummy(w, 340, 0);
      w.players[0]!.build.weapons[0]!.timer = 99;
      w.sentries.push({ x: 300, y: 0, life: 0.1, max: 9, fireT: 9, angle: 0, owner: 0 });
      run(w, 0.2);
      expect(lost(e) > 0).toBe(fitted);
    }
  });
});

describe('Plasma Wake refits', () => {
  it('Afterburner lays a wide hot strip along a dash', () => {
    const { w } = arena('afterburner');
    run(w, 0.5, { mx: 1, my: 0, dash: false });
    const plain = w.patches[w.patches.length - 1]!;
    expect(plain.hot).toBe(false);
    run(w, 0.1, { mx: 1, my: 0, dash: true });
    const strip = w.patches.filter((f) => f.hot);
    expect(strip.length).toBeGreaterThan(2);
    expect(strip[0]!.r / plain.r).toBeCloseTo(REFIT.burner.r, 5);
    expect(strip[0]!.damage / plain.damage).toBeCloseTo(REFIT.burner.damage, 5);
  });

  it('Sticky Floor slows whoever is burning', () => {
    for (const fitted of [true, false]) {
      const { w } = arena('stickyfloor', fitted);
      const e = dummy(w, 60, 0);
      run(w, 0.5, { mx: 1, my: 0, dash: false });
      expect(e.chillT > 0).toBe(fitted);
    }
  });
});

describe('Starfall refits', () => {
  it('The Big One comes with every fourth volley', () => {
    const { w } = arena('bigone');
    dummy(w, 150, 0);
    const plain = WEAPONS.starfall.levels[4]!.area * w.players[0]!.stats.area;
    let volleys = 0;
    let giants = 0;
    const seen = new Set<object>();
    const timer = () => w.players[0]!.build.weapons[0]!.timer;
    for (let i = 0; i < 60 * 60 && giants < 2; i++) {
      const t = timer();
      w.update(DT, STILL);
      if (timer() > t) volleys++;
      for (const s of w.strikes) {
        if (seen.has(s) || s.r < plain * 2) continue;
        seen.add(s);
        giants++;
      }
    }
    expect(giants).toBe(2);
    expect(volleys).toBe(REFIT.bigone.every * 2);
  });

  it('Twinkle, Twinkle calls the next star about half the time, only after a kill', () => {
    const { w, p } = arena('twinkle');
    p.build.weapons = [];
    const star = (x: number) => ({ x, y: 0, r: 40, t: 0.01, fuse: 1, damage: 50, evolved: false, owner: 0, twinkle: true });
    let called = 0;
    const n = 200;
    for (let i = 0; i < n; i++) {
      w.enemies.length = 0;
      w.strikes.length = 0;
      dummy(w, 300, 0, 1);
      dummy(w, 400, 0);
      run(w, DT);
      w.strikes.push(star(300));
      run(w, DT);
      called += w.strikes.length;
    }
    expect(called / n).toBeGreaterThan(0.38);
    expect(called / n).toBeLessThan(0.62);
    w.enemies.length = 0;
    w.strikes.length = 0;
    dummy(w, 400, 0);
    run(w, DT);
    w.strikes.push(star(400));
    run(w, DT);
    expect(w.strikes).toHaveLength(0);
  });
});
