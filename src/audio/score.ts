/**
 * What the band plays, as plain data: `compose` says which notes start on a given step, music.ts makes them sound.
 * Everything outside a captain's fight stays in A minor, so pickups, kills and jingles are always in tune with it.
 */

export type SongId = 'menu' | 'whorl' | 'garnet' | 'abyss' | 'throne' | 'gate' | 'waltz' | 'poem';
export type Part = 'pad' | 'bass' | 'arp' | 'lead' | 'stab' | 'harp' | 'kick' | 'snare' | 'hat' | 'open' | 'tom' | 'crash' | 'riser';

export interface Note {
  part: Part;
  /** Semitones above A1 (55 Hz). Drums ignore it, except the toms. */
  semi: number;
  /** In sixteenths. */
  len: number;
  vel: number;
}

export interface Chord {
  root: number;
  third: 3 | 4;
  fifth: 6 | 7;
}

/** A lead line: per bar, notes as [step, semitones above A3, length]. */
type Line = readonly (readonly (readonly [number, number, number])[])[];

export interface Song {
  bpm: number;
  /** Sixteenths in a bar: 16, or 12 for a waltz. */
  bar: 16 | 12;
  chords: readonly Chord[];
  /** Loudness of the bass on each step of a bar. */
  bass: readonly number[];
  /** Chord tones (0 root, 1 third, 2 fifth, 3 octave) of the running figure. */
  arp: readonly number[];
  lead: Line;
  /** The steps the snare falls on. */
  snare: readonly number[];
}

const m = (root: number): Chord => ({ root, third: 3, fifth: 7 });
const M = (root: number): Chord => ({ root, third: 4, fifth: 7 });
const dim = (root: number): Chord => ({ root, third: 3, fifth: 6 });

const DRIVE = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0.6, 1] as const;

