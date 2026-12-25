import { atan2 } from '../core/dmath';
import { fan, summonRing } from './attacks';
import { LIMERICKS, VERSES, type Verse } from './content/verses';
import type { Enemy, Poem } from './types';
import type { World } from './world';

/** Overlord Facetius arrives this long into the run, once: a minute after the victory he did not agree to. */
export const OVERLORD_AT = 660;

/**
 * State 0 = pacing about, 1 = reading, 2 = sulking.
 * A reading: the title hangs for `title` seconds while two lanes light up, then a line leaves every `tempo`
 * seconds from `reach` above the squad and sweeps down past it. `gap` and `lane` are half widths.
 */
export const READING = {
  title: 1.7, tempo: 1.9, tempoMad: 1.6, speed: 185, speedMad: 215, reach: 460, below: 320, stand: 215,
  gap: 62, gapCoop: 14, lane: 135, width: 10, hurt: 0.5,
  /** Dashes through his lines that end the evening. */
  heckles: 2,
  rest: 4, sulk: 4.5, sulkDamage: 1.5,
  /** Aliens have to listen: how fast they still move. */
  hush: 0.45,
  /** His armour cools slowly: he takes a while to insult. */
  cool: 0.022,
} as const;

/** One line of the poem being read, as it stands now. */
export interface VerseLine {
  i: number;
  y: number;
  /** Middle of the break, and half its width. */
  x: number;
  gap: number;
  letter: string;
}

const mad = (e: Enemy): boolean => e.hp < e.maxHp * 0.5;

export const verseOf = (p: Poem): Verse => (p.angry ? LIMERICKS : VERSES)[p.verse]!;

export const laneX = (p: Poem, letter: string): number => p.x + (letter === 'A' ? -p.lane : p.lane);

const tempo = (p: Poem): number => (p.angry ? READING.tempoMad : READING.tempo);
const pace = (p: Poem): number => (p.angry ? READING.speedMad : READING.speed);

/** The lines in the air, first read first. */
export function verseLines(p: Poem): VerseLine[] {
  const { rhyme } = verseOf(p);
  const out: VerseLine[] = [];
  for (let i = 0; i < rhyme.length; i++) {
    const t = p.t - READING.title - i * tempo(p);
    if (t < 0) break;
    const y = p.y - READING.reach + t * pace(p);
    if (y <= p.y + READING.below) out.push({ i, y, x: laneX(p, rhyme[i]!), gap: p.gap, letter: rhyme[i]! });
  }
  return out;
}

/** The next line to reach height `y`, in the air or still to be read; it counts until a ship there is clear of it. */
export function nextLine(p: Poem, y: number): { i: number; letter: string; in: number } | null {
  const { rhyme } = verseOf(p);
  for (let i = 0; i < rhyme.length; i++) {
    const at = READING.title + i * tempo(p) + (y - p.y + READING.reach) / pace(p);
    if (at + 28 / pace(p) > p.t) return { i, letter: rhyme[i]!, in: at - p.t };
  }
  return null;
}

export function updateFacetius(world: World, e: Enemy, ux: number, uy: number, d: number, speed: number, dt: number): void {
  if (e.state === 1 && e.poem) {
    read(world, e, e.poem, dt);
    return;
  }
  e.stateT -= dt;
  if (e.state === 2) {
    // Back turned, armour forgotten, drifting off to be looked for.
    e.heat = 0;
    e.x -= ux * speed * 0.5 * dt;
    e.y -= uy * speed * 0.5 * dt;
    if (e.stateT <= 0) rest(e);
    return;
  }
  // Paces round the squad at speaking distance.
  const pull = Math.max(-1, Math.min(1, (d - 290) / 90));
  e.x += (ux * pull - uy * 0.6) * speed * dt;
  e.y += (uy * pull + ux * 0.6) * speed * dt;
  if (e.spawnT > 0) return;
  e.fireT -= dt;
  if (e.fireT <= 0) {
    // Couplets: the second volley flies exactly where the first did.
    const second = e.aimY > 0;
    if (!second) e.aimX = atan2(uy, ux);
    e.aimY = second ? 0 : 1;
    e.fireT = second ? 0.95 : 0.3;
    fan(world, e, mad(e) ? 7 : 5, 200, e.aimX, 0.22, 10);
  }
  if (e.stateT <= 0) begin(world, e);
}

