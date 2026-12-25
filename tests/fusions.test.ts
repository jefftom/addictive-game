import { describe, expect, it } from 'vitest';
import { FUSION, FUSIONS, FUSION_IDS } from '../src/game/content/fusions';
import { REFITS, REFIT_IDS } from '../src/game/content/refits';
import { WEAPONS, WEAPON_IDS } from '../src/game/content/weapons';
import { availableFusions, fuse, fusionOf, mountsUsed } from '../src/game/fusions';
import { makeRunConfig } from '../src/game/runconfig';
import type { Enemy, FusionId, GameEvent, WeaponId } from '../src/game/types';
import { applyOffer, generateOffers, offerCandidates, offerRarity, offerText, offerTitle, type Offer } from '../src/game/upgrades';
import { World, type PlayerState } from '../src/game/world';
import { ACHIEVEMENTS } from '../src/meta/achievements';
import { GUIDE, guideFinds } from '../src/meta/guide';
import { resultFromWorld } from '../src/meta/result';
import { fusionPartners, fusionPaths } from '../src/ui/evolution';

const DT = 1 / 60;
const STILL = { mx: 0, my: 0, dash: false };

const weapon = (id: WeaponId, done = true) => ({ id, level: 5, evolved: false, refits: done ? REFIT_IDS.filter((r) => REFITS[r].weapon === id) : [], timer: 0, phase: 0 });

/** A quiet arena with both weapons of a pair, fused or not. */
function arena(id: FusionId, fused = true): { w: World; p: PlayerState } {
  const w = new World(makeRunConfig({ seed: 9, rank: 10 }));
  const p = w.players[0]!;
  p.build.weapons = FUSIONS[id].needs.map((n) => weapon(n));
  w.director.update = () => {};
  w.signals.update = () => {};
  p.stats.crit = 0;
  if (fused) expect(fuse(p.build, id)).toBe(true);
  return { w, p };
}

function dummy(w: World, x: number, y: number, hp = 1e7): Enemy {
  const e = w.spawnEnemy('drifter', x, y)!;
  Object.assign(e, { hp, maxHp: hp, speed: 0, damage: 0, spawnT: 0, mass: 1e9 });
  return e;
}

function run(w: World, seconds: number, input: (t: number) => { mx: number; my: number; dash: boolean } = () => STILL): GameEvent[] {
  const seen: GameEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    w.update(DT, input(i * DT));
    seen.push(...w.events);
    w.events.length = 0;
  }
  return seen;
}

const lost = (e: Enemy): number => e.maxHp - e.hp;

describe('fusion table', () => {
  it('pairs different weapons, gives every weapon a partner and has something for a first-day pilot', () => {
    for (const { needs: [a, b] } of Object.values(FUSIONS)) expect(a).not.toBe(b);
    for (const id of WEAPON_IDS) expect(FUSION_IDS.some((f) => FUSIONS[f].needs.includes(id)), id).toBe(true);
    const ranks = FUSION_IDS.map((f) => Math.max(...FUSIONS[f].needs.map((n) => WEAPONS[n].unlockRank)));
    expect(ranks.filter((r) => r === 0).length).toBeGreaterThanOrEqual(2);
    expect(new Set(FUSION_IDS.map((f) => FUSIONS[f].name)).size).toBe(FUSION_IDS.length);
    for (const f of FUSION_IDS) expect(GUIDE.find((g) => g.key === `fusion:${f}`)?.text).toBe(`${FUSIONS[f].text}.`);
  });

  it('says what the numbers say', () => {
    expect(FUSIONS.carousel.text).toContain(`Every ${FUSION.carousel.every} s`);
    expect(FUSION.delivery.every).toBe(3);
    expect(FUSIONS.delivery.text).toContain('Every third volley');
  });
});

