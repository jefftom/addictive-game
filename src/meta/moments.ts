import { STRIKE } from '../game/content/comets';
import { FUSIONS } from '../game/content/fusions';
import { FLASHOVER } from '../game/content/weather';
import { SHIPS } from '../game/content/ships';
import { TAG, ULTS } from '../game/content/ults';
import { DAWN } from '../game/dawn';
import { PASSIVES } from '../game/content/passives';
import { WEAPONS } from '../game/content/weapons';
import type { FusionId, WeaponId } from '../game/types';
import type { World } from '../game/world';
import { rowClock } from './row';
import { pilotName } from './names';

/** A stretch of a run worth watching again. Times are in ticks, as in the run's recording. */
export interface Moment {
  kind: 'burst' | 'captain' | 'escape' | 'shaves' | 'comet' | 'flash' | 'evolve' | 'fusion' | 'loop' | 'tag' | 'throw' | 'back' | 'catch' | 'won' | 'end';
  from: number;
  /** The beat it is all about: played in slow motion. */
  at: number;
  to: number;
  title: string;
  sub: string;
  /** The enemy captain in it. */
  who?: string;
  /** Where in the arena it happened, when that is not where the ship was. */
  spot?: { x: number; y: number };
}

const SECOND = 60;
/** Clips in a reel, the ending included. */
export const REEL_CLIPS = 5;
/** Kills are counted over this long for the biggest burst. */
const BURST = 1.5 * SECOND;
const MIN_BURST = 15;
/** An escape is only one if the ship is still flying this much later. */
const ESCAPED = 6 * SECOND;
const LOW_HULL = 0.2;
const SHAVE_GAP = 1.6 * SECOND;
const MIN_SHAVES = 4;
/** Aliens in one Ring of Fire. */
const MIN_LOOP = 10;
/** Aliens under one throw of the wrecking ball. */
const MIN_THROW = 12;
/** Aliens on one rope. */
const MIN_ROPE = 15;

interface Scored extends Moment {
  score: number;
}

const clip = (kind: Moment['kind'], at: number, title: string, sub: string, score: number, before = 3, after = 1.6): Scored => ({ kind, from: Math.max(0, at - before * SECOND), at, to: at + after * SECOND, title, sub, score });

/** Watches a run from outside the simulation and remembers its best moments. */
export class MomentTape {
  private found: Scored[] = [];
  private kills: { at: number; n: number }[] = [];
  private recent = 0;
  private best = 0;
  private burst: Scored | null = null;
  private ult: { at: number; name: string } | null = null;
  private low: { at: number; hp: number; share: number }[] = [];
  private escape: Scored | null = null;
  private escapeShare = LOW_HULL;
  private lostAt = -Infinity;
  private row = { n: 0, at: 0 };
  private bestRow = MIN_SHAVES - 1;
  private shaves: Scored | null = null;
  private comet: Scored | null = null;
  private flash: Scored | null = null;
  private evolved: Scored | null = null;
  private fusion: Scored | null = null;
  private loop: Scored | null = null;
  private rope: Scored | null = null;
  private flat: Scored | null = null;