function rest(e: Enemy): void {
  e.state = 0;
  e.stateT = READING.rest;
  e.fireT = 0.9;
  e.aimY = 0;
}

function begin(world: World, e: Enemy): void {
  const angry = mad(e);
  const book = angry ? LIMERICKS : VERSES;
  const c = world.teamCenter();
  // Works through the book from a random page, so nobody hears the same poem twice in a row.
  const page = e.poem ? e.poem.verse + 1 : Math.floor(world.rng.next() * book.length);
  const lane = Math.min(READING.lane, Math.max(READING.gap + 25, world.effHalfW() * 0.44));
  e.poem = {
    verse: page % book.length, angry, x: c.x, y: c.y, t: 0, heckles: 0, heckled: 0,
    lane: world.rng.next() < 0.5 ? lane : -lane,
    gap: READING.gap + READING.gapCoop * (world.players.length - 1),
  };
  e.state = 1;
  world.events.push({ t: 'verse', title: verseOf(e.poem).title, x: e.x, y: e.y });
}

function read(world: World, e: Enemy, p: Poem, dt: number): void {
  // The stage follows the squad up and down: nobody outruns a poem, and every line lands on the beat.
  p.y += (world.teamCenter().y - p.y) * Math.min(1, dt * 3);
  // He reads from between the two lanes, a little above everyone.
  const tx = p.x - e.x;
  const ty = p.y - Math.min(READING.stand, world.effHalfH() * 0.45) - e.y;
  e.kx = 0;
  e.ky = 0;
  e.x += tx * Math.min(1, dt * 2.4);
  e.y += ty * Math.min(1, dt * 4);
  const before = p.t - READING.title;
  p.t += dt;
  const { rhyme } = verseOf(p);
  const now = p.t - READING.title;
  const i = Math.floor(now / tempo(p));
  if (now >= 0 && i < rhyme.length && (before < 0 || Math.floor(before / tempo(p)) < i)) {
    world.events.push({ t: 'verseline', letter: rhyme[i]!, last: i === rhyme.length - 1 });
  }
  const lines = verseLines(p);
  for (const l of lines) {
    if (cut(world, e, p, l)) return;
  }
  if (now >= 0 && lines.length === 0) {
    rest(e);
    // Nobody stopped him, so he gets his applause.
    world.events.push({ t: 'applause', x: e.x, y: e.y });
    summonRing(world, e, 'drifter', 10, 230);
  }
}

/** Hurts whoever a line sweeps over. A dash through the words is a heckle; true when that ends the reading. */
function cut(world: World, e: Enemy, p: Poem, l: VerseLine): boolean {
  for (const q of world.players) {
    if (!world.isUp(q)) continue;
    const reach = READING.width + q.r * (q.dashT > 0 ? 1.2 : 0.6);
    if (Math.abs(q.y - l.y) > reach || Math.abs(q.x - l.x) < l.gap) continue;
    if (q.dashT <= 0) {
      world.hurtPlayer(e.damage * READING.hurt, q.x, l.y, q.pid, { kind: 'beam', enemy: e.kind });
      continue;
    }
    world.perfectDash(q);
    const bit = 1 << l.i;
    if (p.heckled & bit) continue;
    p.heckled |= bit;
    p.heckles++;
    const sulk = p.heckles >= READING.heckles;
    world.events.push({ t: 'heckle', x: q.x, y: l.y, pid: q.pid, sulk });
    if (sulk) {
      world.runStats.sulks++;
      e.state = 2;
      e.stateT = READING.sulk;
      return true;
    }
  }
  return false;
}

/** What he is reading right now, if anything. */
export const reading = (e: Enemy): Poem | null => (e.kind === 'facetius' && !e.dead && e.state === 1 ? e.poem : null);
