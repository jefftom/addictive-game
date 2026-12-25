import { describe, expect, it } from 'vitest';
import { RunLog } from '../src/game/replay';
import { makeRunConfig } from '../src/game/runconfig';
import type { GameEvent } from '../src/game/types';
import { World } from '../src/game/world';
import { MomentTape, REEL_CLIPS, type Moment } from '../src/meta/moments';
import { PHOTO, Reel, ReelPlayer } from '../src/meta/reel';
import { cover } from '../src/ui/clip';

const S = 60;
const world = (players = 1): World => new World(makeRunConfig({ seed: 3, players: players > 1 ? Array.from({ length: players }, () => ({ ship: 'spark' as const })) : undefined }));

/** Feeds a tape `ticks` ticks of a run in which only the given events happen. */
function tape(ticks: number, at: Record<number, GameEvent[]>, w = world(), each: (tick: number, w: World) => void = () => {}): MomentTape {
  const t = new MomentTape();
  for (let tick = 1; tick <= ticks; tick++) {
    each(tick, w);
    w.events = at[tick] ?? [];
    t.frame(w, tick);
  }
  return t;
}
const kill = { t: 'kill' } as GameEvent;
const kinds = (ms: readonly Moment[]) => ms.map((m) => m.kind);

describe('moments', () => {
  it('finds the biggest burst and names the ultimate behind it', () => {
    const t = tape(9000, {
      2000: Array.from({ length: 20 }, () => kill),
      5000: [{ t: 'ult', id: 'finale', x: 0, y: 0, pid: 0 }],
      5040: Array.from({ length: 30 }, () => kill),
      5080: Array.from({ length: 12 }, () => kill),
    });
    const [m, ...rest] = t.reel(9000, null);
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ kind: 'burst', title: '42 gone in a blink', sub: 'Grand Finale' });
    expect(m!.from).toBeLessThan(5040);
    expect(m!.to).toBeGreaterThan(5080);
    // A quiet run has no burst to show.
    expect(tape(4000, { 900: [kill, kill] }).reel(4000, null)).toEqual([]);
  });

  it('calls it an escape only when the ship flies on', () => {
    const hurt = { t: 'hurt', dmg: 90, x: 0, y: 0, pid: 0 } as GameEvent;
    const low = (tick: number, w: World): void => { if (tick === 1000) w.players[0]!.hp = 4; };
    expect(tape(1000 + 7 * S, { 1000: [hurt] }, world(), low).reel(2000, null)).toMatchObject([{ kind: 'escape', at: 1000, title: '4 hull left' }]);
    expect(tape(1000 + 3 * S, { 1000: [hurt] }, world(), low).reel(1180, 'Lethal hit')).toMatchObject([{ kind: 'end', to: 1180, sub: 'Lethal hit' }]);
  });

  it('counts near misses only while the row lasts, and shows a rescue in a squad', () => {
    const shave = { t: 'shave', x: 0, y: 0, pid: 0 } as GameEvent;
    const at: Record<number, GameEvent[]> = {};
    for (let i = 0; i < 5; i++) at[500 + i * 60] = [shave];
    for (let i = 0; i < 6; i++) at[3000 + i * 200] = [shave];
    expect(tape(5000, at).reel(5000, null)).toMatchObject([{ kind: 'shaves', at: 740, title: '5 near misses in a row' }]);
    const back = { t: 'revived', pid: 1, by: 0, x: 0, y: 0 } as GameEvent;
    expect(tape(3000, { 1500: [back] }, world(2)).reel(3000, null)).toMatchObject([{ title: 'P2 back in the fight', sub: 'Pulled out by P1' }]);
  });

  it('shows the first fusion at work, and the fullest Ring of Fire', () => {
    const wire = (id: string) => ({ t: 'fusion', id, pid: 0 }) as GameEvent;
    const loop = (n: number) => ({ t: 'loop', points: [], n, pid: 0 }) as GameEvent;
    const reel = tape(9000, { 2000: [wire('ringoffire')], 4000: [loop(4)], 5000: [loop(17)], 6000: [loop(12)], 7000: [wire('thunderhead')] }).reel(9000, null);
    expect(reel).toMatchObject([
      { kind: 'fusion', at: 2000, title: 'Ring of Fire', sub: 'Orbit Blades + Plasma Wake' },
      { kind: 'loop', at: 5000, title: '17 inside one loop' },
    ]);
    expect(reel[0]!.to - reel[0]!.at).toBeGreaterThanOrEqual(3 * S);
  });

  it('shows the best throw of the wrecking ball from the moment it leaves', () => {
    const thrown = (n: number) => ({ t: 'thrown', x: 0, y: 0, n, pid: 0 }) as GameEvent;
    const reel = tape(9000, { 2000: [thrown(9)], 4000: [thrown(21)], 6000: [thrown(14)] }).reel(9000, null);
    expect(reel).toMatchObject([{ kind: 'throw', title: '21 flattened with one throw', sub: 'Wide Load' }]);
    expect(reel[0]!.from).toBeLessThan(4000 - 1.2 * S);
    expect(reel[0]!.to).toBeGreaterThan(4000);
  });

  it('stays with a captain who had the bell until it has been rung', () => {
    const reel = tape(9000, { 3000: [{ t: 'bossdead', x: 0, y: 0, name: 'The Hydra' }], 3060: [{ t: 'bell', x: 0, y: 0, name: 'The Hydra' }] }).reel(9000, null);
    expect(reel).toMatchObject([{ kind: 'captain', at: 3000, title: 'The bell comes home', sub: 'The Hydra gave it back', who: 'The Hydra' }]);
    expect(reel[0]!.to).toBeGreaterThan(3060 + S);
  });

  it('keeps the best few in order, without overlap, and always the ending', () => {
    const at: Record<number, GameEvent[]> = {};
    for (const [i, name] of ['A', 'B', 'C', 'D', 'E', 'F'].entries()) at[2000 + i * 1000] = [{ t: 'bossdead', x: 0, y: 0, name }];
    at[7100] = Array.from({ length: 40 }, () => kill);
    const reel = tape(9000, at).reel(7200, 'Lethal hit');
    expect(reel).toHaveLength(REEL_CLIPS);
    expect(reel.at(-1)!.kind).toBe('end');
    expect(kinds(reel)).not.toContain('burst');
    for (let i = 1; i < reel.length; i++) expect(reel[i]!.from).toBeGreaterThanOrEqual(reel[i - 1]!.to);
  });
});

