import { SIGNALS } from '../game/content/signals';
import type { EnemyKind, WeatherId } from '../game/types';
import type { World } from '../game/world';
import type { SaveData } from './save';

export interface Lesson {
  /** Field Guide key (or 'elite'): a save that has it in the guide does not need the lesson. */
  key: string;
  title: string;
  text: string;
}

/** What to do about it, in the order of what matters most when several turn up at once. */
const FOES: Partial<Record<EnemyKind, { title: string; text: string }>> = {
  warden: { title: 'RINGS LEAVE GAPS', text: 'The gaps widen as a ring grows. Slip through one, or dash straight across.' },
  loom: { title: 'FLY WITH THE ARMS', text: 'They all sweep the same way. Move round with them, or dash across one.' },
  hydra: { title: 'IT POINTS, THEN CHARGES', text: 'When the lane turns white its aim is set: step out. Shoot back while it stands still to spray.' },
  magpie: { title: 'CROSS BEHIND IT, NOT AHEAD', text: 'It lays eggs along its line and they blow up. Your stolen shards come back with interest.' },
  voidheart: { title: 'CIRCLE WITH THE SPIRAL', text: 'Keep moving round it the way the shots turn. Dash when an arm catches you.' },
  metronome: { title: 'FIND THE GAP', text: 'Every ring has one open lane. On the heavy beat, leave the marked ground.' },
  facetius: { title: 'FLY WHERE IT RHYMES', text: 'Lines with the same letter break in the same place. Dash through two and he sulks.' },
  needler: { title: 'THE LINE IS ITS AIM', text: 'It follows you, then stops and turns white. That is when to step off it.' },
  parasol: { title: 'THE DOME STOPS YOUR SHOTS', text: 'Dash through what hides under it, or bring down the Parasol first.' },
  tether: { title: 'MIND THE GAP BETWEEN THEM', text: 'The beam cuts when it glows. Break one twin and it is gone.' },
  popper: { title: 'IT GOES OFF NEAR YOU', text: 'Leave the circle. The blast hurts its friends far more than you.' },
  dasher: { title: 'IT STOPS BEFORE IT CHARGES', text: 'The charge is a straight line. Step sideways.' },
};

/** What the three gatekeepers start doing at half hull. */
const HALF: Partial<Record<EnemyKind, { title: string; text: string }>> = {
  warden: { title: 'STAND BETWEEN THE BARS', text: 'They shut twice, and the second set closes the gaps you are in. Keep moving.' },
  hydra: { title: 'THREE CHARGES NOW', text: 'Keep stepping sideways until it stops to spray.' },
  voidheart: { title: 'IT BREATHES IN', text: 'Fly straight out of the circle before it lets go. The pull has no hold on a dash.' },
};

const SKIES: Record<WeatherId, { title: string; text: string }> = {
  gas: { title: 'DASH THROUGH THE CLOUD', text: 'It catches fire, sucks in every alien nearby and goes up. You are fine.' },
  sinkhole: { title: 'LET THEM FALL IN', text: 'Keep it between you and them. Skim past the edge for a burst of speed; the orange ring bites.' },
  thunder: { title: 'STAND IN THE RING', text: 'Be there when the lightning strikes, and your ship throws sparks for six seconds.' },
};

const FOE_KINDS = Object.keys(FOES) as EnemyKind[];
const CAPTAINS = FOE_KINDS.slice(0, 7);
/** Seconds a lesson stays up, and quiet time after it. */
export const LESSON = { show: 6.5, gap: 7 } as const;

/**
 * One line of advice the first time a save meets something. Reads the world and the save, changes neither:
 * the Field Guide already remembers what has been met.
 */
export class Lessons {
  private taught = new Set<string>();
  private wait = 0;
  private look = 0;
  private last = '';

  constructor(private save: SaveData) {}

  /** A lesson to show now, or null. Ask every frame while nothing else is on the line; it looks four times a second. */
  next(world: World, dt: number): Lesson | null {
    this.wait -= dt;
    this.look -= dt;
    if (this.look > 0 || world.gameOver || world.engine) return null;
    this.look = 0.25;
    const lesson = this.find(world, this.wait > 0);
    if (!lesson) return null;
    this.taught.add(lesson.key);
    this.last = lesson.key;
    this.wait = LESSON.show + LESSON.gap;
    return lesson;
  }

