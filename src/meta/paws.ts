import { domeRadius } from '../game/specialists';
import type { World } from '../game/world';
import type { SaveData } from './save';

/** Nine paw prints, one per life. Each is a riddle about something the game already lets you do. */
export interface PawPrint {
  id: PawId;
  riddle: string;
  /** Shown once it is found, with what it took. */
  title: string;
  did: string;
}

export type PawId = 'lap' | 'fish' | 'loaf' | 'whisker' | 'roof' | 'shelf' | 'yarn' | 'dignity' | 'sun';

/** What each one asks for. */
export const PAW = { pets: 5, still: 10, stillFrom: 60, drift: 26, shaves: 3, shaveTime: 3, roof: 3, shelf: 45, shelfTime: 1.2, yarn: 4, sun: 4 } as const;

export const PAWS: readonly PawPrint[] = [
  { id: 'lap', riddle: 'Somebody on the crew list has never once been petted. Five strokes should do it.', title: 'Finally', did: `Petted Biscuit ${PAW.pets} times` },
  { id: 'fish', riddle: 'Something golden is running away from you. Let it.', title: 'The One That Got Away', did: 'Let a Loot Courier go' },
  { id: 'loaf', riddle: 'The storm is loud and full of corners. Pick a spot. Sit. Ten seconds.', title: 'Loaf', did: `Held still for ${PAW.still} s in the thick of a run` },
  { id: 'whisker', riddle: 'Whiskers are for measuring gaps. Three gaps, three seconds.', title: 'Whiskers', did: `${PAW.shaves} close shaves within ${PAW.shaveTime} s` },
  { id: 'roof', riddle: 'One of them carries an umbrella. There is room underneath for one more.', title: 'Not Your Roof', did: `Sat under a Parasol's dome for ${PAW.roof} s` },
  { id: 'shelf', riddle: 'There is a white thing on the shelf. Wait until the whole family is in the room.', title: 'Gravity Works', did: `Took ${PAW.shelf} with one bomb` },
  { id: 'yarn', riddle: 'Bat the ball of ice. It comes back. Bat it again. And again. And again.', title: 'Ball of Yarn', did: `Hit one comet ${PAW.yarn} times` },
  { id: 'dignity', riddle: 'Meet the keeper of the First Gate, and see them out, without once being in a hurry.', title: 'A Cat Does Not Run', did: 'Beat the first captain without a single dash' },
  { id: 'sun', riddle: 'At the end of the road the light comes down in patches. Lie in four of them.', title: 'The Sunny Spot', did: `Caught lightning ${PAW.sun} times in one run` },
];

export const hasPaw = (save: SaveData, id: PawId): boolean => save.paws.includes(id);
export const pawsFound = (save: SaveData): number => PAWS.filter((p) => hasPaw(save, p.id)).length;

/** Adds a print to the save. False if it was there already. */
export function findPaw(save: SaveData, id: PawId): boolean {
  if (hasPaw(save, id)) return false;
  save.paws.push(id);
  return true;
}

interface Rest {
  x: number;
  y: number;
  since: number;
}

/** Watches a run from outside the simulation for the eight prints that can be left in one. */
export class PawTracker {
  private dashed = false;
  private rest: Rest[] = [];
  private under: number[] = [];
  private shaves: number[][] = [];
  private bombAt = -Infinity;
  private bombed = 0;

  /** Call after every batch of ticks, before the world's events are cleared. Returns what was just earned. */
  frame(w: World, dt: number): PawId[] {
    const got = new Set<PawId>();
    if (w.trial) return [];
    // A bomb goes off among this batch's kills, in either order.
    if (w.events.some((ev) => ev.t === 'bomb')) {
      this.bombAt = w.time;
      this.bombed = 0;
    }
    for (const ev of w.events) {
      switch (ev.t) {
        case 'dash':
          this.dashed = true;
          break;
        case 'bossdead':
          if (!this.dashed) got.add('dignity');
          // Only the first gate counts.
          this.dashed = true;
          break;
        case 'signalend':
          if (ev.id === 'courier' && !ev.ok) got.add('fish');
          break;
        case 'cometend':
          if (ev.n >= PAW.yarn) got.add('yarn');
          break;
        case 'kill':
          if (w.time - this.bombAt <= PAW.shelfTime && ++this.bombed >= PAW.shelf) got.add('shelf');
          break;
        case 'shave': {
          const row = (this.shaves[ev.pid] ??= []);
          row.push(w.time);
          while (row.length > 0 && w.time - row[0]! > PAW.shaveTime) row.shift();
          if (row.length >= PAW.shaves) got.add('whisker');
          break;
        }
      }
    }
    if (w.runStats.weather.thunder >= PAW.sun) got.add('sun');
    for (const p of w.players) {
      const rest = this.rest[p.pid];
      const up = w.isUp(p);
      if (!rest || !up || w.time < PAW.stillFrom || Math.hypot(p.x - rest.x, p.y - rest.y) > PAW.drift) this.rest[p.pid] = { x: p.x, y: p.y, since: w.time };
      else if (w.time - rest.since >= PAW.still) got.add('loaf');
      const roofed = up && w.enemies.some((e) => e.kind === 'parasol' && !e.dead && e.spawnT <= 0 && Math.hypot(e.x - p.x, e.y - p.y) < domeRadius(e));
      this.under[p.pid] = roofed ? (this.under[p.pid] ?? 0) + dt : 0;
      if (this.under[p.pid]! >= PAW.roof) got.add('roof');
    }
    return [...got];
  }
}