  /** Call after every batch of ticks, before the world's events are cleared. */
  frame(w: World, tick: number): void {
    let n = 0;
    for (const ev of w.events) {
      if (ev.t === 'kill') n++;
      else if (ev.t === 'ult') this.ult = { at: tick, name: ULTS[ev.id].name };
      else if (ev.t === 'bossdead') this.found.push({ ...clip('captain', tick, `${ev.name} falls`, this.standing(w), 100 + this.found.length), who: ev.name, spot: { x: ev.x, y: ev.y } });
      else if (ev.t === 'bell') this.rung(tick, ev.name);
      else if (ev.t === 'victory') this.found.push(clip('won', tick, w.director.row ? 'Nobody left in the queue.' : `${w.pace > 1 ? 'Four' : 'Ten'} minutes. Still flying.`, w.director.row ? `All seven, in ${rowClock(w.time)}` : '', 95, 2.5, w.director.row ? 2 : DAWN.for));
      else if (ev.t === 'revived') this.found.push(clip('back', tick, `${pilotName(ev.pid)} back in the fight`, `Pulled out by ${pilotName(ev.by)}`, 60));
      else if (ev.t === 'overboard') this.lostAt = tick;
      else if (ev.t === 'caught') this.found.push(clip('catch', tick, 'Engine overboard', `Caught with ${ev.left.toFixed(1)} s to spare`, 97, (tick - this.lostAt) / SECOND + 1.2, 1.8));
      else if (ev.t === 'cometend') this.bowled(tick, ev);
      else if (ev.t === 'gasend') this.flashover(tick, ev);
      else if (ev.t === 'evolve') this.turned(tick, ev.id);
      else if (ev.t === 'fusion') this.wired(tick, ev.id);
      else if (ev.t === 'tagend') this.roped(w, tick, ev.kills);
      else if (ev.t === 'thrown') this.flattened(tick, ev.n);
      else if (ev.t === 'loop') this.ringed(tick, ev.n);
      else if (ev.t === 'shave') this.nearMiss(tick);
      else if (ev.t === 'hurt') this.hurt(w, ev.pid, tick);
    }
    // What the light takes along is nobody's feat.
    this.count(tick, w.dawn > 0 ? 0 : n);
    this.flewOn(w, tick);
  }

  /** The captain who just fell had the ship's bell: the clip runs on until it has been rung. */
  private rung(tick: number, name: string): void {
    const fall = this.found.filter((m) => m.kind === 'captain' && m.who === name).at(-1);
    if (fall) Object.assign(fall, { to: tick + 1.4 * SECOND, title: 'The bell comes home', sub: `${name} gave it back`, score: fall.score + 20 });
  }

  private standing(w: World): string {
    const up = w.players.filter((p) => w.isUp(p));
    const left = Math.ceil(Math.min(...up.map((p) => p.hp)));
    return up.length > 0 && left <= 25 ? `With ${left} hull left` : '';
  }

  private count(tick: number, n: number): void {
    if (n > 0) this.kills.push({ at: tick, n });
    this.recent += n;
    while (this.kills.length > 0 && this.kills[0]!.at <= tick - BURST) this.recent -= this.kills.shift()!.n;
    if (n === 0 || this.recent < MIN_BURST || this.recent <= this.best) return;
    this.best = this.recent;
    const start = this.kills[0]!.at;
    const by = this.ult && this.ult.at > start - 2.5 * SECOND ? this.ult.name : '';
    this.burst = { kind: 'burst', from: Math.max(0, start - 1.5 * SECOND), at: start + (tick - start) / 2, to: tick + SECOND, title: `${this.recent} gone in a blink`, sub: by, score: 90 };
  }

  private bowled(tick: number, { x, y, kills, n: hits }: { x: number; y: number; kills: number; n: number }): void {
    const score = 40 + kills * 1.5 + (hits > 1 ? hits * 8 : 0);
    if ((kills < STRIKE && hits < 3) || score <= (this.comet?.score ?? 0)) return;
    this.comet = { ...clip('comet', tick, hits > 2 ? `A volley of ${hits}` : `Strike: ${kills} with one comet`, hits > 2 ? `And ${kills} bowled over` : '', Math.min(94, score), hits > 2 ? 4.5 : 3, 1.2), spot: { x, y } };
  }

  private flashover(tick: number, { x, y, kills }: { x: number; y: number; kills: number }): void {
    const score = 42 + kills * 1.5;
    if (kills < FLASHOVER || score <= (this.flash?.score ?? 0)) return;
    this.flash = { ...clip('flash', tick, `${kills} in one cloud`, 'The forecast was right', Math.min(93, score), 2.5, 1.2), spot: { x, y } };
  }