export const SONGS: Record<SongId, Song> = {
  menu: {
    bpm: 96, bar: 16, chords: [m(0), m(5), M(8), m(7)], snare: [],
    bass: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0.6, 0, 0, 0], arp: [0, 2, 1, 2, 0, 2, 1, 3], lead: [],
  },
  // Four friendly chords and a tune that asks a question.
  whorl: {
    bpm: 118, bar: 16, chords: [m(0), M(8), M(3), M(10)], snare: [4, 12], bass: DRIVE, arp: [0, 2, 1, 2, 0, 2, 1, 3],
    lead: [
      [[0, 7, 6], [6, 5, 2], [8, 3, 4], [12, 5, 4]],
      [[0, 3, 6], [6, 0, 2], [8, 3, 8]],
      [[0, 7, 6], [6, 10, 2], [8, 7, 4], [12, 5, 4]],
      [[0, 5, 6], [6, 2, 2], [8, 5, 4], [12, 10, 4]],
    ],
  },
  // Three against four: it leans forward.
  garnet: {
    bpm: 122, bar: 16, chords: [m(5), M(8), m(0), M(10)], snare: [4, 12], arp: [0, 1, 2, 3, 2, 1, 2, 1],
    bass: [1, 0, 0.5, 1, 0, 0.5, 1, 0, 1, 0, 0.5, 1, 0, 0.5, 1, 0.6],
    lead: [
      [[0, 12, 3], [3, 12, 3], [6, 10, 2], [8, 8, 4], [12, 5, 4]],
      [[0, 8, 3], [3, 8, 3], [6, 7, 2], [8, 3, 8]],
      [[0, 7, 3], [3, 7, 3], [6, 5, 2], [8, 3, 4], [12, 7, 4]],
      [[0, 5, 6], [6, 2, 2], [8, -2, 8]],
    ],
  },
  // Half-time: the same speed with twice the room.
  abyss: {
    bpm: 124, bar: 16, chords: [M(8), M(10), m(0), m(7)], snare: [8], arp: [3, 2, 1, 0, 1, 2, 3, 2],
    bass: [1, 0, 0, 0.6, 0, 0, 1, 0, 0, 0, 0.8, 0, 1, 0, 0.5, 0],
    lead: [
      [[0, 12, 12], [12, 10, 4]],
      [[0, 14, 8], [8, 10, 8]],
      [[0, 15, 12], [12, 14, 4]],
      [[0, 10, 8], [8, 7, 8]],
    ],
  },
  // Gold everywhere.
  throne: {
    bpm: 128, bar: 16, chords: [m(0), m(7), M(8), M(10)], snare: [4, 12], bass: DRIVE, arp: [0, 1, 2, 3, 1, 2, 3, 2],
    lead: [
      [[0, 12, 2], [2, 15, 2], [4, 19, 6], [10, 15, 2], [12, 12, 4]],
      [[0, 10, 2], [2, 14, 2], [4, 19, 6], [10, 14, 2], [12, 10, 4]],
      [[0, 12, 2], [2, 15, 2], [4, 20, 6], [10, 19, 2], [12, 15, 4]],
      [[0, 17, 4], [4, 14, 4], [8, 17, 4], [12, 22, 4]],
    ],
  },
  // A captain: the wrong notes on purpose.
  gate: {
    bpm: 132, bar: 16, chords: [m(0), M(1), m(0), M(7)], snare: [4, 12], bass: DRIVE, arp: [0, 2, 1, 2, 0, 2, 1, 3],
    lead: [
      [[0, 12, 3], [3, 12, 3], [6, 15, 2], [8, 12, 8]],
      [[0, 13, 3], [3, 13, 3], [6, 17, 2], [8, 13, 8]],
      [[0, 12, 3], [3, 15, 3], [6, 19, 2], [8, 15, 4], [12, 12, 4]],
      [[0, 11, 3], [3, 11, 3], [6, 14, 2], [8, 11, 4], [12, 7, 4]],
    ],
  },
  // The Metronome strikes every 1.5 s, which is one bar of this.
  waltz: {
    bpm: 120, bar: 12, chords: [m(0), m(5), M(7), m(0)], snare: [4, 8], arp: [0, 1, 2, 3, 2, 1],
    bass: [1, 0, 0.5, 0, 0.7, 0, 0.5, 0, 0.7, 0, 0.5, 0],
    lead: [
      [[0, 12, 8], [8, 14, 4]],
      [[0, 17, 6], [6, 15, 2], [8, 14, 4]],
      [[0, 11, 8], [8, 14, 4]],
      [[0, 12, 12]],
    ],
  },
  // The Overlord brought a harpsichord, and every chord it knows.
  poem: {
    bpm: 134, bar: 16, chords: [m(0), m(5), M(10), M(3), M(8), dim(2), M(7), m(0)], snare: [4, 12], bass: DRIVE, arp: [0, 1, 2, 1, 3, 2, 1, 2],
    lead: [
      [[0, 15, 8], [8, 14, 4], [12, 12, 4]],
      [[0, 20, 8], [8, 19, 4], [12, 17, 4]],
      [[0, 14, 8], [8, 12, 4], [12, 10, 4]],
      [[0, 19, 8], [8, 17, 4], [12, 15, 4]],
      [[0, 12, 8], [8, 10, 4], [12, 8, 4]],
      [[0, 17, 8], [8, 15, 4], [12, 14, 4]],
      [[0, 11, 8], [8, 14, 4], [12, 7, 4]],
      [[0, 12, 16]],
    ],
  },
};

export const SECTOR_SONGS: readonly SongId[] = ['whorl', 'garnet', 'abyss', 'throne'];

export interface Scene {
  song: SongId;
  /** Combo tier, 0 to 7: who has joined in. */
  tier: number;
  /** A captain past half hull. */
  hurt: boolean;
}

/** Bars from one drop to the next, the last two of which build up to it. */
export const SECTION = 16;
/** The tier at which each player joins. */
export const JOIN = { run: 1, open: 2, lead: 3, build: 3, encore: 4, stab: 5, double: 6 } as const;

const tones = (c: Chord): readonly number[] => [0, c.third, c.fifth, 12];

