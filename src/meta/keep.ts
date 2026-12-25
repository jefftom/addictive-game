import { Replay, RunLog } from '../game/replay';
import type { ShipId } from '../game/types';
import type { World } from '../game/world';
import { platform } from '../platform/platform';
import type { SaveStorage } from '../platform/storage';
import type { Ending } from '../story/memory';
import { MomentTape } from './moments';
import { PawTracker } from './paws';
import type { RunResult } from './result';
import { RunTape } from './runcard';
import { FINISHED } from './save';
import { seatKey } from './seat';

/**
 * A solo run that was left before it was over, because its captain chose "Finish later" or the phone closed the
 * page. It is kept on this device as its recording, next to the save, and flown again out of sight to carry on
 * from the very same moment. One that nobody comes back to is booked as it stood, so nothing is ever lost.
 */
export const KEEP_KEY = 'shardstorm.run';
/** Seconds into a run from which there is something worth keeping. */
export const KEEP_FROM = 20;
/** Seconds between two copies made at a pick, for a device that goes down without a word. */
export const KEEP_EVERY = 15;
/** Characters a run may take, so that it never crowds out the save. Ten minutes on a thumb are a fifth of it. */
const HEAVIEST = 1_200_000;

export interface KeptRun {
  /** Which run it is, so that two tabs never take each other's for their own. Missing in older ones. */
  id?: string;
  /** Whose it is (captain.id). Nobody else in the same chair carries on with it. */
  by?: string;
  /** The packed recording (game/replay.ts). */
  log: string;
  /** For the title screen. */
  at: { time: number; level: number; score: number; ship: ShipId };
  /** The date of the Daily it is, and the code of the dare. */
  daily: string | null;
  dare: string | null;
  /** The evolution pinned in the upgrade guide. */
  goal: string | null;
  /** What it was worth when it was left, and what the crew will have to say about it. */
  result: RunResult;
  ending: Ending;
  /** The ship was lost and only the results were still to come, or it got too long. Nothing to carry on, just a run to book. */
  over?: true;
}

const store = (): SaveStorage => platform().storage;

/** False when it cannot be carried on later. */
export function keepRun(run: KeptRun, at: SaveStorage = store()): boolean {
  const text = JSON.stringify(run), whole = text.length <= HEAVIEST;
  // One too long to be flown again still counts, and as it stands now rather than at the last copy that fitted.
  at.setItem(seatKey(KEEP_KEY), whole ? text : JSON.stringify({ ...run, log: '', over: true } satisfies KeptRun));
  if (at.kept?.(seatKey(KEEP_KEY)) ?? true) return whole;
  // One that would be gone after a restart is no use, and may be in the way of the save.
  at.removeItem(seatKey(KEEP_KEY));
  return false;
}

/** Nobody else may carry on with this run or book it from now on (SaveData.finished). */
export function finishRun(save: { finished: string[] }, id: string | undefined): void {
  if (id) save.finished = [...save.finished.filter((f) => f !== id), id].slice(-FINISHED);
}

export const isFinished = (save: { finished: string[] }, id: string | undefined): boolean => !!id && save.finished.includes(id);

export const dropRun = (at: SaveStorage = store()): void => at.removeItem(seatKey(KEEP_KEY));

export function keptRun(at: SaveStorage = store()): KeptRun | null {
  try {
    const run = JSON.parse(at.getItem(seatKey(KEEP_KEY)) ?? 'null') as KeptRun | null;
    return run && typeof run.log === 'string' && run.at.time > 0 && Array.isArray(run.result.bossesKilled) && run.ending ? run : null;
  } catch {
    return null;
  }
}

/** Puts a kept run back together, a slice per frame, along with everything that watches a run from outside. */
export class Comeback {
  state: 'building' | 'ready' | 'failed' = 'building';
  readonly tape = new RunTape();
  readonly moments = new MomentTape();
  readonly paws = new PawTracker();
  private replay: Replay | null = null;

  /** `watch` sees the world after every tick, with its events. */
  constructor(readonly run: KeptRun, private readonly watch: (w: World) => void = () => {}) {
    try {
      this.replay = new Replay(RunLog.unpack(run.log));
    } catch {
      this.state = 'failed';
    }
  }

  get log(): RunLog {
    return this.replay!.log;
  }

  get world(): World {
    return this.replay!.world;
  }

  /** 0 to 1. */
  get progress(): number {
    return this.replay ? this.replay.tick / this.replay.log.ticks : 0;
  }

  /** Works for about `ms` milliseconds. */
  build(ms: number, now: () => number = () => performance.now()): void {
    const { replay } = this;
    if (this.state !== 'building' || !replay) return;
    const { world: w } = replay;
    try {
      for (const stop = now() + ms; !replay.done && now() < stop; ) {
        for (let i = 0; i < 10 && !replay.done; i++) {
          replay.step();
          this.tape.frame(w);
          this.moments.frame(w, replay.tick);
          this.paws.frame(w, 1 / 60);
          this.watch(w);
          w.events.length = 0;
          w.hitstop = w.slowmoT = 0;
        }
        // A newer version of the game may not play an old recording to the same end.
        if (!replay.ok) break;
      }
      // What the last card set off is still to be seen, so its events stay.
      if (replay.done) replay.settle();
      if (!replay.ok) this.state = 'failed';
      else if (replay.done) this.state = 'ready';
    } catch {
      this.state = 'failed';
    }
  }
}
