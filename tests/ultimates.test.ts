import { describe, expect, it } from 'vitest';
import { SHIP_ULT, ULTS, ULT_CHARGE } from '../src/game/content/ults';
import { SHIP_IDS } from '../src/game/content/ships';
import { makeRunConfig } from '../src/game/runconfig';
import type { Enemy, ShipId } from '../src/game/types';
import { chargeUlt, ultNeed, ultReady } from '../src/game/ultimates';
import { World } from '../src/game/world';
import { DT } from './helpers';

const IDLE = { mx: 0, my: 0, dash: false };
const FIRE = { ...IDLE, ult: true };

function setup(ship: ShipId, n = 12, dist = 160): World {
  const w = new World(makeRunConfig({ seed: 9, ship }));
  // Only the ultimate acts: no auto-fire, no spawns.
  w.players[0]!.build.weapons.length = 0;
  w.director.update = () => undefined;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    w.spawnEnemy('drifter', Math.cos(a) * dist, Math.sin(a) * dist);
  }
  w.players[0]!.ultCharge = 1;
  return w;
}

function run(w: World, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) w.update(DT, IDLE);
}

/** Fires and steps past the opening hit-stop. */
function fire(w: World): void {
  w.update(DT, FIRE);
}

describe('ultimate charge', () => {
  it('every ship has an ultimate', () => {
    for (const id of SHIP_IDS) expect(ULTS[SHIP_ULT[id]].duration).toBeGreaterThan(0);
  });

  it('fills from kills, announces once, and does not fire before it is full', () => {
    const w = setup('spark', 1);
    const p = w.players[0]!;
    p.ultCharge = 0;
    fire(w);
    expect(p.ultT).toBe(0);
    w.killEnemy(w.enemies[0]!, false, 0);
    expect(p.ultCharge).toBeCloseTo(ULT_CHARGE.kill / ultNeed(w), 5);
    w.events.length = 0;
    chargeUlt(w, p, 1e6);
    chargeUlt(w, p, 1e6);
    expect(p.ultCharge).toBe(1);
    expect(w.events.filter((e) => e.t === 'ultready')).toHaveLength(1);
    expect(ultReady(p)).toBe(true);
  });

  it('costs more later in the run and less per pilot in co-op', () => {
    const w = setup('spark');
    const early = ultNeed(w);
    w.time = 300;
    expect(ultNeed(w)).toBeGreaterThan(early * 3);
    const squad = new World(makeRunConfig({ seed: 9, players: [{ ship: 'spark' }, { ship: 'phantom' }] }));
    expect(ultNeed(squad)).toBeLessThan(early);
  });

  it('spends the meter, counts the use and does not recharge while running', () => {
    const w = setup('spark');
    const p = w.players[0]!;
    fire(w);
    expect(p.ultCharge).toBe(0);
    expect(p.ultT).toBeGreaterThan(0);
    expect(w.runStats.ults).toBe(1);
    chargeUlt(w, p, 1e6);
    expect(p.ultCharge).toBe(0);
  });
});

describe('ultimate effects', () => {
  it('Grand Finale sprays bolts and clears the ring', () => {
    const w = setup('spark');
    fire(w);
    run(w, 3.6);
    expect(w.runStats.kills).toBeGreaterThanOrEqual(10);
    expect(w.players[0]!.ultT).toBeLessThanOrEqual(0);
  });

  it('Irresistible Force is invulnerable, faster, and shatters what it touches', () => {
    const w = setup('vanguard', 12, 50);
    const p = w.players[0]!;
    const before = w.moveSpeed(p);
    fire(w);
    expect(w.moveSpeed(p)).toBeGreaterThan(before * 1.4);
    run(w, 2);
    expect(w.isPlayerInvulnerable(0)).toBe(true);
    expect(p.hp).toBe(p.stats.maxHp);
    expect(w.runStats.kills).toBeGreaterThanOrEqual(10);
  });

  it('And Another Thing strikes enemies at range', () => {
    const w = setup('tempest', 12, 300);
    fire(w);
    run(w, 3);
    expect(w.runStats.kills).toBeGreaterThanOrEqual(6);
  });

  it('Group Hug gathers the crowd, then detonates and repairs', () => {
    const w = setup('bastion', 12, 330);
    const p = w.players[0]!;
    p.hp = 10;
    fire(w);
    run(w, 1);
    for (const e of w.enemies) expect(Math.hypot(e.x - p.x, e.y - p.y)).toBeLessThan(200);
    run(w, 0.8);
    expect(w.runStats.kills).toBe(12);
    expect(p.hp).toBeGreaterThan(10);
  });

  it('Time Out holds every enemy and bullet still, then lets go', () => {
    const w = setup('phantom', 6, 400);
    fire(w);
    run(w, 0.3);
    const at = w.enemies.map((e) => [e.x, e.y]);
    w.fireBullet(200, 0, Math.PI, 100, 5);
    run(w, 2);
    w.enemies.forEach((e, i) => {
      expect(e.x).toBeCloseTo(at[i]![0]!, 6);
      expect(e.y).toBeCloseTo(at[i]![1]!, 6);
    });
    expect(w.bullets[0]!.x).toBeCloseTo(200, 6);
    run(w, 3);
    expect(w.freezeT).toBe(0);
    expect(w.enemies.some((e, i) => Math.abs(e.x - at[i]![0]!) > 1)).toBe(true);
  });

  it('hits bosses for a reduced share', () => {
    const hit = (boss: boolean): number => {
      const w = setup('bastion', 1, 120);
      const e = w.enemies[0]! as Enemy;
      e.boss = boss;
      e.hp = e.maxHp = 1e6;
      w.players[0]!.stats.crit = 0;
      fire(w);
      run(w, 1.6);
      return 1e6 - e.hp;
    };
    expect(hit(true)).toBeLessThan(hit(false) * 0.6);
    expect(hit(true)).toBeGreaterThan(0);
  });
});

describe('co-op ultimates', () => {
  it('belong to the pilot who fired, and end if that pilot goes down', () => {
    const w = new World(makeRunConfig({ seed: 9, players: [{ ship: 'spark' }, { ship: 'vanguard' }] }));
    w.players[1]!.ultCharge = 1;
    w.update(DT, [IDLE, FIRE]);
    expect(w.players[0]!.ultT).toBe(0);
    expect(w.players[1]!.ultT).toBeGreaterThan(0);
    expect(w.players[1]!.run.ults).toBe(1);
    w.players[1]!.downed = true;
    for (let i = 0; i < 12; i++) w.update(DT, [IDLE, IDLE]);
    expect(w.players[1]!.ultT).toBe(0);
  });
});
