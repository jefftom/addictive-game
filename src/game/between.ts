import { TAU } from '../core/math';
import type { World } from './world';

/** Further than this in one tick (world units) is a jump, not a flight: it is shown where it landed. */
const JUMP = 60;
/** The same for a turn (radians). */
const WHIRL = 1.6;

interface Thing {
  x: number;
  y: number;
}
/** What else about a thing moves smoothly: a heading, a size, or the clock that everything about it follows. */
type Extra = 'angle' | 'radius' | 't' | 'fuse';
/** Where a thing was, and in which mark that was noted. */
interface Spot extends Thing {
  extra: number;
  n: number;
}

function visit(w: World, see: (o: Thing, extra?: Extra) => void): void {
  for (const p of w.players) {
    see(p);
    if (p.ball) see(p.ball);
  }
  for (const e of w.enemies) {
    see(e, 'angle');
    if (e.poem) see(e.poem, 't');
  }
  for (const o of w.projectiles) see(o);
  for (const o of w.bullets) see(o);
  for (const o of w.pickups) see(o);
  for (const o of w.mines) see(o);
  for (const o of w.hazards) see(o, 'fuse');
  for (const o of w.strikes) see(o, 't');
  for (const o of w.beams) see(o, 'angle');
  for (const o of w.rings) see(o, 'radius');
  for (const o of w.mates) see(o, 'angle');
  for (const o of w.comets.list) see(o);
  for (const o of w.weather.list) see(o);
  if (w.engine) see(w.engine);
  if (w.signals.active) see(w.signals.active);
  if (!w.party) return;
  see(w.party.crown);
  for (const o of w.party.shards) see(o);
  for (const o of w.party.comets) see(o);
  for (const o of w.party.cushions) see(o);
}

/**
 * The world between two ticks. The simulation moves sixty times a second, but a picture can fall anywhere in
 * between: all the time on a faster screen, and in slow motion on every screen. `mark` notes where everything is before
 * a tick. `show` puts everything part of the way from there to where it is now, has the picture taken, and puts it
 * back bit for bit, so that no tick ever finds out.
 */
export class Between {
  private readonly was = new WeakMap<Thing, Spot>();
  private n = 0;
  private world: World | null = null;
  private time = 0;
  private zoom = 1;
  private dawn = 0;
  /** Orbit blades are laid out anew every tick, so they go by their place in the list; so do the Red Dot and a party game's arms. */
  private readonly blades: number[] = [];
  private readonly dots: number[] = [];
  private readonly arms: number[] = [];
  /** What `show` has moved, and three numbers for each: where it belongs. */
  private readonly moved: Thing[] = [];
  private readonly belongs: number[] = [];
  private readonly extras: (Extra | undefined)[] = [];

  /** Call before every tick of a world that is being watched. */
  mark(w: World): void {
    const n = ++this.n;
    this.world = w;
    this.time = w.time;
    this.zoom = w.zoom;
    this.dawn = w.dawn;
    visit(w, (o, extra) => {
      let s = this.was.get(o);
      if (!s) this.was.set(o, (s = { x: 0, y: 0, extra: 0, n: 0 }));
      s.x = o.x;
      s.y = o.y;
      s.extra = extra ? (o as unknown as Record<Extra, number>)[extra] : 0;
      s.n = n;
    });
    this.blades.length = this.dots.length = this.arms.length = 0;
    for (const b of w.blades) this.blades.push(b.x, b.y);
    for (const p of w.players) this.dots.push(p.dotX, p.dotY);
    if (w.party) for (const arm of w.party.arms) this.arms.push(arm.a);
  }

  /** `k`: 0 is the last tick but one, 1 is now. A world that has not been marked is shown as it is. */
  show(w: World, k: number, draw: () => void): void {
    if (w !== this.world || !(k < 1)) {
      draw();
      return;
    }
    const { time, zoom, dawn } = w, { players, party } = w, { moved, belongs, extras } = this;
    const dots = players.flatMap((p) => [p.dotX, p.dotY]), arms = party ? party.arms.map((arm) => arm.a) : [];
    const blades = w.blades.length * 2 === this.blades.length ? w.blades.flatMap((b) => [b.x, b.y]) : [];
    try {
      visit(w, (o, extra) => {
        const s = this.was.get(o);
        // Something that came with this tick is simply there.
        if (!s || s.n !== this.n) return;
        const dx = o.x - s.x, dy = o.y - s.y;
        let turn = 0;
        if (extra) {
          turn = (o as unknown as Record<Extra, number>)[extra] - s.extra;
          if (extra === 'angle') turn = round(turn);
        }
        if (dx === 0 && dy === 0 && turn === 0) return;
        moved.push(o);
        extras.push(extra);
        belongs.push(o.x, o.y, turn === 0 ? 0 : (o as unknown as Record<Extra, number>)[extra!]);
        if (near(dx, dy)) {
          o.x = s.x + dx * k;
          o.y = s.y + dy * k;
        }
        if (turn !== 0) (o as unknown as Record<Extra, number>)[extra!] -= turn * (1 - k);
        else extras[extras.length - 1] = undefined;
      });
      for (let i = 0; i < blades.length; i += 2) {
        const b = w.blades[i / 2]!, dx = b.x - this.blades[i]!, dy = b.y - this.blades[i + 1]!;
        if (near(dx, dy)) [b.x, b.y] = [b.x - dx * (1 - k), b.y - dy * (1 - k)];
      }
      players.forEach((p, i) => {
        const dx = p.dotX - this.dots[i * 2]!, dy = p.dotY - this.dots[i * 2 + 1]!;
        if (near(dx, dy)) [p.dotX, p.dotY] = [p.dotX - dx * (1 - k), p.dotY - dy * (1 - k)];
      });
      if (arms.length === this.arms.length) party?.arms.forEach((arm, i) => (arm.a -= round(arm.a - this.arms[i]!) * (1 - k)));
      w.time = this.time + (time - this.time) * k;
      w.zoom = this.zoom + (zoom - this.zoom) * k;
      if (this.dawn > 0) w.dawn = this.dawn + (dawn - this.dawn) * k;
      draw();
    } finally {
      for (let i = 0; i < moved.length; i++) {
        const o = moved[i]!, extra = extras[i];
        o.x = belongs[i * 3]!;
        o.y = belongs[i * 3 + 1]!;
        if (extra) (o as unknown as Record<Extra, number>)[extra] = belongs[i * 3 + 2]!;
      }
      moved.length = belongs.length = extras.length = 0;
      for (let i = 0; i < blades.length; i += 2) [w.blades[i / 2]!.x, w.blades[i / 2]!.y] = [blades[i]!, blades[i + 1]!];
      players.forEach((p, i) => ([p.dotX, p.dotY] = [dots[i * 2]!, dots[i * 2 + 1]!]));
      party?.arms.forEach((arm, i) => (arm.a = arms[i]!));
      w.time = time;
      w.zoom = zoom;
      w.dawn = dawn;
    }
  }
}

const near = (dx: number, dy: number): boolean => dx < JUMP && dx > -JUMP && dy < JUMP && dy > -JUMP;

/** The short way round, or no way at all if it is not a turn anybody could follow. */
function round(turn: number): number {
  const d = turn > TAU / 2 ? turn - TAU : turn < -TAU / 2 ? turn + TAU : turn;
  return d < WHIRL && d > -WHIRL ? d : 0;
}
