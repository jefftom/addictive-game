import { describe, expect, it } from 'vitest';
import { Haptics, pulseOf, type Outlet, type Pulse } from '../src/core/haptics';
import type { GameEvent } from '../src/game/types';
import { defaultSave, migrate } from '../src/meta/save';

const at = { x: 0, y: 0 };
const dash = (pid = 0): GameEvent => ({ t: 'dash', ...at, dx: 1, dy: 0, pid });
const hurt = (pid = 0): GameEvent => ({ t: 'hurt', dmg: 5, ...at, pid });

function rig(outlets: Outlet[]) {
  const sent: { to: Outlet; q: Pulse }[] = [];
  const clock = { t: 0 };
  const h = new Haptics((pid) => outlets[pid] ?? null, (to, q) => sent.push({ to, q }), () => clock.t);
  return { h, sent, clock };
}

describe('vibration', () => {
  it('only the pilot it happened to feels it, on whatever they hold', () => {
    const { h, sent } = rig([null, 2, 0]);
    h.consume([hurt(0), hurt(1)], 3);
    expect(sent.map((s) => s.to)).toEqual([2]);
    h.consume([{ t: 'bossdead', ...at, name: 'x' }], 3);
    expect(sent.slice(1).map((s) => s.to)).toEqual([2, 0]);
  });

  it('plays the strongest of a frame, and nothing weaker over it', () => {
    const { h, sent, clock } = rig([0]);
    h.consume([dash(), hurt(), { t: 'shave', ...at, pid: 0 }], 1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.q).toEqual(pulseOf(hurt())!.pulse);
    clock.t = 60;
    h.consume([dash()], 1);
    expect(sent).toHaveLength(1);
    h.consume([{ t: 'ult', id: 'finale', ...at, pid: 0 }], 1);
    expect(sent).toHaveLength(2);
    clock.t = 1000;
    h.consume([dash()], 1);
    expect(sent).toHaveLength(3);
  });

  it('never runs into a steady buzz', () => {
    const { h, sent, clock } = rig([0]);
    let on = 0;
    for (; clock.t < 3000; clock.t += 1000 / 60) h.consume([dash(), { t: 'shave', ...at, pid: 0 }], 1);
    for (const s of sent) on += s.q.ms;
    expect(on / 3000).toBeLessThan(0.3);
  });

  it('a phone skips what it could only overdo, and the slider scales or silences the rest', () => {
    const { h, sent, clock } = rig(['phone']);
    h.consume([{ t: 'shave', ...at, pid: 0 }], 1);
    expect(sent).toEqual([]);
    h.level = 0.5;
    h.consume([hurt()], 1);
    expect(sent[0]!.q.deep).toBeCloseTo(pulseOf(hurt())!.pulse.deep / 2);
    clock.t = 5000;
    h.level = 0;
    h.consume([hurt()], 1);
    expect(sent).toHaveLength(1);
  });

  it('the everyday noise of a run is not felt at all', () => {
    const quiet: GameEvent[] = [{ t: 'explode', ...at, r: 50, color: '#fff' }, { t: 'cometkill', ...at, n: 3 }, { t: 'pickup', kind: 'xp', value: 1, pid: 0 }, { t: 'beat', ...at, accent: false }];
    expect(quiet.map(pulseOf)).toEqual([null, null, null, null]);
  });

  it('old saves: on, unless the screen shake was already off', () => {
    const old = (shake: number): unknown => {
      const s = JSON.parse(JSON.stringify(defaultSave())) as { settings: Record<string, unknown> };
      delete s.settings.vibration;
      s.settings.shake = shake;
      return s;
    };
    expect(migrate(old(0.6) as never).settings.vibration).toBe(1);
    expect(migrate(old(0) as never).settings.vibration).toBe(0);
    const kept = JSON.parse(JSON.stringify(defaultSave()));
    kept.settings.vibration = 0.3;
    expect(migrate(kept).settings.vibration).toBe(0.3);
  });
});
