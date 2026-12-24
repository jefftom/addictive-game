import { describe, expect, it } from 'vitest';
import { SHIPS, livesLeft } from '../src/game/content/ships';
import { ULTS } from '../src/game/content/ults';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { ControlInput, Enemy, EnemyKind, GameEvent, ShipId } from '../src/game/types';
import { PAW_BLAST } from '../src/game/ultimates';
import { World } from '../src/game/world';
import { checkAchievements } from '../src/meta/achievements';
import { PAW, PAWS, PawTracker, findPaw, pawsFound, type PawId } from '../src/meta/paws';
import { isShipUnlocked, knownShips, unlockedShips } from '../src/meta/progression';
import { defaultSave, migrate } from '../src/meta/save';

const DT = 1 / 60;
const STILL: ControlInput = { mx: 0, my: 0, dash: false };

/** An empty sky: only what a test puts there. */
function sky(ship: ShipId = 'spark'): World {
  const w = new World(makeRunConfig({ seed: 4, ship }));
  w.director.update = () => {};
  w.signals.update = () => {};
  w.comets.update = () => {};
  w.players[0]!.build.weapons.length = 0;
  return w;
}
function foe(w: World, kind: EnemyKind, x: number, y: number, hp = 10): Enemy {
  const e = w.spawnEnemy(kind, x, y)!;
  e.spawnT = 0;
  e.hp = e.maxHp = hp;
  e.speed = 0;
  return e;
}
/** Plays on, feeding the tracker as the app does. */
function play(w: World, t: PawTracker, seconds: number, input: (at: number) => ControlInput = () => STILL, extra: (tick: number) => GameEvent[] = () => []): PawId[] {
  const got = new Set<PawId>();
  for (let i = 0; i < seconds * 60 && !w.gameOver; i++) {
    w.update(DT, input(i));
    w.events.push(...extra(i));
    for (const id of t.frame(w, DT)) got.add(id);
    w.events.length = 0;
  }
  return [...got];
}
const at = (tick: number, ...evs: GameEvent[]) => (i: number): GameEvent[] => (i === tick ? evs : []);

describe('paw prints', () => {
  it('nine riddles that give nothing away, and a box for finding them all', () => {
    expect(PAWS).toHaveLength(SHIPS.carton.lives!);
    expect(new Set(PAWS.map((p) => p.id)).size).toBe(9);
    const save = defaultSave();
    expect(knownShips(save)).not.toContain('carton');
    for (const [i, p] of PAWS.entries()) {
      expect(isShipUnlocked(save, 'carton')).toBe(false);
      expect(findPaw(save, p.id)).toBe(true);
      expect(findPaw(save, p.id)).toBe(false);
      expect(pawsFound(save)).toBe(i + 1);
      expect(checkAchievements(save, null).map((a) => a.id).includes('ninelives')).toBe(i === 8);
    }
    expect(unlockedShips(save)).toContain('carton');
    expect(knownShips(save)).toContain('carton');
  });

  it('survive a trip through the save, and rubbish does not', () => {
    const save = defaultSave();
    findPaw(save, 'loaf');
    expect(migrate(JSON.parse(JSON.stringify(save))).paws).toEqual(['loaf']);
    expect(migrate({ ...save, paws: ['loaf', 'loaf', 7, null] }).paws).toEqual(['loaf']);
    expect(migrate({ ...save, paws: 'all' }).paws).toEqual([]);
  });

  it('a loaf takes ten seconds without moving, and not at the very start', () => {
    const w = sky();
    const t = new PawTracker();
    expect(play(w, t, PAW.still + 2)).toEqual([]);
    w.time = PAW.stillFrom - 0.1;
    expect(play(w, t, PAW.still - 1)).toEqual([]);
    play(w, t, 1, () => ({ mx: 1, my: 0, dash: false }));
    expect(play(w, t, PAW.still - 1)).toEqual([]);
    expect(play(w, t, 1.5)).toEqual(['loaf']);
  });

  it('a roof counts only while you are under it', () => {
    const w = sky();
    const t = new PawTracker();
    const e = foe(w, 'parasol', 60, 0, 1e6);
    const hold = (x: number): void => { e.x = x; e.y = 0; };
    const under = (s: number, x: number): PawId[] => play(w, t, s, () => { hold(x); return STILL; });
    expect(under(PAW.roof - 0.5, 60)).toEqual([]);
    expect(under(0.2, 900)).toEqual([]);
    expect(under(PAW.roof - 0.5, 60)).toEqual([]);
    expect(under(1, 60)).toEqual(['roof']);
  });

  it('whiskers, the shelf, the yarn and the fish', () => {
    const shave: GameEvent = { t: 'shave', x: 0, y: 0, pid: 0 };
    const w = sky();
    const slow = (i: number): GameEvent[] => (i % 100 === 0 ? [shave] : []);
    expect(play(w, new PawTracker(), 12, undefined, slow)).toEqual([]);
    expect(play(w, new PawTracker(), 2, undefined, (i) => (i % 40 === 0 ? [shave] : []))).toEqual(['whisker']);

    const kill = { t: 'kill', kind: 'drifter' } as GameEvent;
    const crowd = (n: number): GameEvent[] => Array.from({ length: n }, () => kill);
    const bomb: GameEvent = { t: 'bomb', x: 0, y: 0 };
    expect(play(w, new PawTracker(), 1, undefined, at(3, ...crowd(PAW.shelf)))).toEqual([]);
    expect(play(w, new PawTracker(), 1, undefined, at(3, ...crowd(PAW.shelf - 1), bomb))).toEqual([]);
    expect(play(w, new PawTracker(), 1, undefined, at(3, ...crowd(PAW.shelf), bomb))).toEqual(['shelf']);

    const bat = (n: number): GameEvent => ({ t: 'cometend', x: 0, y: 0, kills: 0, n, pid: 0 });
    expect(play(w, new PawTracker(), 1, undefined, at(3, bat(PAW.yarn - 1)))).toEqual([]);
    expect(play(w, new PawTracker(), 1, undefined, at(3, bat(PAW.yarn)))).toEqual(['yarn']);
    expect(play(w, new PawTracker(), 1, undefined, at(3, { t: 'signalend', id: 'courier', ok: true, x: 0, y: 0 }))).toEqual([]);
    expect(play(w, new PawTracker(), 1, undefined, at(3, { t: 'signalend', id: 'courier', ok: false, x: 0, y: 0 }))).toEqual(['fish']);
  });

  it('dignity is the first captain, without one dash', () => {
    const boss: GameEvent = { t: 'bossdead', x: 0, y: 0, name: 'The Warden' };
    expect(play(sky(), new PawTracker(), 1, undefined, at(20, boss))).toEqual(['dignity']);
    expect(play(sky(), new PawTracker(), 1, (i) => ({ mx: 1, my: 0, dash: i === 3 }), at(20, boss))).toEqual([]);
    const t = new PawTracker();
    const w = sky();
    play(w, t, 1, (i) => ({ mx: 1, my: 0, dash: i === 3 }), at(20, boss));
    expect(play(w, t, 1, undefined, at(20, boss))).toEqual([]);
  });

  it('nothing is left behind in a Trial', () => {
    const w = new World(makeTrialConfig('glass'));
    expect(play(w, new PawTracker(), 1, undefined, at(3, { t: 'signalend', id: 'courier', ok: false, x: 0, y: 0 }))).toEqual([]);
  });
});