  /** The first one of a run, and long enough to see it at work. */
  private turned(tick: number, id: WeaponId): void {
    const w = WEAPONS[id];
    this.evolved ??= clip('evolve', tick, w.evolvedName, `${w.name} + ${PASSIVES[w.evolvesWith].name}`, 66, 1.5, 4);
  }

  /** The same for two weapons that became one. */
  private wired(tick: number, id: FusionId): void {
    const f = FUSIONS[id];
    this.fusion ??= clip('fusion', tick, f.name, f.needs.map((w) => WEAPONS[w].name).join(' + '), 70, 1.5, 4);
  }

  private ringed(tick: number, n: number): void {
    const score = 44 + n * 1.5;
    if (n < MIN_LOOP || score <= (this.loop?.score ?? 0)) return;
    this.loop = clip('loop', tick, `${n} inside one loop`, FUSIONS.ringoffire.name, Math.min(92, score), 3.5, 1.4);
  }

  private flattened(tick: number, n: number): void {
    const score = 44 + n * 1.5;
    if (n < MIN_THROW || score <= (this.flat?.score ?? 0)) return;
    this.flat = clip('throw', tick - 0.7 * SECOND, `${n} flattened with one throw`, SHIPS.tug.name, Math.min(92, score), 2.2, 1.6);
  }

  /** A tag team, from the moment the rope went up to the blast. */
  private roped(w: World, tick: number, n: number): void {
    // Two captains did this on purpose, so it goes before the burst of kills it usually is as well.
    const score = 89 + n / 10;
    if (n < MIN_ROPE || score <= (this.rope?.score ?? 0)) return;
    this.rope = clip('tag', tick, `Tag team: ${n} roped in`, this.standing(w), score, TAG.duration, 1.4);
  }

  private nearMiss(tick: number): void {
    this.row.n = tick - this.row.at <= SHAVE_GAP ? this.row.n + 1 : 1;
    this.row.at = tick;
    if (this.row.n <= this.bestRow) return;
    this.bestRow = this.row.n;
    this.shaves = clip('shaves', tick, `${this.row.n} near misses in a row`, 'Not one dash', 40 + this.row.n * 4, 3.5, 1.2);
  }

  private hurt(w: World, pid: number, tick: number): void {
    const p = w.players[pid]!;
    const share = p.hp / p.stats.maxHp;
    if (p.hp > 0 && share < LOW_HULL && share < (this.low[pid]?.share ?? this.escapeShare)) this.low[pid] = { at: tick, hp: Math.ceil(p.hp), share };
  }

  private flewOn(w: World, tick: number): void {
    for (const p of w.players) {
      const low = this.low[p.pid];
      if (!low) continue;
      if (!w.isUp(p)) delete this.low[p.pid];
      else if (tick - low.at > ESCAPED) {
        delete this.low[p.pid];
        if (low.share >= this.escapeShare) continue;
        this.escapeShare = low.share;
        this.escape = clip('escape', low.at, `${low.hp} hull left`, 'And flew on', low.share < 0.1 ? 85 : 55, 2.5, 2.5);
      }
    }
  }

  /** The reel, in the order it happened. `lost` says what ended the run, when something did. */
  reel(end: number, lost: string | null): Moment[] {
    const all = [...this.found, this.burst, this.escape, this.shaves, this.comet, this.flash, this.evolved, this.fusion, this.loop, this.rope, this.flat].filter((m) => m !== null).filter((m) => m.at <= end);
    all.sort((a, b) => b.score - a.score || b.at - a.at);
    const out: Moment[] = lost === null ? [] : [{ kind: 'end', from: Math.max(0, end - (end - this.lostAt < 6 * SECOND ? 6 : 4.5) * SECOND), at: end, to: end, title: 'How it ended', sub: lost }];
    for (const { score: _, ...m } of all) {
      if (out.length >= REEL_CLIPS) break;
      if (out.every((o) => m.to <= o.from || m.from >= o.to)) out.push({ ...m, to: Math.min(m.to, end) });
    }
    return out.sort((a, b) => a.from - b.from);
  }
}