/** A ship that sits still for `seconds`, or until it is lost. */
function idle(seconds: number): { w: World; log: RunLog } {
  const cfg = makeRunConfig({ seed: 3 });
  const w = new World(cfg);
  const log = new RunLog(cfg);
  while (w.time < seconds && !w.gameOver) {
    log.tick(w, { mx: 0, my: 0, dash: false });
    w.events.length = 0;
  }
  log.close(w);
  return { w, log };
}
const moment = (from: number, at: number, to: number, kind: Moment['kind'] = 'burst'): Moment => ({ kind, from, at, to, title: '', sub: '' });

describe('reel', () => {
  it('is put together in slices and plays every moment from its start, as often as asked', () => {
    const { log } = idle(20);
    const reel = new Reel(log, [moment(200, 300, 380), moment(log.ticks - 200, log.ticks, log.ticks, 'end')]);
    let t = 0;
    let slices = 0;
    // A clock that gives every slice two rounds of work.
    while (reel.state === 'building' && slices++ < 1000) reel.build(2, () => t++);
    expect(reel.state).toBe('ready');
    expect(slices).toBeGreaterThan(10);

    const p = new ReelPlayer(reel);
    const flown: number[] = [];
    for (let round = 0; round < 2; round++) {
      expect(p.cut(0)).toBe(true);
      expect(p.time).toBeCloseTo(200 / 60);
      let sim = 0;
      let frames = 0;
      for (; !p.over && frames < 2000; frames++) sim += p.frame(1 / 60);
      flown.push(p.world.players[0]!.hp, p.world.enemies.length, p.world.score);
      expect(sim).toBeCloseTo(3, 1);
      // The beat is in slow motion, so it takes longer than it lasted.
      expect(frames).toBeGreaterThan(200);
    }
    expect(flown.slice(3)).toEqual(flown.slice(0, 3));
    expect(p.cut(1)).toBe(true);
    for (let i = 0; i < 2000 && !p.over; i++) p.frame(1 / 60);
    expect(p.over).toBe(true);
    expect(p.cut(2)).toBe(false);
  });

  it('with the camera out, starts shortly before the beat, crawls past it and ends soon after', () => {
    const { log } = idle(20);
    const reel = new Reel(log, [moment(200, 600, 900)]);
    reel.build(1e9, () => 0);
    const p = new ReelPlayer(reel, true);
    p.cut(0);
    expect(p.time).toBeCloseTo((600 - PHOTO.lead * 60) / 60, 1);
    let frames = 0, ripe = 0;
    for (; !p.over && frames < 2000; frames++) {
      p.frame(1 / 60);
      if (!p.ripe) ripe = frames + 1;
    }
    // Time enough to press, and no more than a few seconds of waiting.
    expect(frames / 60).toBeGreaterThan(3);
    expect(frames / 60).toBeLessThan(6);
    expect(ripe).toBeLessThan(frames);
    expect(p.time).toBeCloseTo((600 + PHOTO.tail * 60) / 60, 1);
  });

  it('shows nothing rather than something that did not happen', () => {
    const { log } = idle(20);
    log.end = 1;
    const reel = new Reel(log, [moment(100, 200, log.ticks)]);
    reel.build(1e9, () => 0);
    expect(reel.state).toBe('failed');
    expect(new Reel(log, []).state).toBe('failed');
  });
});

describe('clip', () => {
  it('fills the video without stretching the picture', () => {
    expect(cover(1920, 1080, 1280, 720)).toEqual({ x: 0, y: 0, w: 1920, h: 1080 });
    const c = cover(1082, 2202, 720, 1280);
    expect(c.w / c.h).toBeCloseTo(720 / 1280);
    expect([c.x, c.w]).toEqual([0, 1082]);
    expect(c.y * 2 + c.h).toBeCloseTo(2202);
  });
});