describe('fusing', () => {
  it('waits until both weapons are finished', () => {
    const { p } = arena('carousel', false);
    const [orbit, disc] = p.build.weapons;
    expect(availableFusions(p.build)).toEqual(['carousel']);
    disc!.refits.pop();
    expect(availableFusions(p.build)).toEqual([]);
    disc!.refits.push('roundtrip');
    orbit!.level = 4;
    expect(availableFusions(p.build)).toEqual([]);
    expect(fuse(p.build, 'carousel')).toBe(false);
  });

  it('is always on the table when it can be had, frees a mount and keeps both weapons', () => {
    const { w, p } = arena('powergrid', false);
    p.build.weapons = [weapon('arc'), weapon('nova', false), weapon('disc', false), weapon('buoys')];
    expect(offerCandidates(w, false).some((c) => c.offer.kind === 'weapon' && c.offer.isNew)).toBe(false);
    const card = generateOffers(w, 3)[0]!;
    expect(card).toEqual({ kind: 'fuse', id: 'powergrid' });
    expect(offerRarity(card)).toBe('legendary');
    expect(offerTitle(card)).toBe('Power Grid');
    expect(offerText(card)).toContain(FUSIONS.powergrid.text);
    applyOffer(w, card);
    expect(w.events).toContainEqual({ t: 'fusion', id: 'powergrid', pid: 0 });
    // The pair sits side by side from now on.
    expect(p.build.weapons.map((x) => x.id)).toEqual(['arc', 'buoys', 'nova', 'disc']);
    expect(mountsUsed(p.build)).toBe(3);
    const fresh = offerCandidates(w, false).find((c) => c.offer.kind === 'weapon' && c.offer.isNew)!.offer as Offer & { id: WeaponId };
    applyOffer(w, fresh);
    expect(p.build.weapons).toHaveLength(5);
    expect(mountsUsed(p.build)).toBe(4);
    expect(offerCandidates(w, false).some((c) => c.offer.kind === 'weapon' && c.offer.isNew)).toBe(false);
  });

  it('takes a weapon only once', () => {
    const { w, p } = arena('carousel', false);
    p.build.weapons.push(weapon('wake'), weapon('nova'), weapon('arc'));
    expect(availableFusions(p.build)).toEqual(['carousel', 'thunderhead', 'ringoffire']);
    applyOffer(w, { kind: 'fuse', id: 'ringoffire' });
    expect(fusionOf(p.build, 'orbit')).toBe('ringoffire');
    expect(availableFusions(p.build)).toEqual(['thunderhead']);
    applyOffer(w, { kind: 'fuse', id: 'carousel' });
    expect(p.build.fusions).toHaveLength(1);
    applyOffer(w, { kind: 'fuse', id: 'thunderhead' });
    const r = resultFromWorld(w);
    expect(r.fusions).toBe(2);
    expect(guideFinds(w)).toMatchObject({ 'fusion:ringoffire': 1, 'fusion:thunderhead': 1 });
    for (const id of ['bettertogether', 'doubledate']) expect(ACHIEVEMENTS.find((a) => a.id === id)!.check({} as never, r), id).toBe(true);
  });

  it('tells the pilot what is within reach', () => {
    const { p } = arena('lighthouse', false);
    p.build.weapons = [weapon('pulse'), { ...weapon('mines', false), level: 3 }];
    expect(fusionPartners(p.build, 'lance').map((f) => f.def.id)).toEqual(['lighthouse']);
    expect(fusionPartners(p.build, 'seeker').map((f) => f.def.id)).toEqual(['shoal', 'delivery']);
    expect(fusionPartners(p.build, 'pulse')).toEqual([]);
    const mines = fusionPaths(p.build).find((f) => f.def.id === 'delivery')!;
    expect(mines.halves.map((h) => h.needs)).toEqual(['not on board', '2 levels + 2 refits']);
    p.build.weapons.push(weapon('lance'));
    fuse(p.build, 'lighthouse');
    expect(fusionPaths(p.build).find((f) => f.def.id === 'lighthouse')!.fused).toBe(true);
    // The Shoal is out of reach now: the blaster is spoken for.
    expect(fusionPaths(p.build).some((f) => f.def.id === 'shoal')).toBe(false);
  });
});

