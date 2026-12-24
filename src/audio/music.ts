/**
 * The band: plays what score.ts writes, on synthesised instruments, and listens to the run. The combo decides who has
 * joined in, a captain or a new sector changes the song, an ultimate is a drop, and a broken combo goes under water.
 * Scheduling uses the standard look-ahead pattern for sample-accurate timing.
 */
import { METRONOME } from '../game/understudies';
import { SECTION, SONGS, chordAt, compose, ladder, type Note, type Scene } from './score';

const hz = (semi: number): number => 55 * Math.pow(2, semi / 12);
const AHEAD = 0.12;
const OPEN = 18000;
export type MusicMode = 'menu' | 'game';

interface Buses {
  pad: GainNode;
  bass: GainNode;
  arp: GainNode;
  stab: GainNode;
  lead: GainNode;
  drums: GainNode;
}

export class Music {
  private readonly ctx: BaseAudioContext;
  private readonly noise: AudioBuffer;
  private readonly bus: Buses;
  private readonly arpFilter: BiquadFilterNode;
  /** Everything passes this: closed while cards are picked or the game is paused. */
  private readonly mood: BiquadFilterNode;
  private readonly duck: GainNode;
  /** Dips on every kick, which is what makes it bounce. */
  private readonly pump: GainNode;
  private readonly echo: DelayNode;
  private timer: number | null = null;
  private nextTime = 0;
  private bar = 0;
  private step = 0;
  private scene: Scene = { song: 'menu', tier: 0, hurt: false };
  /** The scene asked for; a new song waits for the next beat. */
  private wanted: Scene = this.scene;
  private restart = false;
  private intensity = 0;
  private muffled = false;
  private beats: number[] = [];
  private pluckAt = 0;
  private pluckN = 0;
  /** Seconds in a bar of the waltz: the Metronome sets its own pace. */
  private waltzBar: number = METRONOME.tempo;
  playing = false;

  constructor(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer) {
    this.ctx = ctx;
    this.noise = noise;
    const gain = (to: AudioNode, v = 0): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    this.mood = ctx.createBiquadFilter();
    this.mood.type = 'lowpass';
    this.mood.frequency.value = OPEN;
    this.mood.Q.value = 0.5;
    this.mood.connect(out);
    this.duck = gain(this.mood, 1);
    this.pump = gain(this.duck, 1);
    this.bus = { pad: gain(this.pump), bass: gain(this.pump), arp: gain(this.pump), stab: gain(this.pump), lead: gain(this.duck), drums: gain(this.duck) };
    this.arpFilter = ctx.createBiquadFilter();
    this.arpFilter.type = 'lowpass';
    this.arpFilter.frequency.value = 1200;
    this.arpFilter.Q.value = 6;
    this.arpFilter.connect(this.bus.arp);
    // Three sixteenths later, once more and quieter.
    this.echo = ctx.createDelay(1);
    const back = gain(this.echo, 0.32);
    this.echo.connect(back);
    this.echo.connect(gain(this.duck, 0.3));
    this.bus.lead.connect(this.echo);
    this.bus.arp.connect(this.echo);
  }

  start(mode: MusicMode): void {
    this.wanted = { song: mode === 'menu' ? 'menu' : 'whorl', tier: 0, hurt: false };
    this.muffle(false);
    if (!this.playing) {
      this.playing = true;
      this.scene = this.wanted;
      this.bar = this.step = 0;
      this.nextTime = this.ctx.currentTime + 0.06;
      this.timer = window.setInterval(() => this.fill(this.ctx.currentTime + AHEAD), 25);
    }
    this.mix();
  }

  stop(): void {
    this.playing = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    for (const g of Object.values(this.bus) as GainNode[]) g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }

  /** What the run is like right now. `intensity` is 0..1, how hectic it is. */
  follow(scene: Scene, intensity: number): void {
    const near = Math.abs(intensity - this.intensity) < 0.03;
    const w = this.wanted;
    if (near && w.song === scene.song && w.tier === scene.tier && w.hurt === scene.hurt) return;
    if (!near) this.intensity = Math.max(0, Math.min(1, intensity));
    this.wanted = { ...scene };
    // Players join and leave at once; only the song itself waits for the beat.
    if (scene.song === this.scene.song) this.scene = this.wanted;
    this.mix();
  }

  /** Under water: the game is waiting for the player. */
  muffle(on: boolean): void {
    if (this.muffled === on) return;
    this.muffled = on;
    this.glide(this.mood.frequency, [[on ? 420 : OPEN, 0, on ? 0.07 : 0.16]]);
  }

