import { describe, expect, it } from 'vitest';
import { BOSS_SCHEDULE, ENTRANCE } from '../src/game/content/enemies';
import { makeRunConfig } from '../src/game/runconfig';
import { World } from '../src/game/world';
import { defaultSave } from '../src/meta/save';
import { Entrance, type Arrival } from '../src/render/entrance';
import { headToHead, rememberRun } from '../src/story/memory';

const captain = (over: Partial<Arrival> = {}): Arrival => ({ id: 7, x: 400, y: 0, r: 60, color: '#ff2d55', name: 'THE WARDEN', title: 'Keeper of the First Gate', score: 'FIRST MEETING', bell: false, ...over });

/** Plays an entrance at 60 pictures a second; `held` says how long the sim stands still. */
function play(look: Entrance, seconds: number, held: number = ENTRANCE.hold, landed: Arrival[] = []): Arrival[] {
  for (let t = 0; t < seconds; t += 1 / 60) look.update(1 / 60, t < held, 0, 0, (a) => landed.push(a));
  return landed;
}

describe('a captain comes in', () => {
  it('the sim holds its breath, and its clock with it', () => {
    const w = new World(makeRunConfig({ seed: 3 })), { kind, title } = BOSS_SCHEDULE[0]!;
    w.director.spawnBoss(w, kind, title);
    expect(w.hitstop).toBe(ENTRANCE.hold);
    expect(w.slowmoT).toBe(ENTRANCE.after);
    expect(w.time).toBe(0);
  });

  it('lands once, has its name read, and gives the camera back', () => {
    const look = new Entrance();
    look.add(captain());
    expect(look.hull).toBe(0);
    expect(look.down(7)).toBe(0);
    const landed = play(look, ENTRANCE.look + 0.05);
    expect(landed.map((a) => a.name)).toEqual(['THE WARDEN']);
    expect(look.down(7)).toBe(1);
    expect(look.down(8)).toBeNull();
    expect(look.readable).toBe(true);
    // Leaning over, but not so far that the ship at (0, 0) is out of sight.
    expect(look.x).toBeGreaterThan(200);
    expect(look.x).toBeLessThan(300);
    expect(look.zoom).toBeLessThan(1);
    play(look, 2, ENTRANCE.hold - ENTRANCE.look, landed);
    expect(landed).toHaveLength(1);
    expect([look.x, look.y, look.zoom, look.hull]).toEqual([0, 0, 1, 1]);
    expect(look.showing || look.holding || look.readable).toBe(false);
  });

  it('two at once share the stage; the next one gets its own', () => {
    const look = new Entrance();
    look.add(captain());
    look.add(captain({ id: 8, x: -400, name: 'THE HYDRA' }));
    const landed = play(look, 1);
    expect(landed.map((a) => a.id)).toEqual([7, 8]);
    // Between the two of them, and from no closer: both have to fit.
    expect(look.x).toBeCloseTo(0);
    expect(look.zoom).toBe(1);
    look.add(captain({ id: 9 }));
    expect([look.down(7), look.down(9)]).toEqual([null, 0]);
  });

  it('never keeps a run waiting: once the sim moves, so does the picture', () => {
    const look = new Entrance();
    look.add(captain());
    const landed = play(look, 0.1, 0);
    expect(landed).toHaveLength(1);
    expect(look.holding).toBe(false);
  });

  it('keeps score between you, this run included', () => {
    const save = defaultSave(), w = new World(makeRunConfig({ seed: 3 }));
    expect(headToHead(save, 'hydra', w)).toEqual([0, 0]);
    save.guide.seen['captain:hydra'] = 3;
    rememberRun(save, { beaten: [], lostTo: 'hydra', last: { end: 'lost', to: 'hydra', time: 400 } });
    expect(headToHead(save, 'hydra', w)).toEqual([3, 1]);
    w.runStats.bossesKilled.push('warden', 'hydra');
    expect(headToHead(save, 'hydra', w)).toEqual([4, 1]);
  });
});