export const chordAt = (song: Song, bar: number): Chord => song.chords[bar % song.chords.length]!;

/** Notes of a chord over three octaves, lowest first: what kills play. */
export function ladder(c: Chord): number[] {
  return [0, 12, 24].flatMap((o) => [0, c.third, c.fifth].map((n) => 36 + (c.root % 12) + o + n));
}

/** Every note that starts on `step` of `bar` (both from 0, the bar counted since the last drop). */
export function compose(scene: Scene, bar: number, step: number): Note[] {
  const song = SONGS[scene.song];
  const out: Note[] = [];
  const add = (part: Part, semi: number, len: number, vel: number): void => void out.push({ part, semi, len, vel });
  const c = chordAt(song, bar);
  const { tier, hurt } = scene;
  const menu = scene.song === 'menu';
  const captain = scene.song === 'gate' || scene.song === 'waltz' || scene.song === 'poem';
  const at = bar % SECTION;
  const building = !menu && !captain && tier >= JOIN.build ? at - (SECTION - 2) : -1;

  if (step === 0) for (const n of [0, c.third, c.fifth]) add('pad', c.root + n + 24, song.bar, menu ? 1 : 0.8);

  // The last bar before a drop has no floor.
  const floor = building < 1;
  const bass = hurt ? Math.max(0.55, song.bass[step]!) : song.bass[step]!;
  if (bass > 0 && floor) add('bass', c.root + 12 + (!menu && step % 8 === 6 ? 12 : 0), menu ? 3 : 0.9, bass);

  const run = menu || tier < JOIN.run ? step % 2 === 0 : true;
  if (run) {
    const i = song.arp[(menu || tier < JOIN.run ? step / 2 : step) % song.arp.length]!;
    add(scene.song === 'poem' ? 'harp' : 'arp', c.root + tones(c)[i]! + 36 + (hurt ? 12 : 0), 0.8, step % 4 === 0 ? 1 : 0.75);
  }
  if (menu) return out;

  const sings = captain ? hurt || tier >= JOIN.lead : tier >= JOIN.lead && building < 0 && (at < SECTION / 2 || tier >= JOIN.encore);
  if (sings) {
    for (const [s, n, len] of song.lead[bar % song.lead.length] ?? []) {
      if (s !== step) continue;
      add('lead', n + 24, len, 1);
      if (tier >= JOIN.double) add('lead', n + 36, len, 0.45);
    }
  }
  // Off the beat, except in the waltz, where it is the pah-pah.
  if (song.bar === 12 ? step === 4 || step === 8 : tier >= JOIN.stab && floor && step % 4 === 2) for (const n of tones(c)) add('stab', c.root + n + 24, 1.2, 1);

  // Drums.
  if (song.bar === 12) {
    if (step === 0 || (hurt && step === 6)) add('kick', 0, 1, 1);
  } else if (floor && step % 4 === 0) add('kick', 0, 1, 1);
  if (building >= 0) {
    // A roll that gets closer together and louder.
    const every = building === 0 ? 4 : step < 8 ? 2 : 1;
    if (step % every === 0) add('snare', 0, 1, 0.35 + 0.6 * ((building * 16 + step) / 32));
    if (building === 0 && step === 0) add('riser', 0, 32, 1);
  } else if (song.snare.includes(step)) add('snare', 0, 1, 1);
  if (step % 2 === 1 ? tier >= JOIN.double || captain : step % 4 === 2 && tier < JOIN.open) add('hat', 0, 1, step % 2 === 1 ? 0.6 : 1);
  if (tier >= JOIN.open && step % 4 === 2 && floor) add('open', 0, 1.5, 1);
  if (building < 0 && tier >= JOIN.run && bar % 4 === 3 && step >= song.bar - 4 && step % 4 !== 1) add('tom', 14 - (step - song.bar + 4) * 3, 1.5, 0.9);
  if (at === 0 && step === 0 && bar > 0 && tier >= JOIN.build) add('crash', 0, 12, 1);
  return out;
}
