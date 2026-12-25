import type { GameEvent, PartyCue, PartyId, UltId } from '../game/types';
import { STRIKE } from '../game/content/comets';
import { BALL } from '../game/content/ships';
import { OVERBOARD } from '../game/overboard';
import { ENTRANCE } from '../game/content/enemies';
import { DAWN, untilDawn } from '../game/dawn';
import { UNVEIL } from '../game/unveil';
import { comboTier } from '../game/combo';
import type { World } from '../game/world';
import { Music } from './music';
import type { ThingId } from '../meta/catalogue';
import { SECTOR_SONGS, type SongId } from './score';

/** What is in the jukebox. */
const RECORDS: readonly (readonly [SongId, string])[] = [
  ['whorl', 'First Gate, Second Thoughts'],
  ['garnet', 'Garnet, Darling'],
  ['abyss', 'Slow Dance With a Black Hole'],
  ['throne', 'He Is Behind the Curtain'],
  ['gate', 'Somebody Large Is Coming'],
  ['waltz', 'One, Two, Three, Duck'],
  ['poem', 'Ode to Me, by F.'],
  ['menu', 'Nearly Home'],
];

const PARTY_SONGS: Record<PartyId, SongId> = { shove: 'garnet', potato: 'waltz', crown: 'poem', shards: 'whorl', beams: 'abyss', dodge: 'gate' };

/** Pentatonic scale (A minor pentatonic, two octaves) for the pickup streak. */
const PICKUP_SCALE = [880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2349.3, 2637, 3136, 3520];

type Wave = OscillatorType;

/** Both faders all the way up. Measured, not guessed: see "How loud it is" in docs/GAME_DESIGN.md. */
const SFX_LEVEL = 0.9;
const MUSIC_LEVEL = 1.5;
/** How far the crowd stands back when nothing else is going on. */
const CROWD_LEVEL = 0.6;

/** Semitones of a major pentatonic scale. */
const SHAVE_SCALE = [0, 2, 4, 7, 9] as const;

/** What a fight is made of. All of it together shares one place in the mix, however much of it there is. */
const CROWD: ReadonlySet<GameEvent['t']> = new Set(['shoot', 'enemyshoot', 'hit', 'kill', 'pickup', 'arc', 'swat', 'explode', 'blast', 'ring', 'cometkill', 'domebreak', 'needle', 'thunder', 'clang', 'swallow']);
/** What has to be heard over it: how far the crowd steps back (1 = not at all), and for how many seconds. */
const CUES: Partial<Record<GameEvent['t'], readonly [number, number]>> = {
  hurt: [0.2, 0.22], shieldbreak: [0.35, 0.2], overboard: [0.15, 0.9], cooling: [0.35, 0.15], caught: [0.3, 0.5], death: [0.25, 1.2], revive: [0.3, 0.5],
  downed: [0.2, 0.6], revived: [0.35, 0.4], laststand: [0.35, 2], dash: [0.6, 0.12], perfect: [0.35, 0.35], ult: [0.35, 0.5], ultready: [0.45, 0.35],
  levelup: [0.4, 0.4], milestone: [0.45, 0.4], fusion: [0.25, 1.3], evolve: [0.25, 1.3], boss: [0.25, 1.9], bell: [0.3, 1.2], signal: [0.4, 0.5], heckle: [0.5, 0.4], inhale: [0.5, 1.2],
};
const crowded = (e: GameEvent): boolean => CROWD.has(e.t) && !(e.t === 'kill' && (e.boss || e.elite)) && !(e.t === 'pickup' && e.kind !== 'xp');

/**
 * Procedural sound effects: every sound is synthesised with WebAudio, so
 * there are no audio assets to load. Rate limiting keeps big fights from
 * turning into noise.
 */

export class AudioEngine {
  ctx: AudioContext | null = null;
  private left = Infinity;
  /** The jukebox: the song it is on, and whether it is on at all. */
  private record = -1;
  private spinning = false;
  private out!: AudioNode;
  private tapNode: MediaStreamAudioDestinationNode | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  /** Where the sound being made goes: straight to `sfx`, or into the crowd. */
  private to!: AudioNode;
  private crowd!: AudioNode;
  /** Steps back for a moment when something matters more. */
  private aside!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private last = new Map<string, number>();
  private pickupIdx = 0;
  private lastPickup = 0;
  private killsThisFrame = 0;
  music: Music | null = null;
  private volumes = { master: 0.8, music: 0.6, sfx: 0.8 };

  /** Must be called from a user gesture (browsers block audio before one). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    // Whatever gets past that stops here, so that nothing crackles.
    const wall = ctx.createDynamicsCompressor();
    wall.threshold.value = -4;
    wall.knee.value = 0;
    wall.ratio.value = 20;
    wall.attack.value = 0.001;
    wall.release.value = 0.08;
    comp.connect(wall);
    wall.connect(ctx.destination);
    this.out = wall;
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.to = this.sfx;
    // One shot is lifted by this, and a thousand are held down.
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -30;
    press.knee.value = 12;
    press.ratio.value = 8;
    press.attack.value = 0.002;
    press.release.value = 0.12;
    this.crowd = press;
    this.aside = ctx.createGain();
    this.aside.gain.value = CROWD_LEVEL;
    press.connect(this.aside);
    this.aside.connect(this.sfx);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.music = new Music(ctx, this.musicBus, this.noise);
    this.applyVolumes();
  }

  /** What is being heard, as a track to record. Call `untap` when done with it. */
  tap(): MediaStreamTrack[] {
    if (!this.ctx) return [];
    this.tapNode ??= this.ctx.createMediaStreamDestination();
    this.out.connect(this.tapNode);
    return this.tapNode.stream.getAudioTracks();
  }