describe('the Cardboard Box', () => {
  it('has nine lives on a quarter of a hull, whatever the hull is made of', () => {
    const w = sky('carton');
    const p = w.players[0]!;
    expect(p.stats.maxHp).toBe(25);
    const plated = new World(makeRunConfig({ seed: 4, ship: 'carton', workshop: { hull: 5 } })).players[0]!.stats.maxHp;
    const spark = new World(makeRunConfig({ seed: 4, ship: 'spark', workshop: { hull: 5 } })).players[0]!.stats.maxHp;
    expect(plated).toBe(Math.round(spark / 4));
    for (let left = 9; left >= 1; left--) {
      expect(livesLeft(p)).toBe(left);
      expect(p.hp).toBe(p.stats.maxHp);
      expect(w.gameOver).toBe(false);
      p.invuln = 0;
      w.hurtPlayer(999, p.x + 5, p.y, 0);
    }
    expect(p.hp).toBeLessThanOrEqual(0);
  });

  it('the Red Dot draws the swarm to itself, leaves captains alone, and the paw lands on the dot', () => {
    const w = sky('carton');
    const p = w.players[0]!;
    const foes = Array.from({ length: 12 }, (_, i) => foe(w, 'drifter', 350 + (i % 4) * 30, -260 + i * 40, 30));
    const boss = foe(w, 'warden', 500, 300, 1e6);
    const free = sky('carton');
    const other = foe(free, 'warden', 500, 300, 1e6);
    p.ultCharge = 1;
    const evs: GameEvent[] = [];
    for (let i = 0; i < (ULTS.reddot.duration + 0.2) * 60; i++) {
      w.update(DT, { ...STILL, ult: i === 0 });
      free.update(DT, STILL);
      if (i === 150) for (const e of foes) if (!e.dead) expect(Math.hypot(e.x - p.dotX, e.y - p.dotY)).toBeLessThan(160);
      evs.push(...w.events);
      w.events.length = 0;
    }
    const end = evs.find((e) => e.t === 'ultend')!;
    expect(end).toMatchObject({ id: 'reddot', x: p.dotX, y: p.dotY });
    expect(foes.every((e) => e.dead)).toBe(true);
    // The Warden is only ever moved by its own two feet, or by being hit.
    expect(Math.hypot(boss.x - other.x, boss.y - other.y)).toBeLessThan(PAW_BLAST);
    expect(boss.dead).toBe(false);
  });
});
