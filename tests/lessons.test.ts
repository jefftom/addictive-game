import { describe, expect, it } from 'vitest';
import { SIGNAL_IDS } from '../src/game/content/signals';
import { makeRunConfig } from '../src/game/runconfig';
import type { EnemyKind } from '../src/game/types';
import { World } from '../src/game/world';
import { LESSON, Lessons, type Lesson } from '../src/meta/lessons';
import { defaultSave } from '../src/meta/save';

const world = (): World => new World(makeRunConfig({ seed: 2 }));
const put = (w: World, kind: EnemyKind, x = 200, elite = false) => {
  const e = w.spawnEnemy(kind, x, 0, elite)!;
  e.spawnT = 0;
  return e;
};

/** Everything it says while nothing in the world changes. */
function listen(l: Lessons, w: World, seconds: number): Lesson[] {
  const out: Lesson[] = [];
  for (let i = 0; i < seconds * 10; i++) {
    const next = l.next(w, 0.1);
    if (next) out.push(next);
  }
  return out;
}

describe('first-encounter lessons', () => {
  it('explains a thing once, one at a time, captain first', () => {
    const w = world();
    put(w, 'needler');
    put(w, 'drifter', 150, true);
    put(w, 'warden');
    w.signals.start(w, 'beacon');
    const l = new Lessons(defaultSave());
    expect(listen(l, w, LESSON.show).map((x) => x.key)).toEqual(['captain:warden']);
    expect(listen(l, w, 60).map((x) => x.key)).toEqual(['signal:beacon', 'elite', 'enemy:needler']);
    expect(listen(l, w, 60)).toEqual([]);
  });

  it('a captain does not wait for a smaller lesson to finish', () => {
    const w = world();
    put(w, 'dasher');
    const l = new Lessons(defaultSave());
    expect(listen(l, w, 1).map((x) => x.key)).toEqual(['enemy:dasher']);
    put(w, 'hydra');
    expect(listen(l, w, 1).map((x) => x.key)).toEqual(['captain:hydra']);
  });

  it('knows when what it explained is gone', () => {
    const w = world();
    const l = new Lessons(defaultSave());
    w.signals.start(w, 'beacon');
    expect(listen(l, w, 1).map((x) => x.key)).toEqual(['signal:beacon']);
    expect(l.over(w)).toBe(false);
    w.signals.active = null;
    expect(l.over(w)).toBe(true);
    const boss = put(w, 'warden');
    expect(listen(l, w, 1).map((x) => x.key)).toEqual(['captain:warden']);
    expect(l.over(w)).toBe(false);
    boss.dead = true;
    expect(l.over(w)).toBe(true);
  });

  it('explains the wrecking ball on its first flight only', () => {
    const w = new World(makeRunConfig({ seed: 2, ship: 'tug' }));
    const save = defaultSave();
    expect(listen(new Lessons(save), w, 20).map((x) => x.key)).toEqual(['ball']);
    save.mastery.tug = 120;
    expect(listen(new Lessons(save), w, 20)).toEqual([]);
  });

  it('stays quiet about anything already in the Field Guide', () => {
    const w = world();
    put(w, 'warden');
    put(w, 'drifter', 150, true);
    const save = defaultSave();
    save.guide.seen['captain:warden'] = 1;
    save.stats.elites = 3;
    expect(listen(new Lessons(save), w, 30)).toEqual([]);
  });

  it('waits until the thing is in view, and never changes the save or the world', () => {
    const w = world();
    const save = defaultSave();
    const before = JSON.stringify(save);
    const e = put(w, 'needler', w.viewHalfW + 80);
    const l = new Lessons(save);
    const rng = JSON.stringify([w.rng, w.spawnRng, w.lootRng]);
    expect(listen(l, w, 5)).toEqual([]);
    e.x = 100;
    expect(listen(l, w, 1)).toHaveLength(1);
    expect(JSON.stringify(save)).toBe(before);
    expect(JSON.stringify([w.rng, w.spawnRng, w.lootRng])).toBe(rng);
    expect(w.events).toEqual(w.events.filter((ev) => ev.t !== 'signal'));
  });

  it('has a line for every signal and every captain', () => {
    for (const id of SIGNAL_IDS) {
      const w = world();
      w.signals.start(w, id);
      expect(listen(new Lessons(defaultSave()), w, 1)[0]?.key, id).toBe(`signal:${id}`);
    }
    for (const kind of ['warden', 'hydra', 'voidheart', 'loom', 'magpie', 'metronome', 'facetius'] as const) {
      const w = world();
      put(w, kind);
      const lesson = listen(new Lessons(defaultSave()), w, 1)[0]!;
      expect(lesson.key).toBe(`captain:${kind}`);
      expect(lesson.title.length).toBeLessThanOrEqual(32);
    }
  });
});