  /** A long combo has gone: the lights dim for a moment. */
  fall(): void {
    if (!this.playing || this.muffled) return;
    this.glide(this.mood.frequency, [[260, 0, 0.05], [OPEN, 0.5, 0.3]]);
  }

  /** An ultimate: a breath of silence, and the song starts again from the top on the next beat, unless it only just did. */
  drop(): void {
    if (!this.playing) return;
    this.restart = this.bar >= SECTION / 4;
    this.glide(this.duck.gain, [[0.15, 0, 0.02], [1, 0.26, 0.04]]);
  }

  /** A kill, as a note of the chord being played, on the next sixteenth. Kills in a row climb. */
  pluck(): void {
    if (!this.playing || this.scene.song === 'menu') return;
    const six = this.sixteenth();
    let t = this.nextTime;
    while (t - six > this.ctx.currentTime + 0.004) t -= six;
    if (t < this.pluckAt + six * 0.5) return;
    const notes = ladder(chordAt(SONGS[this.scene.song], this.bar));
    // Up the ladder, then round and round its top.
    this.pluckN = t - this.pluckAt > six * 3 ? 0 : this.pluckN + 1;
    const i = this.pluckN < notes.length ? this.pluckN : notes.length - 4 + (this.pluckN % 4);
    this.pluckAt = t;
    this.voice(this.bus.lead, 'triangle', hz(notes[i]!), t, 0.16, 0.13, 0.002);
  }

  /** The Metronome struck: its bar begins here. */
  sync(): void {
    if (this.scene.song !== 'waltz') return;
    const len = this.scene.hurt ? METRONOME.tempoMad : METRONOME.tempo;
    this.waltzBar = len;
    // Where the bar nearest to now begins, going by what is scheduled.
    const start = this.nextTime - this.step * this.sixteenth();
    const off = ((((this.ctx.currentTime - start) % len) + len * 1.5) % len) - len / 2;
    // Whole steps by jumping in the bar, the rest by holding the next note back or bringing it forward.
    const six = len / 12;
    const jump = Math.round(off / six);
    this.step = (this.step - jump + 12) % 12;
    this.nextTime += off - jump * six;
  }

  /** Phase within the current beat (1 at the beat, decaying to 0). */
  beatPulse(): number {
    if (!this.playing) return 0;
    const now = this.ctx.currentTime;
    while (this.beats.length > 1 && this.beats[1]! <= now) this.beats.shift();
    const last = this.beats[0];
    if (last === undefined || last > now) return 0;
    return Math.pow(1 - Math.min(1, (now - last) / (this.sixteenth() * 4)), 4);
  }

  private sixteenth(): number {
    return this.scene.song === 'waltz' ? this.waltzBar / 12 : 15 / (SONGS[this.scene.song].bpm + (this.scene.hurt ? 6 : 0));
  }

  /** Moves a parameter from wherever it is through [value, seconds from now, time constant]. */
  private glide(p: AudioParam, to: readonly (readonly [number, number, number])[]): void {
    const t = this.ctx.currentTime;
    const v = p.value;
    p.cancelScheduledValues(t);
    p.setValueAtTime(v, t);
    for (const [value, at, tau] of to) p.setTargetAtTime(value, t + at, tau);
  }

  private mix(): void {
    const t = this.ctx.currentTime;
    const { song, tier, hurt } = this.wanted;
    const i = this.intensity;
    const heat = tier / 7;
    const menu = song === 'menu';
    const captain = song === 'gate' || song === 'waltz' || song === 'poem';
    const set = (g: GainNode, v: number): void => void g.gain.setTargetAtTime(v, t, 0.25);
    set(this.bus.pad, menu ? 0.5 : 0.3 - heat * 0.1);
    set(this.bus.bass, menu ? 0.18 : 0.44 + i * 0.12);
    set(this.bus.arp, menu ? 0.22 : 0.17 + heat * 0.14);
    set(this.bus.stab, 0.2 + heat * 0.12);
    set(this.bus.lead, menu ? 0 : 0.3);
    set(this.bus.drums, menu ? 0 : 0.34 + i * 0.16 + (captain ? 0.08 : heat * 0.08));
    this.arpFilter.frequency.setTargetAtTime(menu ? 900 : 1100 + heat * 2600 + i * 900 + (hurt ? 1200 : 0), t, 0.4);
  }

