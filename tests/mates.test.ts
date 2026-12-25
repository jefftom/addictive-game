import { describe, expect, it } from 'vitest';
import { applyOffer } from '../src/game/upgrades';
import { botInput, botResolvePending } from '../src/game/bot';
import { MATE, MATES, MATE_IDS, MAX_STARS, POD } from '../src/game/content/mates';
import { SIGNALS, SIGNAL_IDS } from '../src/game/content/signals';
import { TRIAL_IDS } from '../src/game/content/trials';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { Enemy, MateConfig, MateId } from '../src/game/types';
import { World } from '../src/game/world';
import { Rng } from '../src/core/rng';
import { checkAchievements } from '../src/meta/achievements';
import { GUIDE, guideFinds } from '../src/meta/guide';
import { BOND, applyMates, mateAboard, mateStars, nextStar, normalizeMates, setMate, strandedMate } from '../src/meta/mates';
import { applyRun } from '../src/meta/progression';
import { resultFromWorld } from '../src/meta/result';
import { defaultSave, migrate } from '../src/meta/save';
import { StoryDirector } from '../src/story/director';
import { MATE_STORY } from '../src/story/mates';
import { STORY } from '../src/story/script';

const DT = 1 / 60;
const IDLE = { mx: 0, my: 0, dash: false, ult: false };

/** An empty sky with the given wingmate aboard. */
function world(mate: MateConfig | null, opts: { rescue?: MateConfig | null; players?: number } = {}): World {
  const w = new World(makeRunConfig({
    seed: 7, mate, rescue: opts.rescue ?? null,
    players: opts.players ? Array.from({ length: opts.players }, () => ({ ship: 'spark' as const })) : undefined,
  }));
  w.director.update = () => {};
  w.addWeapon = () => {};
  for (const p of w.players) p.build.weapons = [];
  return w;
}

const mate = (id: MateId, stars = 1): MateConfig => ({ id, stars });

function step(w: World, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.update(DT, IDLE);
    each?.();
    w.events.length = 0;
  }
}

function put(w: World, x: number, y: number, hp = 1e6): Enemy {
  const e = w.spawnEnemy('drifter', x, y)!;
  e.spawnT = 0;
  e.hp = e.maxHp = hp;
  e.speed = 0;
  return e;
}

