import { describe, expect, it } from 'vitest';
import { COMBO_TIERS } from '../src/game/combo';
import { METRONOME } from '../src/game/understudies';
import { JOIN, SECTION, SECTOR_SONGS, SONGS, chordAt, compose, ladder, type Note, type Scene, type SongId } from '../src/audio/score';
import { SECTORS } from '../src/render/galaxy';

const IDS = Object.keys(SONGS) as SongId[];
const TOP = COMBO_TIERS.length - 1;
const play = (scene: Scene, bars = SECTION): Note[][] => {
  const steps = SONGS[scene.song].bar;
  return Array.from({ length: bars * steps }, (_, i) => compose(scene, Math.floor(i / steps), i % steps));
};
const parts = (scene: Scene, bars?: number): Set<string> => new Set(play(scene, bars).flat().map((n) => n.part));
const MELODIC = new Set(['pad', 'bass', 'arp', 'harp', 'lead', 'stab']);
/** Pitch classes of A minor, which every jingle in audio.ts sits in. */
const A_MINOR = new Set([0, 2, 3, 5, 7, 8, 10]);

describe('the score', () => {
  it('has a song for every sector, and bars that add up', () => {
    expect(SECTOR_SONGS).toHaveLength(SECTORS.length);
    expect(new Set(SECTOR_SONGS).size).toBe(SECTORS.length);
    for (const id of IDS) {
      const s = SONGS[id];
      expect(s.bass, id).toHaveLength(s.bar);
      if (id !== 'menu') expect(s.lead, id).toHaveLength(s.chords.length);
      expect((SECTION * 4) % s.chords.length, id).toBe(0);
      for (const bar of s.lead) {
        // One voice: each note starts where the last one ended, and the bar is filled exactly.
        let at = 0;
        for (const [step, , len] of bar) {
          expect(step, id).toBe(at);
          at += len;
        }
        expect(at, id).toBe(s.bar);
      }
    }
  });

  it('stays in the key of the jingles everywhere but in a captain\'s fight', () => {
    for (const song of ['menu', ...SECTOR_SONGS] as SongId[]) {
      for (const tier of [0, TOP]) {
        for (const n of play({ song, tier, hurt: false }).flat()) if (MELODIC.has(n.part)) expect(A_MINOR.has(n.semi % 12), `${song} ${n.part} ${n.semi}`).toBe(true);
      }
    }
  });

  it('melodies rest on the chord: the first note of a bar is always one of its tones', () => {
    for (const id of IDS) {
      SONGS[id].lead.forEach((bar, i) => {
        const c = chordAt(SONGS[id], i);
        const tones = [0, c.third, c.fifth].map((n) => (c.root + n) % 12);
        expect(tones, `${id} bar ${i}`).toContain((((bar[0]![1]) % 12) + 12) % 12);
      });
    }
  });

  it('somebody joins at almost every step of the combo, and nobody ever leaves', () => {
    for (const song of SECTOR_SONGS) {
      let before = parts({ song, tier: 0, hurt: false });
      let notes = 0;
      for (let tier = 0; tier <= TOP; tier++) {
        const now = parts({ song, tier, hurt: false });
        for (const p of before) if (p !== 'hat') expect(now.has(p), `${song} ${tier} ${p}`).toBe(true);
        const n = play({ song, tier, hurt: false }).flat().filter((x) => MELODIC.has(x.part)).length;
        expect(n).toBeGreaterThanOrEqual(notes * 0.95);
        notes = n;
        before = now;
      }
      expect(parts({ song, tier: 0, hurt: false })).not.toContain('lead');
      expect(parts({ song, tier: JOIN.lead, hurt: false })).toContain('lead');
      expect(parts({ song, tier: TOP, hurt: false })).toContain('stab');
    }
  });

  it('builds up over two bars, loses the floor in the last one, and lands on the first', () => {
    const scene: Scene = { song: 'throne', tier: JOIN.build, hurt: false };
    const steps = play(scene, SECTION + 1);
    const bar = (n: number): Note[] => steps.slice(n * 16, n * 16 + 16).flat();
    expect(bar(SECTION - 1).some((n) => n.part === 'kick' || n.part === 'bass')).toBe(false);
    expect(bar(SECTION - 2).some((n) => n.part === 'riser')).toBe(true);
    const roll = [...bar(SECTION - 2), ...bar(SECTION - 1)].filter((n) => n.part === 'snare').map((n) => n.vel);
    expect(roll.length).toBeGreaterThan(12);
    expect(roll).toEqual([...roll].sort((a, b) => a - b));
    expect(steps[SECTION * 16]!.map((n) => n.part)).toEqual(expect.arrayContaining(['crash', 'kick', 'bass']));
    // A quiet run never does this, and a captain never lets up.
    expect(parts({ song: 'throne', tier: 0, hurt: false })).not.toContain('riser');
    expect(parts({ song: 'gate', tier: TOP, hurt: true })).not.toContain('riser');
  });

  it('a wounded captain gets a tune whatever the combo is doing', () => {
    for (const song of ['gate', 'waltz', 'poem'] as SongId[]) {
      expect(parts({ song, tier: 0, hurt: false })).not.toContain('lead');
      expect(parts({ song, tier: 0, hurt: true })).toContain('lead');
    }
  });

  it('the waltz is as long as the Metronome\'s own beat', () => {
    expect((SONGS.waltz.bar * 15) / SONGS.waltz.bpm).toBeCloseTo(METRONOME.tempo, 5);
    const bar = play({ song: 'waltz', tier: 0, hurt: false }, 1);
    const on = (part: string): number[] => bar.flatMap((ns, i) => (ns.some((n) => n.part === part) ? [i] : []));
    expect(on('kick')).toEqual([0]);
    expect(on('stab')).toEqual([4, 8]);
  });

  it('kills climb through the chord being played', () => {
    for (const id of IDS) {
      SONGS[id].chords.forEach((c, i) => {
        const notes = ladder(chordAt(SONGS[id], i));
        expect(notes).toEqual([...notes].sort((a, b) => a - b));
        for (const n of notes) expect([0, c.third, c.fifth].map((x) => (c.root + x) % 12)).toContain(n % 12);
      });
    }
  });
});