  /** Schedules everything that starts before `until`. */
  fill(until: number): void {
    // After a long freeze, carry on from now instead of playing the missed part at once.
    if (this.nextTime < this.ctx.currentTime - 0.2) this.nextTime = this.ctx.currentTime + 0.03;
    while (this.nextTime < until) {
      const song = this.wanted.song !== this.scene.song;
      if (this.step % 4 === 0 && (song || this.restart)) {
        const opening = this.scene.song === 'menu';
        this.scene = this.wanted;
        this.restart = false;
        this.bar = this.step = 0;
        if (!opening && this.scene.song !== 'menu') this.play({ part: 'crash', semi: 0, len: 12, vel: 1 }, this.nextTime);
      }
      const six = this.sixteenth();
      this.echo.delayTime.setValueAtTime(six * 3, this.nextTime);
      if (this.step % 4 === 0) {
        this.beats.push(this.nextTime);
        if (this.beats.length > 8) this.beats.shift();
      }
      for (const n of compose(this.scene, this.bar, this.step)) this.play(n, this.nextTime);
      this.nextTime += six;
      if (++this.step >= SONGS[this.scene.song].bar) {
        this.step = 0;
        // Long enough for every loop inside it to come out even.
        this.bar = (this.bar + 1) % (SECTION * 4);
      }
    }
  }

  private play(n: Note, t: number): void {
    const six = this.sixteenth();
    const dur = n.len * six;
    const f = hz(n.semi);
    const { bus } = this;
    switch (n.part) {
      case 'pad':
        this.voice(bus.pad, 'sawtooth', f, t, dur, 0.05 * n.vel, 0.4, 7);
        this.voice(bus.pad, 'sawtooth', f, t, dur, 0.05 * n.vel, 0.4, -7);
        break;
      case 'bass':
        this.voice(bus.bass, 'sawtooth', f, t, dur, 0.18 * n.vel, 0.003, 0, 600);
        break;
      case 'arp':
        this.voice(this.arpFilter, 'square', f, t, dur, 0.08 * n.vel, 0.002);
        break;
      case 'harp':
        // Plucked: a hard start and a long, thin ring.
        this.voice(bus.arp, 'sawtooth', f, t, 0.3, 0.09 * n.vel, 0.002, 0, 3200);
        this.voice(bus.arp, 'square', f * 2, t, 0.12, 0.025 * n.vel, 0.002);
        break;
      case 'lead':
        this.voice(bus.lead, 'sawtooth', f, t, dur * 0.95, 0.12 * n.vel, 0.012, 8, 1700);
        this.voice(bus.lead, 'sawtooth', f, t, dur * 0.95, 0.12 * n.vel, 0.012, -8, 1700);
        break;
      case 'stab':
        this.voice(bus.stab, 'sawtooth', f, t, dur, 0.09 * n.vel, 0.003, 11, 1900);
        this.voice(bus.stab, 'sawtooth', f, t, dur, 0.09 * n.vel, 0.003, -11, 1900);
        break;
      case 'kick':
        this.kick(t);
        this.pump.gain.setTargetAtTime(0.4, t, 0.008);
        this.pump.gain.setTargetAtTime(1, t + 0.05, 0.08);
        break;
      case 'snare':
        this.burst(t, 'bandpass', 1800, 0.8, 0.28 * n.vel, 0.16);
        break;
      case 'hat':
        this.burst(t, 'highpass', 7000, 1, 0.05 * n.vel, 0.04);
        break;
      case 'open':
        this.burst(t, 'highpass', 6200, 1, 0.065, 0.13);
        break;
      case 'tom':
        this.thump(t, f * 1.6, f * 0.8, 0.3 * n.vel, 0.2);
        break;
      case 'crash':
        this.burst(t, 'highpass', 4200, 0.7, 0.13 * n.vel, 1.3);
        break;
      case 'riser':
        this.burst(t, 'bandpass', 400, 2, 0.12 * n.vel, dur, 6500);
        break;
    }
  }

  private voice(dest: AudioNode, type: OscillatorType, freq: number, t: number, dur: number, vol: number, attack: number, detune = 0, cutoff = 0): void {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cutoff > 0) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(cutoff * 2.5, t);
      f.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + dur);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private kick(t: number): void {
    this.thump(t, 150, 42, 0.55, 0.3);
  }

  private thump(t: number, from: number, to: number, vol: number, dur: number): void {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur * 0.4);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.bus.drums);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Filtered noise. With `to` it swells and sweeps up there instead of dying away. */
  private burst(t: number, type: BiquadFilterType, freq: number, q: number, vol: number, dur: number, to = 0): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    const g = this.ctx.createGain();
    if (to) {
      f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.97);
    } else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus.drums);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }
}