describe('the wingmates', () => {
  it('each get better with every star', () => {
    expect(MATE_IDS).toHaveLength(8);
    for (const id of MATE_IDS) {
      const every = MATE[id].every;
      expect(every).toHaveLength(MAX_STARS);
      const better = id === 'kevin' ? MATE.kevin.bonus.map((b) => -b) : every;
      for (let i = 1; i < MAX_STARS; i++) expect(better[i]!, id).toBeLessThan(better[i - 1]!);
    }
  });

  it('keep close to their pilot', () => {
    const w = world(mate('nana'));
    const p = w.players[0]!;
    for (let i = 0; i < 240; i++) w.update(DT, { ...IDLE, mx: 1 });
    expect(p.x).toBeGreaterThan(300);
    expect(Math.hypot(w.mates[0]!.x - p.x, w.mates[0]!.y - p.y)).toBeLessThan(130);
  });

  it('Crumb brings home what lies out of reach, and what lies next to it', () => {
    const w = world(mate('crumb'));
    w.dropPickup('heart', 420, 0, 5);
    w.dropPickup('core', 460, 20, 1);
    w.dropPickup('core', 420, 900, 1);
    step(w, MATE.crumb.every[0] + 2.5);
    expect(w.runStats.coresCollected).toBe(1);
    expect(w.pickups.filter((pk) => !pk.dead)).toHaveLength(1);
  });

  it('Pip shoots, and is credited to the pilot', () => {
    const w = world(mate('pip'));
    const e = put(w, 200, 0);
    step(w, 4);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(w.players[0]!.run.damage).toBeGreaterThan(0);
  });

  it('Dot only patches a badly dented hull', () => {
    const w = world(mate('dot'));
    const p = w.players[0]!;
    p.hp = p.stats.maxHp * 0.9;
    const start = p.hp;
    step(w, MATE.dot.every[0] + 1);
    expect(p.hp).toBeCloseTo(start, 5);
    p.hp = p.stats.maxHp * 0.3;
    const low = p.hp;
    step(w, 0.1);
    expect(p.hp).toBeCloseTo(low + MATE.dot.heal[0], 5);
  });

  it('Big Marge pushes a crowd away without hurting anyone', () => {
    const w = world(mate('marge'));
    const crowd = Array.from({ length: 6 }, (_, i) => put(w, Math.cos(i) * 90, Math.sin(i) * 90));
    w.players[0]!.invuln = 99;
    step(w, MATE.marge.every[0] + 0.6);
    for (const e of crowd) {
      expect(Math.hypot(e.x, e.y)).toBeGreaterThan(105);
      expect(e.hp).toBe(e.maxHp);
    }
  });

  it('Nana Purl catches one shot, then needs a moment', () => {
    const w = world(mate('nana'));
    const p = w.players[0]!;
    step(w, MATE.nana.every[0] + 0.1);
    const shot = () => w.bullets.push({ x: 120, y: 0, vx: -300, vy: 0, r: 5, damage: 10, life: 3, grazed: false, shaved: false, dead: false });
    shot();
    step(w, 1);
    expect(p.hp).toBe(p.stats.maxHp);
    shot();
    step(w, 1);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
  });

  it('Old Moss digs up cores', () => {
    const w = world(mate('moss'));
    step(w, MATE.moss.every[0] + 2);
    expect(w.runStats.coresCollected).toBe(MATE.moss.cores);
  });

  it('DJ Halflight saves the combo once, then has to change the record', () => {
    const w = world(mate('deejay'));
    step(w, MATE.deejay.every[0] + 0.1);
    let breaks = 0;
    w.addCombo(30);
    step(w, w.comboWindow() * 1.5, () => { breaks += w.events.filter((e) => e.t === 'combobreak').length; });
    expect(breaks).toBe(0);
    expect(w.combo).toBe(30);
    step(w, w.comboWindow(), () => { breaks += w.events.filter((e) => e.t === 'combobreak').length; });
    expect(breaks).toBe(1);
  });

  it('Kevin points at the toughest alien, which everyone then hits harder', () => {
    const w = world(mate('kevin', 3));
    const small = put(w, 200, 0, 1000);
    const big = put(w, -200, 0, 5000);
    step(w, MATE.kevin.every[2] + 0.1);
    expect(w.mates[0]!.targetId).toBe(big.id);
    w.damageEnemy(small, 100, false, 1, 0, 0);
    w.damageEnemy(big, 100, false, 1, 0, 0);
    expect(small.hp).toBeCloseTo(900, 5);
    expect(big.hp).toBeCloseTo(5000 - 100 * (1 + MATE.kevin.bonus[2]), 5);
  });

  it('stay out of the Daily Run and out of Trials', () => {
    const daily = makeRunConfig({ seed: 1, daily: 'hyper', mate: mate('pip'), rescue: mate('dot') });
    expect([daily.mate, daily.rescue]).toEqual([null, null]);
    for (const id of TRIAL_IDS) {
      const c = makeTrialConfig(id);
      expect([c.mate, c.rescue]).toEqual([null, null]);
    }
  });
});