describe('what the pairs do', () => {
  it('Merry-Go-Round throws a disc from every blade, and they come home', () => {
    const go = (fused: boolean): number => {
      const { w, p } = arena('carousel', fused);
      p.build.weapons.find((x) => x.id === 'disc')!.timer = 99;
      dummy(w, 300, 0);
      run(w, 0.8);
      const n = w.projectiles.filter((x) => x.kind === 'disc').length;
      if (fused) expect(n).toBe(w.blades.length);
      run(w, 2);
      expect(w.projectiles.filter((x) => x.kind === 'disc')).toHaveLength(0);
      return n;
    };
    expect(go(false)).toBe(0);
    expect(go(true)).toBeGreaterThan(5);
  });

  it('Thunderhead reaches enemies beyond the edge of the wave', () => {
    const go = (fused: boolean): number => {
      const { w, p } = arena('thunderhead', fused);
      p.build.weapons.find((x) => x.id === 'arc')!.timer = 99;
      const near = dummy(w, 100, 0);
      const far = dummy(w, 440, 0);
      run(w, 1);
      expect(lost(near)).toBeGreaterThan(0);
      return lost(far);
    };
    expect(go(false)).toBe(0);
    expect(go(true)).toBeGreaterThan(0);
  });

  it('The Shoal turns round for enemies its bolts have passed', () => {
    const go = (fused: boolean): number => {
      const { w, p } = arena('shoal', fused);
      p.build.weapons.find((x) => x.id === 'seeker')!.timer = 99;
      const e = dummy(w, 160, 0);
      run(w, 3);
      return lost(e);
    };
    expect(go(true)).toBeGreaterThan(go(false) * 1.8);
  });

  it('Special Delivery opens a black hole every third volley', () => {
    const { w, p } = arena('delivery');
    p.build.weapons.find((x) => x.id === 'mines')!.timer = 99;
    const e = dummy(w, 200, 0);
    const side = dummy(w, 200, 150);
    side.mass = 1;
    let holes = 0, open = false, drawn = 150;
    for (let i = 0; i < 60 * 8; i++) {
      w.update(DT, STILL);
      const now = w.mines.some((m) => m.giant);
      if (now && !open) holes++;
      open = now;
      drawn = Math.min(drawn, Math.hypot(side.x - e.x, side.y - e.y));
    }
    expect(holes).toBe(2);
    expect(drawn).toBeLessThan(60);
    // Without the fusion nothing of the kind.
    const plain = arena('delivery', false);
    dummy(plain.w, 200, 0);
    run(plain.w, 6);
    expect(plain.w.projectiles.some((x) => x.parcel)).toBe(false);
  });

  it('Lighthouse keeps one beam lit and swings it to where the ship is heading', () => {
    const { w, p } = arena('lighthouse');
    for (const x of p.build.weapons) x.timer = 99;
    const ahead = dummy(w, 0, 420);
    run(w, 0.5, () => ({ mx: 1, my: 0, dash: false }));
    expect(w.beams.filter((b) => b.lamp !== undefined)).toHaveLength(1);
    expect(w.beams[0]!.angle).toBeCloseTo(0, 1);
    const before = lost(ahead);
    p.x = p.y = 0;
    run(w, 1, () => ({ mx: 0, my: 1, dash: false }));
    expect(w.beams[0]!.angle).toBeCloseTo(Math.PI / 2, 1);
    expect(lost(ahead)).toBeGreaterThan(before);
    // It goes out with the ship.
    p.build.fusions = [];
    run(w, 1);
    expect(w.beams).toHaveLength(0);
  });

  it('Power Grid carries lightning on from every buoy', () => {
    const go = (fused: boolean): number => {
      const { w, p } = arena('powergrid', fused);
      p.build.weapons.find((x) => x.id === 'buoys')!.timer = 99;
      // Its own guns stay cold, so only lightning can reach the far one.
      w.sentries.push({ x: 600, y: 0, life: 9, max: 9, fireT: 99, angle: 0, owner: 0 });
      dummy(w, 80, 0);
      const far = dummy(w, 900, 0);
      run(w, 1);
      return lost(far);
    };
    expect(go(false)).toBe(0);
    expect(go(true)).toBeGreaterThan(0);
  });

  it('Ring of Fire burns whoever is inside a loop, once, and nobody outside it', () => {
    const go = (fused: boolean, turns: number): { inside: number; outside: number; loops: Extract<GameEvent, { t: 'loop' }>[] } => {
      const { w, p } = arena('ringoffire', fused);
      p.build.weapons.find((x) => x.id === 'orbit')!.level = 5;
      p.build.weapons = p.build.weapons.filter((x) => x.id === 'wake');
      const middle = { x: 0, y: 120 };
      const e = dummy(w, middle.x, middle.y);
      const o = dummy(w, 600, 0);
      const speed = Math.hypot(...(() => { run(w, 0.5, () => ({ mx: 1, my: 0, dash: false })); return [p.vx, p.vy] as const; })());
      p.x = p.y = 0;
      w.patches.length = 0;
      const seen = run(w, (turns * Math.PI * 2 * 120) / speed, (t) => ({ mx: Math.cos((t * speed) / 120), my: Math.sin((t * speed) / 120), dash: false }));
      return { inside: lost(e), outside: lost(o), loops: seen.filter((x) => x.t === 'loop') };
    };
    const once = go(true, 1.1);
    expect(once.loops).toHaveLength(1);
    expect(once.loops[0]!.n).toBe(1);
    expect(once.inside).toBeGreaterThan(WEAPONS.wake.levels[4]!.damage * 20);
    expect(once.outside).toBe(0);
    expect(go(true, 0.8).loops).toHaveLength(0);
    // The trail is used up: a second loop takes a second lap.
    expect(go(true, 1.6).loops).toHaveLength(1);
    expect(go(true, 2.3).loops).toHaveLength(2);
    expect(go(false, 1.1).inside).toBe(0);
  });

  it('Grand Finale brings stars down along the edge of the wave', () => {
    const { w, p } = arena('finale');
    p.build.weapons.find((x) => x.id === 'starfall')!.timer = 99;
    dummy(w, 60, 0);
    run(w, 0.45);
    const r = WEAPONS.nova.levels[4]!.area * p.stats.area;
    expect(w.strikes).toHaveLength(FUSION.finale.stars + p.stats.amount * 2);
    for (const s of w.strikes) expect(Math.hypot(s.x - p.x, s.y - p.y)).toBeCloseTo(r, 0);
  });
});