  untap(): void {
    if (this.tapNode) this.out.disconnect(this.tapNode);
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.master, t, 0.02);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx * SFX_LEVEL, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.volumes.music * MUSIC_LEVEL, t, 0.02);
  }

  private asideTo = 1;
  private asideUntil = 0;

  private stepAside(to: number, hold: number): void {
    const t = this.ctx!.currentTime, g = this.aside.gain;
    // A dash in the middle of a hit does not bring everybody back early.
    this.asideTo = t < this.asideUntil ? Math.min(to, this.asideTo) : to;
    this.asideUntil = Math.max(this.asideUntil, t + hold);
    g.cancelScheduledValues(t);
    g.setTargetAtTime(CROWD_LEVEL * this.asideTo, t, 0.012);
    g.setTargetAtTime(CROWD_LEVEL, this.asideUntil, 0.14);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  private shaveN = 0;
  private shavePid = -1;
  private shaveAt = -9;

  private ok(key: string, gap: number): boolean {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    const prev = this.last.get(key) ?? -1;
    if (now - prev < gap) return false;
    this.last.set(key, now);
    return true;
  }

  private tone(freq: number, dur: number, opts: { type?: Wave; vol?: number; to?: number; delay?: number; attack?: number; detune?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.detune) osc.detune.value = opts.detune;
    if (opts.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    const vol = opts.vol ?? 0.2;
    const atk = opts.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.to);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** One stroke of a small brass bell: the overtones die first, and the hum an octave down stays longest. */
  toll(freq: number, vol: number, delay = 0): void {
    for (const [part, loud, dur] of [[0.5, 0.5, 2.2], [1, 1, 1.6], [1.2, 0.55, 1.2], [1.5, 0.35, 0.9], [2, 0.5, 0.7], [2.76, 0.3, 0.35], [5.4, 0.14, 0.12]] as const) {
      this.tone(freq * part, dur, { vol: vol * loud, delay });
    }
  }

  /** `attack` > 0 swells in over that many seconds (a riser) instead of starting at full volume. */
  private noiseBurst(dur: number, opts: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; vol?: number; delay?: number; attack?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'lowpass';
    f.frequency.setValueAtTime(opts.freq ?? 1200, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    const vol = opts.vol ?? 0.25;
    if (opts.attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + opts.attack);
    } else {
      g.gain.setValueAtTime(vol, t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.to);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // ───────────── Named sounds ─────────────

  uiHover(): void {
    if (this.ok('hover', 0.03)) this.tone(1800, 0.05, { type: 'triangle', vol: 0.08 });
  }

  uiClick(): void {
    if (this.ok('click', 0.03)) {
      this.tone(1200, 0.08, { type: 'triangle', vol: 0.2, to: 1600 });
    }
  }

  uiBuy(): void {
    this.tone(988, 0.1, { type: 'triangle', vol: 0.14 });
    this.tone(1318, 0.18, { type: 'triangle', vol: 0.14, delay: 0.07 });
    this.tone(1976, 0.3, { type: 'sine', vol: 0.1, delay: 0.14 });
  }

  /** The things on the bridge, when somebody touches them. */
  thing(id: ThingId): null {
    this.to = this.sfx;
    switch (id) {
      case 'gong':
        for (const [f, vol, dur] of [[82, 0.3, 4], [123, 0.16, 3], [174, 0.12, 2.4], [237, 0.09, 1.8], [331, 0.05, 1.2]] as const) this.tone(f, dur, { vol, to: f * 0.985 });
        this.noiseBurst(1.6, { type: 'bandpass', freq: 900, to: 260, q: 0.8, vol: 0.12 });
        break;
      case 'organ':
        for (const f of [65, 131, 196, 233, 311, 392]) this.tone(f, 2.2, { type: 'square', vol: 0.035 });
        break;
      case 'cannon':
        this.tone(130, 0.3, { type: 'sine', vol: 0.4, to: 40 });
        this.noiseBurst(0.5, { type: 'highpass', freq: 1800, vol: 0.2 });
        break;
      case 'popcorn':
        for (let i = 0; i < 9; i++) this.tone(500 + (i * 137) % 400, 0.04, { type: 'square', vol: 0.05, delay: i * 0.07 + (i % 3) * 0.02 });
        break;
      case 'disco':
      case 'moon':
        [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.5, { vol: 0.07, delay: i * 0.09 }));
        break;
      case 'bath':
        for (let i = 0; i < 5; i++) this.tone(260 + i * 60, 0.12, { vol: 0.12, to: 520 + i * 90, delay: i * 0.1 });
        break;
      case 'eyes':
        this.tone(880, 0.12, { type: 'triangle', vol: 0.12 });
        this.tone(1175, 0.16, { type: 'triangle', vol: 0.12, delay: 0.13 });
        break;
      case 'mug':
      case 'statue':
      case 'telescope':
        this.toll(id === 'statue' ? 330 : 1320, 0.06);
        break;
      default:
        this.tone(240, 0.09, { type: 'triangle', vol: 0.16, to: 170 });
        this.noiseBurst(0.07, { freq: 900, to: 200, vol: 0.1 });
    }
    return null;
  }

  /** The jukebox on the bridge: the next song, and what it is called. */
  nextRecord(): string {
    this.record = (this.record + 1) % RECORDS.length;
    const [song, name] = RECORDS[this.record]!;
    this.spinning = true;
    this.music?.follow({ song, tier: 4, hurt: false }, 0.4);
    return name;
  }

  stopRecord(): void {
    if (this.spinning) this.music?.start('menu');
    this.spinning = false;
    this.record = -1;
  }

  /** A camera: the blind opens, and closes. */
  shutter(): void {
    this.noiseBurst(0.035, { type: 'highpass', freq: 2600, vol: 0.16 });
    this.tone(1900, 0.03, { type: 'square', vol: 0.05, to: 900 });
    this.noiseBurst(0.06, { type: 'bandpass', freq: 1500, q: 1.4, vol: 0.2, delay: 0.085 });
    this.tone(700, 0.05, { type: 'square', vol: 0.05, to: 320, delay: 0.085 });
  }

  /** A bottle against the hull, and the ship's name with it. */
  christen(): void {
    this.noiseBurst(0.05, { type: 'highpass', freq: 3200, vol: 0.22 });
    [2637, 3520, 4186, 3136].forEach((n, i) => this.tone(n, 0.16, { type: 'sine', vol: 0.05, to: n * 0.94, delay: 0.02 + i * 0.045 }));
    this.noiseBurst(0.7, { type: 'bandpass', freq: 5200, to: 1800, q: 0.8, vol: 0.09, delay: 0.05 });
    [523, 659, 784, 1046].forEach((n, i) => this.tone(n, i === 3 ? 0.7 : 0.16, { type: 'triangle', vol: 0.11, delay: 0.16 + i * 0.1 }));
  }

  uiDeny(): void {
    this.tone(220, 0.18, { type: 'square', vol: 0.13, to: 180 });
  }

  /** A place gained on the Fleet Board; brighter the first time. */
  overtake(first: boolean): void {
    this.tone(1047, 0.09, { type: 'triangle', vol: first ? 0.12 : 0.06 });
    this.tone(1568, 0.2, { type: 'triangle', vol: first ? 0.12 : 0.06, delay: 0.07 });
    if (first) this.tone(2093, 0.32, { type: 'sine', vol: 0.09, delay: 0.15 });
  }

  /** A short "tick" used while results count up. */
  tick(pitch = 1): void {
    if (this.ok('tick', 0.025)) this.tone(1400 * pitch, 0.04, { type: 'square', vol: 0.06 });
  }

  pick(rarity: string): void {
    const base = rarity === 'legendary' ? 1.5 : rarity === 'epic' ? 1.26 : rarity === 'rare' ? 1.12 : 1;
    this.tone(660 * base, 0.12, { type: 'triangle', vol: 0.16 });
    this.tone(990 * base, 0.2, { type: 'triangle', vol: 0.14, delay: 0.06 });
    this.tone(1320 * base, 0.35, { type: 'sine', vol: 0.12, delay: 0.12 });
    if (rarity === 'legendary' || rarity === 'epic') {
      for (let i = 0; i < 5; i++) this.tone(2000 + i * 300, 0.12, { type: 'sine', vol: 0.05, delay: 0.18 + i * 0.04 });
    }
  }

  reveal(rarity: string): void {
    if (rarity === 'legendary') {
      this.tone(523, 0.6, { type: 'sawtooth', vol: 0.05, to: 1046 });
      this.tone(1568, 0.5, { type: 'sine', vol: 0.1, delay: 0.1 });
    } else if (rarity === 'epic') {
      this.tone(784, 0.4, { type: 'triangle', vol: 0.08, to: 1175 });
    }
  }

  /** The lid comes off, and each card turns over on a note as good as the card. In step with `offer-flip` in style.css. */
  flip(rarities: readonly string[]): void {
    this.noiseBurst(0.18, { type: 'bandpass', freq: 900, to: 3200, q: 1.2, vol: 0.12 });
    rarities.forEach((r, i) => {
      const at = 0.28 + i * 0.13;
      this.noiseBurst(0.05, { type: 'highpass', freq: 2600, vol: 0.12, delay: at });
      const note = r === 'legendary' ? 1046 : r === 'epic' ? 784 : r === 'rare' ? 659 : 523;
      this.tone(note, r === 'legendary' ? 1 : 0.3, { type: 'triangle', vol: 0.12, delay: at });
      if (r === 'legendary') [1318, 1568, 2093].forEach((n, k) => this.tone(n, 0.9, { type: 'sine', vol: 0.09, delay: at + 0.07 * (k + 1) }));
      else if (r === 'epic') this.tone(1175, 0.5, { type: 'sine', vol: 0.08, delay: at + 0.06 });
    });
  }

  countUp(pitch: number): void {
    if (this.ok('count', 0.04)) this.tone(600 + pitch * 900, 0.06, { type: 'triangle', vol: 0.13 });
  }

  private partyCue(e: PartyCue, n: number): void {
    switch (e) {
      case 'count':
        if (n > 0) this.tone(392, 0.16, { type: 'square', vol: 0.08 });
        else [523, 784, 1046].forEach((f) => this.tone(f, 0.42, { type: 'square', vol: 0.06 }));
        break;
      case 'nudge':
        if (this.ok('nudge', 0.08)) this.tone(170, 0.07, { type: 'triangle', vol: 0.12, to: 110 });
        break;
      case 'hit':
        this.noiseBurst(0.18, { freq: 1100, to: 180, vol: 0.32 });
        this.tone(240, 0.2, { type: 'triangle', vol: 0.26, to: 60 });
        break;
      case 'clash':
        this.noiseBurst(0.12, { type: 'highpass', freq: 2600, vol: 0.2 });
        [1245, 1865].forEach((f) => this.tone(f, 0.4, { type: 'triangle', vol: 0.12, to: f * 0.97 }));
        break;
      case 'out':
        this.tone(740, 0.75, { type: 'triangle', vol: 0.2, to: 90 });
        this.noiseBurst(0.35, { freq: 900, to: 120, vol: 0.22, delay: 0.1 });
        break;
      case 'pass':
        this.tone(300, 0.14, { type: 'square', vol: 0.09, to: 640 });
        this.tone(110, 0.16, { type: 'triangle', vol: 0.26, to: 60 });
        break;
      case 'tick':
        // The engine knocks; higher and harder towards the end.
        this.tone(74 + 40 * n, 0.12, { type: 'sine', vol: 0.24 + 0.2 * n, to: 46 });
        if (n > 0.6) this.tone(880 + 500 * n, 0.05, { type: 'square', vol: 0.03 + 0.03 * n });
        break;
      case 'boom':
        this.noiseBurst(1.1, { freq: 2600, to: 60, vol: 0.55 });
        this.tone(130, 0.9, { type: 'sawtooth', vol: 0.24, to: 28 });
        break;
      case 'crown':
        [659, 880, 1175].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.13, delay: i * 0.055 }));
        break;
      case 'loose':
        [988, 740, 554].forEach((f, i) => this.tone(f, 0.12, { type: 'square', vol: 0.05, delay: i * 0.05 }));
        break;
      case 'grab':
        if (n > 1) [1175, 1568, 2093].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.1, delay: i * 0.05 }));
        else if (this.ok('grab', 0.05)) this.tone(PICKUP_SCALE[Math.floor(Math.random() * 6)]!, 0.09, { type: 'sine', vol: 0.09 });
        break;
      case 'spill':
        [1047, 831, 659, 494].forEach((f, i) => this.tone(f, 0.09, { type: 'square', vol: 0.05, delay: i * 0.045 }));
        break;
      case 'arm':
        this.tone(120, 1.2, { type: 'sawtooth', vol: 0.07, to: 480, attack: 0.6 });
        break;
      case 'slip':
        this.tone(1319, 0.14, { type: 'sine', vol: 0.09, to: 1976 });
        break;
      case 'burn':
      case 'splat':
        this.noiseBurst(0.3, { type: 'bandpass', freq: 2400, to: 300, q: 1.5, vol: 0.34 });
        this.tone(320, 0.3, { type: 'sawtooth', vol: 0.13, to: 70 });
        break;
      case 'launch':
        this.noiseBurst(0.3, { type: 'bandpass', freq: 600, to: 2600, q: 2, vol: 0.2 });
        this.tone(330, 0.12, { type: 'triangle', vol: 0.2, to: 180 });
        break;
      case 'return':
        this.tone(988, 0.12, { type: 'square', vol: 0.09, to: 1480 });
        this.tone(220, 0.2, { type: 'triangle', vol: 0.26, to: 90 });
        break;
      case 'toss':
        this.noiseBurst(0.16, { type: 'bandpass', freq: 700, to: 1700, q: 2, vol: 0.14 });
        break;
      case 'thump':
        this.noiseBurst(0.12, { freq: 520, to: 140, vol: 0.34 });
        this.tone(150, 0.1, { type: 'sine', vol: 0.2, to: 90 });
        break;
      case 'bat':
        this.tone(620, 0.08, { type: 'triangle', vol: 0.12, to: 900 });
        break;
      case 'last':
        [784, 988, 784, 988].forEach((f, i) => this.tone(f, 0.13, { type: 'square', vol: 0.06, delay: i * 0.1 }));
        break;
      case 'win':
        this.fanfare();
        break;
    }
  }

  fanfare(): void {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((n, i) => this.tone(n, 0.22, { type: 'triangle', vol: 0.14, delay: i * 0.09 }));
    this.tone(1568, 0.8, { type: 'sine', vol: 0.12, delay: notes.length * 0.09 });
  }

  /**
   * Galaxy warp spool: a rising whoosh (swept band-passed noise) over a
   * climbing detuned saw pair that swells into the punch `dur` seconds later.
   */
  warpRiser(dur: number): void {
    if (!this.ok('warp', 0.5)) return;
    const d = Math.max(0.3, dur);
    this.noiseBurst(d + 0.08, { type: 'bandpass', freq: 300, to: 5200, q: 2.5, vol: 0.16, attack: d * 0.85 });
    this.tone(70, d, { type: 'sawtooth', vol: 0.05, to: 560, attack: d * 0.9 });
    this.tone(70, d, { type: 'sawtooth', vol: 0.05, to: 560, attack: d * 0.9, detune: 18 });
    this.tone(140, d, { type: 'sine', vol: 0.07, to: 1120, attack: d * 0.9 });
  }

  /** Galaxy warp punch: a deep sub drop, a low noise blast and a bright shimmer. */
  warpBoom(): void {
    this.tone(95, 1.3, { type: 'sine', vol: 0.32, to: 28 });
    this.tone(190, 0.5, { type: 'triangle', vol: 0.1, to: 60 });
    this.noiseBurst(1.1, { freq: 1600, to: 50, vol: 0.4 });
    this.noiseBurst(0.35, { type: 'highpass', freq: 5000, to: 2500, vol: 0.08, delay: 0.03 });
    [1318, 1760, 2637].forEach((n, i) => this.tone(n, 0.7, { type: 'sine', vol: 0.035, delay: 0.05 + i * 0.04 }));
  }

  /** Every ultimate opens with the same hit, then gets its own signature. */
  private ult(id: UltId): void {
    this.tone(110, 0.9, { type: 'sine', vol: 0.3, to: 34 });
    this.noiseBurst(0.5, { type: 'bandpass', freq: 400, to: 5200, q: 1.4, vol: 0.28 });
    [523, 784, 1046, 1568].forEach((n, i) => this.tone(n, 0.5, { type: 'sawtooth', vol: 0.04, delay: i * 0.035 }));
    if (id === 'timeout') {
      this.tone(1760, 1.1, { type: 'sine', vol: 0.12, to: 110 });
      for (let i = 0; i < 4; i++) this.tone(2093, 0.05, { type: 'square', vol: 0.03, delay: 0.5 + i * 0.9 });
    } else if (id === 'hug') {
      this.tone(70, 1.25, { type: 'sawtooth', vol: 0.09, to: 420, attack: 1.1 });
      this.noiseBurst(1.3, { type: 'bandpass', freq: 300, to: 3000, q: 2, vol: 0.2, attack: 1.1 });
    } else if (id === 'ram') this.tone(82, 3.6, { type: 'sawtooth', vol: 0.06, to: 165 });
    else if (id === 'reddot') for (let i = 0; i < 9; i++) this.tone(1200 + (i % 3) * 260, 0.07, { type: 'sine', vol: 0.05, to: 1700 + (i % 2) * 300, delay: 0.2 + i * 0.34 });
    // Round and round, faster and higher: one whoosh a turn.
    else if (id === 'swing') for (let i = 0; i < 5; i++) this.noiseBurst(0.5, { type: 'bandpass', freq: 260 + i * 70, to: 700 + i * 220, q: 2.2, vol: 0.2, attack: 0.25, delay: 0.1 + i * 0.68 });
    else if (id === 'finale') for (let i = 0; i < 12; i++) this.tone(660 + (i % 4) * 165, 0.12, { type: 'square', vol: 0.025, delay: i * 0.24 });
  }

  /** A very contented engine. */
  purr(): void {
    for (let i = 0; i < 20; i++) this.tone(i % 10 < 5 ? 62 : 54, 0.05, { type: 'sawtooth', vol: 0.055, delay: i * 0.042 });
    this.noiseBurst(0.85, { type: 'bandpass', freq: 240, to: 180, q: 1.5, vol: 0.07, attack: 0.15 });
  }

  /** A card leaves the ship. */
  airlock(): void {
    this.tone(150, 0.12, { type: 'square', vol: 0.09, to: 70 });
    this.noiseBurst(0.7, { type: 'bandpass', freq: 2600, to: 240, q: 1.2, vol: 0.3, attack: 0.03 });
  }

  rankUp(): void {
    [392, 523, 659, 784, 1046].forEach((n, i) => this.tone(n, 0.3, { type: 'square', vol: 0.05, delay: i * 0.07 }));
    this.tone(1318, 0.9, { type: 'triangle', vol: 0.12, delay: 0.38 });
  }

  /** Tells the band what the run is like. `intensity` is 0..1, how hectic it is. */
  follow(w: World, intensity: number): void {
    this.countDown(untilDawn(w));
    if (w.party) {
      this.music?.follow({ song: PARTY_SONGS[w.party.id], tier: 1 + Math.round(intensity * 3), hurt: false }, intensity);
      return;
    }
    const b = w.boss && !w.boss.dead ? w.boss : null;
    const song: SongId = b ? (b.kind === 'facetius' ? 'poem' : b.kind === 'metronome' ? 'waltz' : 'gate') : SECTOR_SONGS[w.sector] ?? 'throne';
    this.music?.follow({ song, tier: comboTier(w.combo), hurt: !!b && b.hp < b.maxHp / 2 }, intensity);
  }

  /** The last seconds before the light holds, out loud. */
  private countDown(left: number | null): void {
    const n = left ?? Infinity, was = this.left;
    this.left = n;
    if (!this.ctx || n >= was || n > DAWN.count || n < 1) return;
    const last = n <= 3;
    this.to = this.sfx;
    this.stepAside(0.6, 0.25);
    this.tone(last ? 784 : 523, last ? 0.34 : 0.18, { type: 'square', vol: last ? 0.17 : 0.12 });
    this.tone(last ? 392 : 262, 0.26, { type: 'triangle', vol: 0.24 });
    this.tone(96, 0.24, { type: 'sine', vol: 0.36, to: 42 });
    // Something is coming up behind the horizon.
    if (n === 3) this.noiseBurst(3, { type: 'bandpass', freq: 220, to: 5200, q: 1.2, vol: 0.2 });
  }

  /** Turns simulation events into sound. */
  consume(events: readonly GameEvent[]): void {
    if (!this.ctx) return;
    this.killsThisFrame = 0;
    for (const ev of events) {
      this.to = crowded(ev) ? this.crowd : this.sfx;
      const cue = CUES[ev.t];
      if (cue) this.stepAside(...cue);
      switch (ev.t) {
        case 'shoot':
          if (ev.weapon === 'pulse' && this.ok('pulse', 0.07)) this.tone(1320, 0.05, { type: 'square', vol: 0.025, to: 880 });
          else if (ev.weapon === 'seeker' && this.ok('seeker', 0.1)) this.noiseBurst(0.15, { type: 'bandpass', freq: 900, to: 2400, q: 3, vol: 0.12 });
          else if (ev.weapon === 'mines' && this.ok('mines', 0.1)) this.tone(300, 0.08, { type: 'square', vol: 0.04 });
          else if (ev.weapon === 'lance' && this.ok('lance', 0.1)) this.tone(220, 0.3, { type: 'sawtooth', vol: 0.06, to: 880 });
          else if (ev.weapon === 'disc' && this.ok('disc', 0.12)) this.noiseBurst(0.28, { type: 'bandpass', freq: 2200, to: 700, q: 4, vol: 0.13 });
          else if (ev.weapon === 'buoys' && this.ok('buoys', 0.2)) {
            this.tone(392, 0.07, { type: 'square', vol: 0.035 });
            this.tone(587, 0.1, { type: 'square', vol: 0.03, delay: 0.07 });
          } else if (ev.weapon === 'starfall' && this.ok('starfall', 0.15)) this.tone(2350, 0.4, { type: 'sine', vol: 0.035, to: 700 });
          break;
        case 'hit':
          if (this.ok('hit', 0.035)) this.noiseBurst(0.03, { type: 'highpass', freq: 3000, vol: ev.crit ? 0.12 : 0.06 });
          if (ev.crit && this.ok('crit', 0.06)) this.tone(2400, 0.05, { type: 'square', vol: 0.03 });
          break;
        case 'kill':
          this.killsThisFrame++;
          if (ev.boss) {
            this.noiseBurst(1.6, { freq: 900, to: 60, vol: 0.6 });
            this.tone(110, 1.2, { type: 'sawtooth', vol: 0.2, to: 30 });
            this.fanfare();
          } else if (ev.elite) {
            this.noiseBurst(0.5, { freq: 1200, to: 100, vol: 0.35 });
            this.tone(196, 0.4, { type: 'square', vol: 0.08, to: 98 });
            this.tone(1568, 0.3, { type: 'triangle', vol: 0.1, delay: 0.05 });
          } else if (this.killsThisFrame <= 3 && this.ok('kill', 0.028)) {
            this.music?.pluck();
            const p = 0.85 + Math.random() * 0.3;
            this.tone(320 * p, 0.09, { type: 'sine', vol: 0.12, to: 70 });
            this.noiseBurst(0.06, { freq: 2400, to: 400, vol: 0.06 });
          }
          break;
        case 'pickup':
          if (ev.kind === 'xp') {
            const now = this.ctx.currentTime;
            if (now - this.lastPickup > 0.45) this.pickupIdx = 0;
            this.lastPickup = now;
            if (this.ok('xp', 0.032)) {
              const f = PICKUP_SCALE[Math.min(PICKUP_SCALE.length - 1, this.pickupIdx)]!;
              this.tone(f, 0.09, { type: 'sine', vol: 0.07 });
              this.pickupIdx++;
              if (this.pickupIdx >= PICKUP_SCALE.length) this.pickupIdx = PICKUP_SCALE.length - 4;
            }
          } else if (ev.kind === 'core') {
            this.tone(988, 0.08, { type: 'square', vol: 0.06 });
            this.tone(1318, 0.25, { type: 'square', vol: 0.06, delay: 0.07 });
          } else if (ev.kind === 'heart') {
            this.tone(523, 0.2, { type: 'triangle', vol: 0.12 });
            this.tone(659, 0.3, { type: 'triangle', vol: 0.12, delay: 0.08 });
          } else if (ev.kind === 'cache') {
            [784, 988, 1175, 1568, 1976].forEach((n, i) => this.tone(n, 0.18, { type: 'triangle', vol: 0.1, delay: i * 0.05 }));
          }
          break;
        case 'jackpot': {
          // Reels spin up, then every bell at once; the big one goes round twice.
          const reel = [523, 659, 784, 1046, 1318, 1568];
          for (let round = 0; round < ev.n - 1; round++) {
            reel.forEach((n, i) => this.tone(n * (1 + round * 0.122), 0.12, { type: 'square', vol: 0.045, delay: round * 0.42 + i * 0.055 }));
          }
          [1046, 1318, 1568, 2093].forEach((n) => this.tone(n, 0.9, { type: 'triangle', vol: 0.09, delay: (ev.n - 1) * 0.42 }));
          break;
        }
        case 'resonance':
          [392, 587, 880].forEach((n, i) => {
            this.tone(n, 1.1, { type: 'sine', vol: 0.12, delay: i * 0.1 });
            this.tone(n * 1.005, 1.1, { type: 'triangle', vol: 0.06, delay: i * 0.1 });
          });
          break;
        case 'evolve':
        case 'fusion': {
          // Two notes slide into one while the run holds its breath, and the song starts over with it.
          const [chord, at] = [ev.t === 'fusion' ? [659, 988, 1318, 1976] : [523, 784, 1046, 1568], UNVEIL.hold];
          this.tone(chord[0]! / 2, at, { type: 'sawtooth', vol: 0.08, to: chord[0]! });
          this.tone(chord[0]! * 2, at, { type: 'sawtooth', vol: 0.05, to: chord[0]! });
          this.noiseBurst(at, { type: 'bandpass', freq: 300, to: 5200, q: 1.6, vol: 0.2 });
          chord.forEach((n, i) => this.tone(n, 1.4, { type: 'triangle', vol: 0.11, delay: at + i * 0.03 }));
          this.tone(98, 0.8, { type: 'sine', vol: 0.4, to: 36, delay: at });
          this.noiseBurst(0.8, { type: 'lowpass', freq: 2600, to: 90, vol: 0.34, delay: at });
          this.music?.drop();
          break;
        }
        case 'fusionfx':
          if (ev.id === 'carousel') this.noiseBurst(0.35, { type: 'bandpass', freq: 900, to: 3200, q: 3, vol: 0.12 });
          else this.tone(160, 1.2, { type: 'sine', vol: 0.2, to: 34 });
          break;
        case 'tagteam':
          // Two ships hum a fifth apart, and the band lands with them.
          [110, 165, 220].slice(0, ev.pids.length).forEach((n) => this.tone(n, 1.6, { type: 'sawtooth', vol: 0.07, to: n * 2 }));
          [523, 784, 1046, 1318, 1568].forEach((n, i) => this.tone(n, 0.35, { type: 'square', vol: 0.05, delay: 0.08 + i * 0.05 }));
          this.music?.drop();
          break;
        case 'tagend':
          if (ev.r <= 0) this.tone(440, 0.25, { type: 'triangle', vol: 0.12, to: 110 });
          else {
            this.tone(98, 1, { type: 'sine', vol: 0.4, to: 30 });
            this.noiseBurst(0.8, { type: 'lowpass', freq: 2400, to: 80, vol: 0.4 });
          }
          break;
        case 'loop':
          this.noiseBurst(0.5, { type: 'lowpass', freq: 2600, to: 160, vol: 0.32 });
          if (ev.n >= 5) [784, 988, 1318].forEach((n, i) => this.tone(n, 0.22, { type: 'triangle', vol: 0.08, delay: i * 0.05 }));
          break;
        case 'levelup':
          [523, 659, 784, 1046].forEach((n, i) => this.tone(n, 0.16, { type: 'triangle', vol: 0.13, delay: i * 0.055 }));
          this.tone(1568, 0.4, { type: 'sine', vol: 0.08, delay: 0.22 });
          break;
        case 'dash':
          // Swells for a moment before it goes, or it would only be a tick.
          this.noiseBurst(0.42, { type: 'bandpass', freq: 420, to: 3000, q: 1, vol: 0.42, attack: 0.05 });
          this.tone(210, 0.2, { type: 'triangle', vol: 0.16, to: 70 });
          break;
        case 'dashready':
          this.tone(1760, 0.09, { type: 'sine', vol: 0.11 });
          break;
        case 'perfect':
          this.tone(1318, 0.5, { type: 'sine', vol: 0.16 });
          this.tone(1976, 0.6, { type: 'sine', vol: 0.12, delay: 0.03 });
          this.tone(2637, 0.4, { type: 'triangle', vol: 0.06, delay: 0.06 });
          break;
        case 'shave': {
          // A row of near misses climbs the scale.
          const now = this.ctx.currentTime;
          this.shaveN = ev.pid === this.shavePid && now - this.shaveAt < 1.6 ? Math.min(12, this.shaveN + 1) : 0;
          this.shavePid = ev.pid;
          this.shaveAt = now;
          if (this.ok('shave', 0.03)) this.tone(740 * 2 ** (SHAVE_SCALE[this.shaveN % 5]! / 12 + Math.floor(this.shaveN / 5)), 0.09, { type: 'triangle', vol: 0.09 });
          break;
        }
        case 'comet': {
          // A mallet on ice: a thump, then glass that rings higher with every hit in a row.
          const up = 1.122 ** ((ev.n - 1) * 2);
          this.tone(190, 0.22, { type: 'sine', vol: 0.3, to: 52 });
          this.noiseBurst(0.35, { type: 'bandpass', freq: 900, to: 3600, q: 1.2, vol: 0.16 });
          [1046, 1568, 2349].forEach((f, i) => this.tone(f * up, 0.4 - i * 0.08, { type: 'triangle', vol: 0.09 - i * 0.02, delay: i * 0.012 }));
          break;
        }
        case 'cometkill':
          // Pins: every hull it takes with it is a step up the scale.
          if (this.ok('cometkill', 0.028)) {
            const n = Math.min(19, ev.n - 1);
            this.tone(392 * 2 ** (SHAVE_SCALE[n % 5]! / 12 + Math.floor(n / 5)), 0.13, { type: 'triangle', vol: 0.11 });
          }
          break;
        case 'cometback':
          this.tone(660 * 1.122 ** ev.n, 0.16, { type: 'square', vol: 0.07, to: 495 * 1.122 ** ev.n });
          this.tone(330, 0.7, { type: 'sine', vol: 0.05, to: 880, attack: 0.2 });
          break;
        case 'gaslit':
          // A breath in...
          this.noiseBurst(0.6, { type: 'bandpass', freq: 300, to: 2400, q: 1.4, vol: 0.16, attack: 0.5 });
          break;
        case 'gasend':
          // ...and all of it out again.
          this.noiseBurst(0.7, { type: 'lowpass', freq: 1400, to: 120, q: 0.7, vol: 0.34 });
          this.tone(110, 0.55, { type: 'sine', vol: 0.34, to: 34 });
          break;
        case 'swallow':
          if (this.ok('swallow', 0.05)) {
            const n = Math.min(14, ev.n - 1);
            this.tone(330 / 2 ** (SHAVE_SCALE[n % 5]! / 12 + Math.floor(n / 5)), 0.16, { type: 'sine', vol: 0.12, to: 60 });
          }
          break;
        case 'holeend':
          this.tone(48, 0.6, { type: 'sine', vol: 0.3, to: 150 });
          this.noiseBurst(0.35, { type: 'lowpass', freq: 200, to: 1600, q: 0.8, vol: 0.18 });
          break;
        case 'sling':
          this.tone(260, 0.4, { type: 'sawtooth', vol: 0.06, to: 1040 });
          this.noiseBurst(0.35, { type: 'bandpass', freq: 700, to: 3200, q: 1.2, vol: 0.1 });
          break;
        case 'thunder':
          this.noiseBurst(0.09, { type: 'highpass', freq: 3000, vol: 0.24 });
          this.noiseBurst(0.9, { type: 'lowpass', freq: 700, to: 90, q: 0.6, vol: 0.26, delay: 0.04 });
          break;
        case 'charged':
          [523, 784, 1046, 1568].forEach((f, i) => this.tone(f, 0.2, { type: 'square', vol: 0.05, delay: 0.05 + i * 0.05 }));
          break;
        case 'cometburst':
          this.noiseBurst(0.4, { type: 'highpass', freq: 2600, to: 6000, q: 0.8, vol: 0.14 });
          [2637, 3136, 2093].forEach((f, i) => this.tone(f, 0.25, { type: 'sine', vol: 0.05, delay: 0.03 + i * 0.045 }));
          break;
        case 'clang':
          if (this.ok('clang', 0.06)) {
            // A great big ball of iron: two notes that never quite agree, lower and longer the harder it lands.
            const k = Math.min(1, ev.v / 1500);
            this.tone(430 - 130 * k, 0.16 + 0.3 * k, { type: 'triangle', vol: 0.05 + 0.13 * k, to: 400 - 130 * k });
            this.tone(1187 - 300 * k, 0.1 + 0.24 * k, { type: 'sine', vol: 0.02 + 0.06 * k });
            this.noiseBurst(0.05 + 0.08 * k, { type: 'bandpass', freq: 1500 - 700 * k, q: 0.9, vol: 0.05 + 0.22 * k });
          }
          break;
        case 'grown':
          // One step deeper for every size.
          [196, 262, 330].forEach((f, i) => this.tone(f / (1 + 0.12 * ev.step), 0.3, { type: 'square', vol: 0.055, delay: i * 0.08 }));
          this.tone(70 - 6 * ev.step, 0.8, { type: 'sine', vol: 0.26, to: 34 });
          break;
        case 'thrown':
          if (ev.n >= BALL.full) [523, 659, 784].forEach((f, i) => this.tone(f * (ev.n >= BALL.full * 2 ? 1.5 : 1), 0.18, { type: 'square', vol: 0.045, delay: i * 0.06 }));
          break;
        case 'parade':
          // The parade's own march, played back at them.
          ([[784, 0], [784, 0.09], [784, 0.18], [1047, 0.27], [1319, 0.42]] as const).forEach(([f, delay]) => this.tone(f, 0.16, { type: 'square', vol: 0.045, delay }));
          break;
        case 'cometend':
          if (ev.kills >= STRIKE) [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.24, { type: 'square', vol: 0.045, delay: 0.1 + i * 0.07 }));
          break;
        case 'ultready':
          [784, 1175, 1568].forEach((n, i) => this.tone(n, 0.4, { type: 'triangle', vol: 0.14, delay: i * 0.07 }));
          break;
        case 'ult':
          this.music?.drop();
          this.ult(ev.id);
          break;
        case 'ultend':
          if (ev.id === 'hug') {
            this.noiseBurst(0.9, { freq: 1800, to: 50, vol: 0.5 });
            this.tone(90, 0.9, { type: 'sine', vol: 0.32, to: 28 });
          } else if (ev.id === 'reddot') {
            // A very large paw, then a very small opinion.
            this.noiseBurst(0.6, { freq: 700, to: 40, vol: 0.55 });
            this.tone(120, 0.7, { type: 'sine', vol: 0.36, to: 30 });
            this.tone(520, 0.32, { type: 'triangle', vol: 0.09, to: 780, delay: 0.42 });
          } else if (ev.id === 'swing') {
            this.noiseBurst(0.8, { freq: 1100, to: 40, vol: 0.55 });
            this.tone(104, 0.9, { type: 'sine', vol: 0.36, to: 28 });
            [311, 466, 831].forEach((f, i) => this.tone(f, 1.1, { type: 'triangle', vol: 0.07, delay: i * 0.012, to: f * 0.97 }));
          } else if (ev.id === 'timeout') this.tone(220, 0.35, { type: 'triangle', vol: 0.12, to: 880 });
          break;
        case 'hurt':
          this.tone(150, 0.5, { type: 'sine', vol: 0.4, to: 42 });
          this.tone(196, 0.45, { type: 'sawtooth', vol: 0.2, to: 62 });
          this.noiseBurst(0.4, { freq: 1500, to: 200, vol: 0.32 });
          break;
        case 'shieldbreak':
          this.tone(1200, 0.4, { type: 'triangle', vol: 0.2, to: 300 });
          this.noiseBurst(0.3, { type: 'highpass', freq: 2000, vol: 0.18 });
          break;
        case 'combo': {
          // Three steps of the pickup scale, one higher for every tier.
          for (let i = 0; i < 3; i++) {
            this.tone(PICKUP_SCALE[Math.min(PICKUP_SCALE.length - 1, ev.tier + i * 2)]! / 2, 0.3 + i * 0.07, { type: i < 2 ? 'sawtooth' : 'triangle', vol: i < 2 ? 0.05 : 0.1, delay: i * 0.03 });
          }
          this.noiseBurst(0.25, { type: 'bandpass', freq: 800, to: 4000, q: 2, vol: 0.1 });
          break;
        }
        case 'combobreak':
          if (ev.combo >= 40) this.music?.fall();
          if (ev.combo >= 10) this.tone(440, 0.4, { type: 'triangle', vol: 0.16, to: 220 });
          break;
        case 'milestone':
          this.tone(220, 0.6, { type: 'sawtooth', vol: 0.08, to: 880 });
          [880, 1046, 1318].forEach((n, i) => this.tone(n, 0.3, { type: 'triangle', vol: 0.1, delay: 0.2 + i * 0.06 }));
          break;
        case 'boss':
          if (!this.ok('boss', 1)) break;
          // Something very large comes down, and then the alarm has seen it as well.
          this.noiseBurst(ENTRANCE.land, { type: 'lowpass', freq: 200, to: 2400, vol: 0.2 });
          this.tone(110, 1.1, { type: 'sine', vol: 0.5, to: 30, delay: ENTRANCE.land });
          this.tone(55, 1.3, { type: 'sawtooth', vol: 0.16, to: 41, delay: ENTRANCE.land });
          this.noiseBurst(0.9, { type: 'lowpass', freq: 1800, to: 70, vol: 0.4, delay: ENTRANCE.land });
          for (let i = 0; i < 3; i++) {
            this.tone(440, 0.32, { type: 'sawtooth', vol: 0.13, delay: 0.5 + i * 0.6 });
            this.tone(330, 0.32, { type: 'sawtooth', vol: 0.13, delay: 0.8 + i * 0.6 });
          }
          if (ev.bell) this.toll(392, 0.07, 1.9);
          break;
        case 'bell':
          this.noiseBurst(0.7, { freq: 2600, to: 200, vol: 0.22 });
          [0, 0.34, 0.68].forEach((delay, i) => this.toll(523, 0.13 + i * 0.03, delay));
          break;
        case 'death':
          this.tone(440, 1.2, { type: 'sawtooth', vol: 0.15, to: 40 });
          this.noiseBurst(1, { freq: 1500, to: 80, vol: 0.35 });
          break;
        // Co-op: down falls away, back climbs the same notes, and the last captain gets a heartbeat.
        case 'downed':
          [587, 440, 294].forEach((n, i) => this.tone(n, 0.26, { type: 'triangle', vol: 0.16, delay: i * 0.13 }));
          this.noiseBurst(0.5, { freq: 700, to: 90, vol: 0.3 });
          break;
        case 'revived':
          [294, 440, 587, 880].forEach((n, i) => this.tone(n, 0.24, { type: 'triangle', vol: 0.14, delay: i * 0.08 }));
          break;
        case 'laststand':
          for (let i = 0; i < 3; i++) {
            this.tone(74, 0.16, { type: 'sine', vol: 0.4, to: 48, delay: 0.45 + i * 0.7 });
            this.tone(74, 0.14, { type: 'sine', vol: 0.28, to: 48, delay: 0.63 + i * 0.7 });
          }
          break;
        case 'party':
          this.partyCue(ev.e, ev.n);
          break;
        case 'overboard':
          this.tone(520, 0.7, { type: 'sawtooth', vol: 0.14, to: 55 });
          this.noiseBurst(0.6, { freq: 1800, to: 120, vol: 0.32 });
          [740, 494].forEach((n, i) => this.tone(n, 0.22, { type: 'square', vol: 0.05, delay: 0.25 + i * 0.16 }));
          break;
        case 'cooling': {
          // Two knocks, closer to the wire each time.
          const near = 1 - ev.left / OVERBOARD.time;
          this.tone(70 + 30 * near, 0.12, { type: 'sine', vol: 0.3 + 0.2 * near, to: 45 });
          this.tone(620 + 380 * near, 0.05, { type: 'square', vol: 0.035 + 0.03 * near });
          break;
        }
        case 'bump':
          this.tone(150, 0.14, { type: 'triangle', vol: 0.2, to: 70 });
          break;
        case 'caught':
          this.noiseBurst(0.35, { freq: 300, to: 3200, vol: 0.22 });
          [196, 294, 392, 587, 784, 1175].forEach((n, i) => this.tone(n, 0.42, { type: 'triangle', vol: 0.12, delay: i * 0.045 }));
          break;
        case 'revive':
          [262, 330, 392, 523, 659, 784].forEach((n, i) => this.tone(n, 0.4, { type: 'triangle', vol: 0.1, delay: i * 0.05 }));
          break;
        case 'ring':
          if (this.ok('ring', 0.15)) this.tone(130, 0.35, { type: 'sine', vol: 0.18, to: 45 });
          break;
        case 'arc':
          if (this.ok('arc', 0.06)) {
            this.tone(180 + Math.random() * 120, 0.09, { type: 'square', vol: 0.05, to: 1200 });
            this.noiseBurst(0.08, { type: 'highpass', freq: 4000, vol: 0.08 });
          }
          break;
        case 'swat':
          if (this.ok('swat', 0.06)) this.tone(2200, 0.05, { type: 'triangle', vol: 0.05, to: 3000 });
          break;
        case 'explode':
          if (this.ok('explode', 0.05)) this.noiseBurst(0.3, { freq: 900, to: 90, vol: 0.28 });
          break;
        case 'elite':
          this.tone(98, 0.8, { type: 'sawtooth', vol: 0.08, to: 73 });
          break;
        case 'wardbreak':
          this.tone(1660, 0.35, { type: 'triangle', vol: 0.12, to: 620 });
          this.noiseBurst(0.22, { type: 'highpass', freq: 2600, vol: 0.14 });
          break;
        case 'needle':
          this.tone(2400, 0.16, { type: 'sawtooth', vol: 0.07, to: 260 });
          this.noiseBurst(0.12, { type: 'highpass', freq: 3200, vol: 0.12 });
          break;
        case 'domebreak':
          this.tone(1320, 0.3, { type: 'sine', vol: 0.1, to: 330 });
          this.noiseBurst(0.18, { type: 'highpass', freq: 3000, vol: 0.09 });
          break;
        case 'inhale':
          this.tone(52, 1.7, { type: 'sawtooth', vol: 0.12, to: 210 });
          this.noiseBurst(1.6, { type: 'bandpass', freq: 500, vol: 0.1 });
          break;
        case 'beat':
          // Tick, tick, tick, TOCK.
          this.music?.sync();
          this.tone(ev.accent ? 740 : 1480, 0.06, { type: 'square', vol: ev.accent ? 0.13 : 0.08 });
          if (ev.accent) this.tone(110, 0.3, { type: 'sine', vol: 0.2, to: 55 });
          break;
        case 'verse':
          // A harpsichord flourish nobody asked for.
          [523, 659, 784, 1047, 988, 784].forEach((n, i) => this.tone(n, 0.22, { type: 'sawtooth', vol: 0.06, delay: i * 0.085 }));
          break;
        case 'verseline': {
          // Each lane has its own note, so the rhyme scheme can be flown by ear.
          const f = ev.letter === 'A' ? 392 : 587;
          this.tone(f, 0.34, { type: 'square', vol: 0.09 });
          this.tone(f / 2, 0.4, { type: 'triangle', vol: 0.15 });
          if (ev.last) this.tone(f * 2, 0.5, { type: 'triangle', vol: 0.09, delay: 0.1 });
          break;
        }
        case 'heckle':
          if (ev.sulk) [311, 294, 277, 262].forEach((n, i) => this.tone(n, i === 3 ? 0.7 : 0.26, { type: 'sawtooth', vol: 0.1, delay: i * 0.24, to: i === 3 ? 233 : n }));
          else this.tone(150, 0.45, { type: 'sawtooth', vol: 0.2, to: 95 });
          break;
        case 'applause':
          for (let i = 0; i < 14; i++) this.noiseBurst(0.05, { type: 'bandpass', freq: 1400 + (i % 4) * 350, q: 1.2, vol: 0.1, delay: i * 0.07 + (i % 3) * 0.018 });
          break;
        case 'rout':
          [330, 262, 196].forEach((n, i) => this.tone(n, 0.25, { type: 'sawtooth', vol: 0.07, delay: i * 0.09 }));
          break;
        case 'blast':
          if (this.ok('blast', 0.06)) {
            const small = ev.kind === 'meteor';
            this.noiseBurst(small ? 0.35 : 0.6, { freq: small ? 900 : 1300, to: 60, vol: small ? 0.24 : 0.42 });
            this.tone(small ? 95 : 75, 0.45, { type: 'sine', vol: small ? 0.14 : 0.26, to: 32 });
          }
          break;
        case 'routes':
          // Two doors, two notes.
          this.tone(523, 0.5, { type: 'triangle', vol: 0.11 });
          this.tone(784, 0.7, { type: 'triangle', vol: 0.11, delay: 0.22 });
          break;
        case 'route':
          this.noiseBurst(0.7, { type: 'bandpass', freq: 300, to: 4200, q: 2, vol: 0.18 });
          [392, 523, 659, 1047].forEach((n, i) => this.tone(n, 0.3, { type: 'triangle', vol: 0.12, delay: 0.12 + i * 0.07 }));
          break;
        case 'lunches':
          // The galley bell.
          for (let i = 0; i < 2; i++) this.tone(1568, 0.5, { type: 'sine', vol: 0.1, delay: i * 0.16 });
          break;
        case 'lunch':
          // The clasps, the lid, and a happy little chord.
          for (let i = 0; i < 2; i++) this.noiseBurst(0.05, { type: 'highpass', freq: 4200, q: 1, vol: 0.14, delay: i * 0.07 });
          [523, 784, 988, 1319].forEach((n, i) => this.tone(n, 0.26, { type: 'triangle', vol: 0.12, delay: 0.16 + i * 0.06 }));
          break;
        case 'signal':
          // Three radio pips, then the channel opens.
          for (let i = 0; i < 3; i++) this.tone(1175, 0.08, { type: 'square', vol: 0.09, delay: i * 0.11 });
          this.tone(1568, 0.4, { type: 'triangle', vol: 0.18, delay: 0.36 });
          break;
        case 'mate':
          // A hatch, a chord, and whatever the new friend says first.
          this.noiseBurst(0.35, { type: 'highpass', freq: 5200, to: 1800, q: 1, vol: 0.12 });
          [523, 659, 784, 1047, 1319].forEach((n, i) => this.tone(n, 0.3, { type: 'triangle', vol: 0.12, delay: 0.1 + i * 0.07 }));
          if (ev.id === 'crumb') {
            this.tone(620, 0.16, { type: 'triangle', vol: 0.16, to: 1040, delay: 0.62 });
            this.tone(1040, 0.3, { type: 'triangle', vol: 0.15, to: 560, delay: 0.77 });
          }
          break;
        case 'mateact':
          if (ev.id === 'marge') this.tone(156, 0.32, { type: 'sawtooth', vol: 0.08, to: 147 });
          else if (ev.id === 'nana') this.tone(1319, 0.16, { type: 'sine', vol: 0.1, to: 1760 });
          else if (ev.id === 'moss') for (let i = 0; i < 2; i++) this.tone(1760, 0.09, { type: 'triangle', vol: 0.07, delay: i * 0.12 });
          else if (ev.id === 'deejay') this.noiseBurst(0.28, { type: 'bandpass', freq: 900, to: 2600, q: 5, vol: 0.18 });
          break;
        case 'signalstep':
          if (ev.id === 'pod') this.noiseBurst(0.22, { type: 'highpass', freq: 3200, to: 6400, q: 1, vol: 0.16 });
          this.tone(587 * Math.pow(1.122, ev.n * 2), 0.22, { type: 'triangle', vol: 0.14 });
          this.tone(1175 * Math.pow(1.122, ev.n * 2), 0.28, { type: 'sine', vol: 0.07, delay: 0.04 });
          break;
        case 'signalend':
          if (ev.ok) [659, 784, 988, 1318, 1568].forEach((n, i) => this.tone(n, 0.22, { type: 'triangle', vol: 0.11, delay: i * 0.06 }));
          else this.tone(392, 0.4, { type: 'triangle', vol: 0.08, to: 247 });
          break;
        case 'medal':
          [784, 988, 1175].slice(0, ev.medal).forEach((n, i) => {
            this.tone(n, 0.34, { type: 'triangle', vol: 0.13, delay: i * 0.09 });
            this.tone(n * 2, 0.4, { type: 'sine', vol: 0.05, delay: i * 0.09 + 0.02 });
          });
          break;
        case 'trialend':
          // A referee's whistle, unless the hull already had the last word.
          if (ev.time || ev.done) for (let i = 0; i < 2; i++) this.tone(2350, i ? 0.42 : 0.12, { type: 'square', vol: 0.045, delay: i * 0.18 });
          break;
        case 'surge':
          this.tone(110, 1, { type: 'sawtooth', vol: 0.07, to: 220 });
          break;
        case 'bomb':
          this.noiseBurst(1.2, { freq: 2000, to: 50, vol: 0.5 });
          this.tone(80, 0.8, { type: 'sine', vol: 0.3, to: 30 });
          break;
        case 'magnet':
          this.tone(300, 0.5, { type: 'sine', vol: 0.12, to: 1800 });
          break;
        case 'newbest':
          this.fanfare();
          break;
        case 'victory':
          this.tone(65, 2.4, { type: 'sine', vol: 0.45, to: 32 });
          this.noiseBurst(2.4, { type: 'lowpass', freq: 5200, to: 120, vol: 0.3 });
          // A great bright chord that opens while the light rolls out, and then the brass.
          [262, 392, 523, 659, 784, 1046].forEach((n, i) => this.tone(n, 3, { type: i % 2 ? 'triangle' : 'sawtooth', vol: i % 2 ? 0.09 : 0.035, delay: i * 0.05 }));
          this.music?.drop();
          this.fanfare();
          this.rankUp();
          break;
        case 'enemyshoot':
          if (this.ok('eshoot', 0.09)) this.tone(520, 0.08, { type: 'triangle', vol: 0.035, to: 300 });
          break;
        case 'heal':
          break;
      }
    }
    this.to = this.sfx;
  }
}