describe('the stranded pod', () => {
  /** Signals bring company; nobody may die waiting for the pod. */
  function safe(rescue: MateConfig | null, players?: number): World {
    const w = world(null, { rescue, players });
    for (const p of w.players) p.invuln = 1e9;
    // With no captains coming, the channel never goes quiet for one.
    w.nextBoss = () => null;
    return w;
  }

  /** Runs until the pod turns up. */
  function pod(players?: number): World {
    const w = safe(mate('crumb'), players);
    for (let i = 0; i < 60 * 400 && w.signals.active?.id !== 'pod'; i++) {
      if (w.signals.active) w.signals.active.t = 1e9;
      w.update(DT, IDLE);
      w.events.length = 0;
    }
    expect(w.signals.active?.id).toBe('pod');
    return w;
  }

  /** Sends a pilot through the crystal once. */
  function dashThrough(w: World, pid = 0): void {
    const p = w.players[pid]!;
    const s = w.signals.active!;
    p.x = s.x - 90;
    p.y = s.y;
    p.dashCharges = 2;
    p.dashT = 0;
    const input = w.players.map((_, i) => (i === pid ? { ...IDLE, mx: 1, dash: true } : IDLE));
    for (let i = 0; i < 40; i++) w.update(DT, i === 0 ? input : w.players.map((_, j) => (j === pid ? { ...IDLE, mx: 1 } : IDLE)));
  }

  it('is no part of the shuffled bag', () => {
    expect(SIGNAL_IDS).not.toContain('pod');
    expect(SIGNALS.pod.id).toBe('pod');
  });

  it('only turns up when somebody is out there, and not too early', () => {
    const w = pod();
    expect(w.time).toBeGreaterThanOrEqual(POD.from);
    const alone = safe(null);
    const seen = new Set<string>();
    step(alone, 400, () => { if (alone.signals.active) { seen.add(alone.signals.active.id); alone.signals.active.t = 1e9; } });
    expect(seen.has('pod')).toBe(false);
    expect(seen.size).toBeGreaterThan(2);
  });

  it('takes three dashes, one crack each, and then somebody flies along', () => {
    const w = pod();
    const s = w.signals.active!;
    expect(s.goal).toBe(POD.cracks);
    dashThrough(w);
    expect(s.progress).toBe(1);
    // Hanging about inside the crystal does nothing.
    w.players[0]!.x = s.x;
    step(w, 1);
    expect(s.progress).toBe(1);
    dashThrough(w);
    const cores = w.pickups.filter((pk) => pk.kind === 'core').length;
    dashThrough(w);
    expect(w.signals.active).toBeNull();
    expect(w.mates.map((m) => [m.id, m.owner])).toEqual([['crumb', 0]]);
    expect(w.events.filter((e) => e.t === 'mate')).toHaveLength(1);
    expect(w.pickups.filter((pk) => pk.kind === 'core').length + w.runStats.coresCollected).toBeGreaterThan(cores);
    expect(w.runStats.answered).toContain('pod');
  });

  it('asks one more dash for every extra captain, and joins the one who broke it open', () => {
    const w = pod(3);
    expect(w.signals.active!.goal).toBe(POD.cracks + 2);
    for (let i = 0; i < POD.cracks + 2; i++) dashThrough(w, i % 2 === 0 ? 1 : 2);
    expect(w.mates.map((m) => m.owner)).toEqual([1]);
  });

  it('comes round once more if it is missed, and never again after a rescue', () => {
    const w = safe(mate('crumb'));
    let pods = 0;
    let last = '';
    step(w, 800, () => {
      const id = w.signals.active?.id ?? '';
      if (id === 'pod' && last !== 'pod') pods++;
      last = id;
      if (w.signals.active) w.signals.active.t = 1e9;
    });
    expect(pods).toBe(POD.tries);
    expect(w.mates).toHaveLength(0);
  });

  it('is within reach of a fair pilot', () => {
    let saved = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = new World(makeRunConfig({ seed, rank: 4, rescue: mate('crumb') }));
      const rng = new Rng(seed);
      for (let i = 0; i < 60 * 300 && !w.gameOver; i++) {
        w.update(DT, botInput(w, rng, { skill: 0.8 }, 0));
        botResolvePending(w, rng, (o, pid) => applyOffer(w, o, pid));
        w.events.length = 0;
      }
      saved += w.mates.length;
    }
    expect(saved).toBeGreaterThanOrEqual(3);
  }, 60_000);
});

