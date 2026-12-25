import { describe, expect, it } from 'vitest';
import { FUSIONS } from '../src/game/content/fusions';
import { WEAPONS } from '../src/game/content/weapons';
import { makeRunConfig } from '../src/game/runconfig';
import type { WeaponId } from '../src/game/types';
import { UNVEIL } from '../src/game/unveil';
import { applyOffer } from '../src/game/upgrades';
import { World } from '../src/game/world';
import { MomentTape } from '../src/meta/moments';
import { UnveilFx } from '../src/render/unveilfx';

const DT = 1 / 60;

function quiet(cfg: Parameters<typeof makeRunConfig>[0] = { seed: 1 }): World {
  const w = new World(makeRunConfig(cfg));
  w.director.update = () => {};
  w.build.weapons.length = 0;
  return w;
}

const arm = (w: World, id: WeaponId, pid = 0): void => {
  w.addWeapon(id, pid);
  w.players[pid]!.build.weapons.at(-1)!.level = 5;
};

describe('a weapon that becomes something else', () => {
  it('makes room: aliens close by are thrown clear and their shots are gone', () => {
    const w = quiet(), p = w.player;
    arm(w, 'nova');
    const [close, wide, far] = [w.spawnEnemy('drifter', p.x + 80, p.y)!, w.spawnEnemy('drifter', p.x, p.y - 300)!, w.spawnEnemy('drifter', p.x + UNVEIL.reach + 60, p.y)!];
    const captain = w.spawnEnemy('warden', p.x - 200, p.y)!;
    w.fireBullet(p.x + 100, p.y, 0, 10, 5);
    w.fireBullet(p.x + UNVEIL.reach + 100, p.y, 0, 10, 5);
    applyOffer(w, { kind: 'evolve', id: 'nova' });
    expect(w.events).toContainEqual({ t: 'evolve', id: 'nova', pid: 0 });
    expect(close.kx).toBeGreaterThan(300);
    expect(wide.ky).toBeLessThan(-200);
    expect(Math.abs(close.kx)).toBeGreaterThan(Math.abs(wide.ky));
    expect([far.kx, far.ky, captain.kx, captain.ky]).toEqual([0, 0, 0, 0]);
    expect(w.bullets.map((b) => b.dead)).toEqual([true, false]);
    // Nobody is hurt by it.
    expect(close.hp).toBe(close.maxHp);
    // The run holds its breath, and starts again slowly.
    expect(w.hitstop).toBeGreaterThanOrEqual(UNVEIL.hold);
    expect(w.slowmoT).toBeCloseTo(UNVEIL.after, 9);
    const from = close.x;
    for (let i = 0; i < 30; i++) w.update(DT, { mx: 0, my: 0, dash: false });
    expect(close.x - from).toBeGreaterThan(30);
  });

  it('happens for a fusion too, around the captain who made it', () => {
    const w = quiet({ seed: 2, players: [{ ship: 'spark' }, { ship: 'bastion' }] });
    const p = w.players[1]!;
    p.x = 900;
    for (const id of FUSIONS.shoal.needs) arm(w, id, 1);
    for (const x of p.build.weapons) x.refits.push(...(x.id === 'pulse' ? (['tail', 'bank'] as never[]) : (['popper', 'biggame'] as never[])));
    const near = w.spawnEnemy('drifter', p.x + 90, p.y)!, other = w.spawnEnemy('drifter', w.players[0]!.x + 90, w.players[0]!.y)!;
    applyOffer(w, { kind: 'fuse', id: 'shoal' }, 1);
    expect(w.events).toContainEqual({ t: 'fusion', id: 'shoal', pid: 1 });
    expect(near.kx).toBeGreaterThan(300);
    expect(other.kx).toBe(0);
  });

  it('is shown once: the two parts meet when the run starts again', () => {
    const fx = new UnveilFx(), seen: string[] = [];
    fx.evolve('pulse', 0);
    fx.update(UNVEIL.hold * 0.9, (u) => seen.push(u.name));
    expect(seen).toEqual([]);
    for (let i = 0; i < 120; i++) fx.update(DT, (u) => seen.push(`${u.name} (${u.parts.map((p) => p.icon).join('')})`));
    expect(seen).toEqual(['Photon Storm (◆⟳)']);
  });

  it('is one of the highlights: the first of a run', () => {
    const w = quiet(), tape = new MomentTape();
    const at = (tick: number, id: WeaponId): void => {
      w.events = [{ t: 'evolve', id, pid: 0 }];
      tape.frame(w, tick);
    };
    at(600, 'orbit');
    at(2000, 'nova');
    const reel = tape.reel(5000, null);
    expect(reel).toHaveLength(1);
    expect(reel[0]).toMatchObject({ kind: 'evolve', at: 600, title: WEAPONS.orbit.evolvedName, sub: 'Orbit Blades + Amplifier' });
  });
});