  /** What the last lesson was about is over, so its advice is too. */
  over(world: World): boolean {
    const [group, id] = this.last.split(':');
    if (this.last === 'signal:comet') return !world.comets.list.some((c) => c.state !== 'fly');
    if (group === 'weather') return !world.weather.list.some((f) => f.id === id && f.lit < 0);
    if (group === 'signal') return world.signals.active?.id !== id;
    if (group === 'route') return world.routes.gates.length === 0;
    if (group === 'captain') return !world.enemies.some((e) => !e.dead && e.kind === id);
    return false;
  }

  private half(world: World, here: ReadonlySet<EnemyKind>): Lesson | null {
    for (const e of world.enemies) {
      const lesson = e.dead || !here.has(e.kind) || e.hp >= e.maxHp * 0.5 ? undefined : HALF[e.kind];
      const key = `captain:${e.kind}`;
      if (lesson && !this.save.guide.seen[key] && !this.taught.has(`${key}:half`)) return { key: `${key}:half`, ...lesson };
    }
    return null;
  }

  private fresh(key: string): boolean {
    return !this.taught.has(key) && !this.save.guide.seen[key];
  }

  /** `busy`: a line is up or was a moment ago; only a captain may cut in. */
  private find(world: World, busy: boolean): Lesson | null {
    const here = new Set<EnemyKind>();
    let elite = false;
    const p = world.players[0]!;
    for (const e of world.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (Math.abs(e.x - p.x) > world.viewHalfW || Math.abs(e.y - p.y) > world.viewHalfH) continue;
      here.add(e.kind);
      elite ||= e.elite;
    }
    const foe = (group: string, kinds: readonly EnemyKind[]): Lesson | null => {
      const kind = kinds.find((k) => here.has(k) && this.fresh(`${group}:${k}`));
      return kind ? { key: `${group}:${kind}`, ...FOES[kind]! } : null;
    };
    const captain = foe('captain', CAPTAINS) ?? this.half(world, here);
    if (captain || busy) return captain;
    if (p.ball && !this.save.mastery[p.ship] && !this.taught.has('ball')) {
      return { key: 'ball', title: 'DASH TO THROW THE BALL', text: 'The chain snaps it back, and a hard turn swings it. It grows on what it flattens.' };
    }
    const s = world.signals.active;
    if (s && this.fresh(`signal:${s.id}`)) {
      const def = SIGNALS[s.id];
      return { key: `signal:${s.id}`, title: def.text.toUpperCase(), text: `${def.name}. Worth it: ${def.reward.toLowerCase()}. Ignoring it costs nothing.` };
    }
    if (this.fresh('signal:comet') && world.comets.list.some((c) => c.state === 'drift' && Math.abs(c.x - p.x) < world.viewHalfW * 0.8 && Math.abs(c.y - p.y) < world.viewHalfH * 0.8)) {
      return { key: 'signal:comet', title: 'DASH INTO THE COMET', text: 'It flies through the swarm. If something is too tough, it bounces back: dash it again.' };
    }
    const f = world.weather.list.find((o) => this.fresh(`weather:${o.id}`) && Math.abs(o.x - p.x) < world.viewHalfW * 0.9 && Math.abs(o.y - p.y) < world.viewHalfH * 0.9);
    if (f) return { key: `weather:${f.id}`, ...SKIES[f.id] };
    if (world.routes.gates.length > 0 && !this.taught.has('route') && !Object.keys(this.save.guide.seen).some((k) => k.startsWith('route:'))) {
      return { key: 'route', title: 'PICK A GATE, OR FLY ON', text: 'Its rules hold until the next captain falls. Good news in white, the catch below it.' };
    }
    if (elite && this.save.stats.elites === 0 && !this.taught.has('elite')) {
      return { key: 'elite', title: 'THE BIG ONE IS AN ELITE', text: 'It leaves a gold crate. Fly over the crate for a free upgrade.' };
    }
    return foe('enemy', FOE_KINDS.slice(6));
  }
}