describe('friendship', () => {
  it('starts with the kitten, then whoever is missing, then an old friend', () => {
    const save = defaultSave();
    for (let seed = 0; seed < 5; seed++) expect(strandedMate(save, seed)).toEqual({ id: 'crumb', stars: 1 });
    applyMates(save, [{ id: 'crumb', time: 60, rescued: true }]);
    const seen = new Set<MateId>();
    for (let seed = 0; seed < 200; seed++) seen.add(strandedMate(save, seed)!.id);
    expect([...seen].sort()).toEqual(MATE_IDS.filter((id) => id !== 'crumb').sort());
    for (const id of MATE_IDS) save.mates.flown[id] = BOND[1];
    const guests = new Set<MateId>();
    for (let seed = 0; seed < 200; seed++) {
      const g = strandedMate(save, seed)!;
      expect(g.stars).toBe(2);
      guests.add(g.id);
    }
    expect(guests.has(save.mates.aboard!)).toBe(false);
    expect(guests.size).toBe(7);
  });

  it('puts the first one found aboard, and leaves later choices to the pilot', () => {
    const save = defaultSave();
    expect(mateAboard(save)).toBeNull();
    expect(setMate(save, 'pip')).toBe(false);
    const [first] = applyMates(save, [{ id: 'crumb', time: 200, rescued: true }]);
    expect(first).toMatchObject({ first: true, stars: 1, up: 0 });
    expect(mateAboard(save)).toEqual({ id: 'crumb', stars: 1 });
    applyMates(save, [{ id: 'crumb', time: 300, rescued: false }, { id: 'pip', time: 10, rescued: true }]);
    expect(save.mates.aboard).toBe('crumb');
    expect(setMate(save, 'pip')).toBe(true);
    expect(setMate(save, null)).toBe(true);
    applyMates(save, [{ id: 'dot', time: 10, rescued: true }]);
    expect(save.mates.aboard).toBeNull();
  });

  it('grows with the time flown together', () => {
    const save = defaultSave();
    applyMates(save, [{ id: 'dot', time: 0, rescued: true }]);
    expect(nextStar(save, 'dot')).toEqual({ share: 0, left: BOND[1] });
    const [gain] = applyMates(save, [{ id: 'dot', time: BOND[1], rescued: false }]);
    expect(gain).toMatchObject({ first: false, stars: 2, up: 1 });
    applyMates(save, [{ id: 'dot', time: BOND[2], rescued: false }]);
    expect(mateStars(save, 'dot')).toBe(MAX_STARS);
    expect(nextStar(save, 'dot')).toBeNull();
    expect(checkAchievements(save, null).map((a) => a.id)).toContain('bestfriends');
  });

  it('is booked with the run, in the guide too', () => {
    const save = defaultSave();
    const w = world(mate('crumb'));
    step(w, 30);
    w.addMate(mate('kevin'), 0, 0, 0);
    step(w, 10);
    const r = resultFromWorld(w);
    expect(r.mates!.map((m) => [m.id, Math.round(m.time), m.rescued])).toEqual([['crumb', 30 + 10, false], ['kevin', 10, true]]);
    expect(Object.keys(guideFinds(w))).toEqual(expect.arrayContaining(['mate:crumb', 'mate:kevin']));
    const sum = applyRun(save, r, new Rng(1), '2026-01-01');
    expect(sum.mates.map((m) => m.id)).toEqual(['crumb', 'kevin']);
    expect(Math.round(save.mates.flown.kevin!)).toBe(10);
    for (const id of MATE_IDS) {
      expect(GUIDE.some((g) => g.key === `mate:${id}`)).toBe(true);
      save.mates.flown[id] ??= 0;
    }
    expect(checkAchievements(save, null).map((a) => a.id)).toContain('allaboard');
  });

  it('survives old, odd and tampered saves', () => {
    const old = JSON.parse(JSON.stringify(defaultSave()));
    delete old.mates;
    expect(migrate(old).mates).toEqual({ flown: {}, aboard: null });
    expect(normalizeMates({ flown: { crumb: 12, pip: -4, dot: 'x', bob: 9 }, aboard: 'bob' })).toEqual({ flown: { crumb: 12 }, aboard: null });
    expect(normalizeMates({ flown: { crumb: 12 }, aboard: 'crumb' }).aboard).toBe('crumb');
    expect(normalizeMates(null)).toEqual({ flown: {}, aboard: null });
  });
});

describe('what the crew says about them', () => {
  it('has a line for every rescue, short enough for the radio', () => {
    const cast = new Set(STORY.characters.map((c) => c.id));
    for (const id of MATE_IDS) {
      const { hail, again, file } = MATE_STORY[id];
      for (const l of [hail, again]) {
        expect(cast.has(l.speaker), `${id}: ${l.speaker}`).toBe(true);
        expect(l.text.length, l.text).toBeLessThanOrEqual(72);
      }
      expect(new Set(file).size).toBe(MAX_STARS);
      const d = new StoryDirector(new Rng(1));
      d.startRun({ ships: ['spark'], opening: false });
      d.signal({ kind: 'mate', ...hail });
      expect(d.current).toMatchObject({ source: 'mate', text: hail.text });
      expect(MATES[id].text.length).toBeLessThanOrEqual(72);
    }
  });
});
