import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BOSS_KINDS, ENEMIES } from '../src/game/content/enemies';
import { MATE_IDS } from '../src/game/content/mates';
import { makeRunConfig } from '../src/game/runconfig';
import { World } from '../src/game/world';
import { defaultSave, migrate, type SaveData } from '../src/meta/save';
import { StoryDirector, resolveSpeaker, type CommsMessage } from '../src/story/director';
import { storyState } from '../src/story/logbook';
import { SCENE_IDS, endingOf, markTold, partsTold, recall, rememberRun, sceneLines, type LaunchFacts } from '../src/story/memory';
import { LOST_TO, MOMENTS, REMATCH, RETURN_TO, SERIALS, WING } from '../src/story/scenes';
import { BOSS_IDS, STORY, type Line } from '../src/story/script';
import { heardCount, heardHtml } from '../src/ui/heard';

const FACTS: LaunchFacts = { ship: 'spark', mate: null, storm: 0, coop: false, daily: false, hour: 14, today: '2026-06-01' };
const NOTHING_NEW = { end: 'lost', to: null, time: 200 } as const;

/** A save with a few ordinary runs behind it. */
function pilot(runs = 3): SaveData {
  const save = defaultSave();
  save.stats.runs = runs;
  save.mastery.spark = 100;
  save.history.push({ score: 1, time: 200, date: '2026-05-31', daily: false });
  storyState(save).last = { ...NOTHING_NEW };
  return save;
}

const sceneId = (save: SaveData, f: Partial<LaunchFacts> = {}): string | null => recall(save, { ...FACTS, ...f }).scene?.id ?? null;

function finished(over: Partial<World> = {}): World {
  const w = new World(makeRunConfig({ seed: 5, ship: 'spark' }));
  w.time = 200;
  w.gameOver = true;
  return Object.assign(w, over);
}

const boss = (kind: string): World['boss'] => ({ kind, dead: false }) as unknown as World['boss'];

function play(d: StoryDirector): CommsMessage[] {
  const out = d.consumeShown();
  for (let i = 0; i < 2000 && (d.current || d.pending > 0); i++) {
    d.update(0.1);
    out.push(...d.consumeShown());
  }
  return out;
}

describe('scenes', () => {
  const all: [string, readonly Line[]][] = SCENE_IDS.map((id) => [id, sceneLines(id)!]);

  it('every scene can be found by its id, and is short, in voice and spoken by someone we know', () => {
    expect(new Set(SCENE_IDS).size).toBe(SCENE_IDS.length);
    const cast = new Set(STORY.characters.map((c) => c.id));
    const pools: [string, readonly Line[]][] = [...all, ...RETURN_TO.map((p, i): [string, readonly Line[]] => [`returns.${i}`, p])];
    for (const [id, lines] of pools) {
      if (id !== 'returns.0') expect(lines.length, id).toBeGreaterThanOrEqual(1);
      expect(lines.length, id).toBeLessThanOrEqual(3);
      for (const { speaker, text } of lines) {
        const who = resolveSpeaker(speaker, 'spark').id;
        expect(cast.has(who), `${id}: ${speaker}`).toBe(true);
        expect(text.length, `${id}: ${text}`).toBeLessThanOrEqual(90);
        expect(text.trim()).toBe(text);
        if (who === 'facetius') expect(text, id).toBe(text.toUpperCase());
        if (who === 'nocturne') expect(text, id).toBe(text.toLowerCase());
        if (who === 'gauge') expect(text, id).not.toContain('!');
        if (who === 'biscuit') expect(text.startsWith('Mrrp. ('), id).toBe(true);
      }
    }
  });

  it('no line is said twice, here or in the script', () => {
    const texts = [...all.flatMap(([, l]) => l), ...RETURN_TO.flat(), ...Object.values(STORY.barks).flat(), ...STORY.gameOver].map((l) => l.text);
    const common = new Set(['Good.', 'Festive!']);
    expect(texts.filter((t, i) => texts.indexOf(t) !== i && !common.has(t))).toEqual([]);
  });

  it('keeps to our own universe', () => {
    const banned = [/stardate/i, /captain's log/i, /make it so/i, /\bengage\b/i, /\bbeam/i, /phaser/i, /torpedo/i, /\bcloak(?!room)/i, /shields up/i, /hyperspace/i, /the force\b/i, /up to eleven/i, /shiny/i];
    for (const [id, lines] of all) for (const l of lines) for (const re of banned) expect(re.test(l.text), `${id}: ${l.text}`).toBe(false);
  });

  it('covers every wingmate, every capital ship and everything that can finish a run', () => {
    expect(Object.keys(WING).sort()).toEqual([...MATE_IDS].sort());
    for (const id of BOSS_IDS) for (const end of ['lost', 'won'] as const) expect(REMATCH[id][end].length).toBeGreaterThanOrEqual(2);
    const armed = (Object.keys(ENEMIES) as (keyof typeof ENEMIES)[]).filter((k) => !BOSS_KINDS.has(k) && k !== 'courier' && k !== 'splitling');
    for (const k of armed) expect(LOST_TO[k], k).toBeDefined();
  });
});

describe('what a launch is about', () => {
  it('leaves a first run and the Daily alone', () => {
    const save = defaultSave();
    expect(recall(save, FACTS)).toMatchObject({ fresh: true, scene: null, captains: {} });
    expect(recall(pilot(), { ...FACTS, daily: true })).toMatchObject({ fresh: false, scene: null });
  });

  it('brings up what finished the last run, once', () => {
    const save = pilot();
    save.story!.last = { end: 'lost', to: 'dasher', time: 200 };
    expect(sceneId(save)).toBe('lost.dasher');
    markTold(save, 'lost.dasher');
    markTold(save, 'lost.dasher');
    expect(save.story!.told).toEqual(['lost.dasher']);
    expect(sceneId(save)).toBe('mug.1');
  });

  it.each([
    ['ship_phantom', (): SaveData => pilot(), { ship: 'phantom' }],
    ['ship_carton', (): SaveData => pilot(), { ship: 'carton' }],
    ['ship_tug', (): SaveData => pilot(), { ship: 'tug' }],
    ['wing.kevin', (): SaveData => pilot(), { mate: 'kevin' }],
    ['away', (): SaveData => pilot(), { today: '2026-07-01' }],
    ['night', (): SaveData => pilot(), { hour: 1 }],
    ['storm_1', (): SaveData => pilot(), { storm: 2 }],
    ['storm_10', (): SaveData => pilot(), { storm: 10 }],
    ['runs_100', (): SaveData => pilot(99), {}],
    ['runs_25', (): SaveData => pilot(30), {}],
  ] as const)('%s', (id, make, facts) => {
    expect(sceneId(make(), facts)).toBe(id);
  });

  it.each([
    ['won_first', { end: 'won', to: null, time: 700 }, 1],
    ['won_again', { end: 'won', to: null, time: 700 }, 3],
    ['close', { end: 'lost', to: 'bolt', time: 580 }, 0],
    ['brief', { end: 'lost', to: 'bolt', time: 25 }, 0],
    ['left', { end: 'left', to: null, time: 90 }, 0],
    ['lost.captain.1', { end: 'lost', to: 'hydra', time: 380 }, 0],
  ] as const)('%s, from how the last run went', (id, last, victories) => {
    const save = pilot();
    save.story!.last = { ...last };
    save.stats.victories = victories;
    expect(sceneId(save)).toBe(id);
  });

  it('otherwise tells the running stories in turn, a part at a time, until there is nothing left to say', () => {
    const save = pilot();
    const heard: string[] = [];
    for (let id = sceneId(save); id; id = sceneId(save)) {
      heard.push(id);
      markTold(save, id);
    }
    expect(heard.slice(0, 4)).toEqual(['mug.1', 'list.1', 'party.1', 'mug.2']);
    expect(heard).toHaveLength(SERIALS.reduce((n, s) => n + s.parts.length, 0));
    for (const s of SERIALS) {
      expect(heard.filter((id) => id.startsWith(s.id))).toEqual(s.parts.map((_, i) => `${s.id}.${i + 1}`));
      expect(partsTold(save, s.id)).toBe(s.parts.length);
    }
  });

  it('a squad gets the running stories, not somebody else\'s last run', () => {
    const save = pilot();
    save.story!.last = { end: 'lost', to: 'dasher', time: 20 };
    expect(sceneId(save, { coop: true })).toBe('mug.1');
  });

  it('every moment can come up', () => {
    const save = pilot();
    const seen = new Set<string>();
    const offer = (change: (s: SaveData) => void, f: Partial<LaunchFacts> = {}): void => {
      const s = migrate(JSON.parse(JSON.stringify(save)));
      change(s);
      for (let id = sceneId(s, f); id && id in MOMENTS; id = sceneId(s, f)) {
        seen.add(id);
        markTold(s, id);
      }
    };
    for (const ship of ['vanguard', 'tempest', 'bastion', 'phantom', 'carton', 'tug'] as const) offer(() => {}, { ship });
    for (const storm of [1, 5, 10]) offer(() => {}, { storm });
    for (const runs of [10, 25, 50, 99]) offer((s) => (s.stats.runs = runs));
    for (const victories of [1, 2, 5, 20]) offer((s) => ((s.stats.victories = victories), (s.story!.last = { end: 'won', to: null, time: 600 })));
    for (const combo of [500, 1000]) offer((s) => (s.stats.bestCombo = combo));
    for (const time of [30, 570]) offer((s) => (s.story!.last = { end: 'lost', to: null, time }));
    offer((s) => (s.story!.last = { end: 'left', to: null, time: 100 }), { hour: 2, today: '2027-01-01' });
    offer((s) => (s.guide.seen['captain:facetius'] = 1));
    expect([...seen].sort()).toEqual(Object.keys(MOMENTS).sort());
  });
});

describe('what is remembered of a run', () => {
  it('the thing that finished it', () => {
    const cases: [World['defeat'], string | null][] = [
      [{ pid: 0, cause: { kind: 'contact', enemy: 'splitling' } }, 'splitter'],
      [{ pid: 0, cause: { kind: 'projectile' } }, 'bolt'],
      [{ pid: 0, cause: { kind: 'blast', hazard: 'meteor' } }, 'meteor'],
      [{ pid: 0, cause: { kind: 'beam', enemy: 'needler' } }, 'needler'],
      [{ pid: 0, cause: { kind: 'unknown' } }, null],
    ];
    for (const [defeat, to] of cases) {
      const save = pilot();
      rememberRun(save, endingOf(finished({ defeat }), false));
      expect(save.story!.last).toEqual({ end: 'lost', to, time: 200 });
    }
  });

  it('a capital ship that was still there takes the credit, and says so next time', () => {
    const save = pilot();
    rememberRun(save, endingOf(finished({ boss: boss('warden'), defeat: { pid: 0, cause: { kind: 'projectile' } } }), false));
    expect(save.story!.last!.to).toBe('warden');
    expect(save.story!.duels.warden).toEqual({ lost: 1, last: 'lost' });
    expect(recall(save, FACTS).captains.warden!.lines).toBe(REMATCH.warden.lost[0]);
    // Beating it changes the subject.
    const w = finished();
    w.runStats.bossesKilled.push('warden');
    rememberRun(save, endingOf(w, false));
    save.guide.seen['captain:warden'] = 1;
    expect(save.story!.duels.warden).toEqual({ lost: 1, last: 'won' });
    expect(recall(save, FACTS).captains.warden!.lines).toBe(REMATCH.warden.won[0]);
  });

  it('quitting in the middle of a fight settles nothing', () => {
    const save = pilot();
    rememberRun(save, endingOf(finished({ gameOver: false, boss: boss('hydra') }), true));
    expect(save.story!.last).toEqual({ end: 'left', to: null, time: 200 });
    expect(save.story!.duels).toEqual({});
  });

  it('captains go through what they have to say, their usual speech included', () => {
    const save = pilot();
    const heard = [1, 2, 3, 4].map((n) => {
      save.guide.seen['captain:loom'] = n;
      return recall(save, FACTS).captains.loom?.id ?? null;
    });
    expect(heard).toEqual(['rematch.loom.won.1', 'rematch.loom.won.2', null, 'rematch.loom.won.1']);
  });

  it('getting on the list pays off at the gate, once', () => {
    const save = pilot();
    for (let i = 1; i <= 7; i++) markTold(save, `list.${i}`);
    expect(recall(save, FACTS).captains.warden!.id).toBe('onthelist');
    markTold(save, 'onthelist');
    expect(recall(save, FACTS).captains.warden).toBeUndefined();
  });
});

describe('the director with a memory', () => {
  const director = (): StoryDirector => new StoryDirector(new Rng(4));

  it('opens with the scene alone, and says when it has been told', () => {
    const d = director();
    d.startRun({ ships: ['spark'], memory: recall(pilot(), FACTS) });
    const said = play(d);
    expect(said.map((m) => m.text)).toEqual(SERIALS[0]!.parts[0]!.map((l) => l.text));
    expect(said.map((m) => m.tells)).toEqual([undefined, 'mug.1']);
  });

  it('opens with one line when there is nothing to bring up, and with the arrival on a first run', () => {
    const memory = recall(pilot(), { ...FACTS, daily: true });
    const d = director();
    d.startRun({ ships: ['spark'], daily: true, memory });
    expect(play(d).map((m) => m.source)).toEqual(['daily_start']);
    d.startRun({ ships: ['spark'], memory: recall(defaultSave(), FACTS) });
    expect(play(d).map((m) => m.source)).toEqual(['sector:0', 'sector:0', 'sector:0', 'run_start']);
  });

  it('spares you the tour of a sector you have been to', () => {
    const save = pilot();
    save.guide.seen['captain:magpie'] = 1;
    const memory = recall(save, FACTS);
    expect(memory.returns.map((r) => !!r)).toEqual([false, false, true, false]);
    const d = director();
    d.startRun({ ships: ['spark'], memory });
    play(d);
    d.signal({ kind: 'sector', index: 1 });
    expect(play(d)).toHaveLength(STORY.sectors[1]!.arrival.length);
    d.signal({ kind: 'sector', index: 2 });
    const back = play(d);
    expect(back).toHaveLength(1);
    expect(RETURN_TO[2]!.map((l) => l.text)).toContain(back[0]!.text);
  });

  it('lets a capital ship greet you as an old acquaintance', () => {
    const save = pilot();
    save.story!.duels.magpie = { lost: 2, last: 'lost' };
    const d = director();
    d.startRun({ ships: ['spark'], memory: recall(save, FACTS) });
    play(d);
    d.onEvent({ t: 'boss', name: 'The Magpie', title: '' });
    const said = play(d);
    expect(said.map((m) => m.text)).toEqual(REMATCH.magpie.lost[1]!.map((l) => l.text));
    expect(said.every((m) => m.source === 'boss_intro:magpie')).toBe(true);
  });
});

describe('Overheard', () => {
  it('keeps what was said, and does not give away the rest', () => {
    const save = pilot();
    expect(heardCount(save)).toBe(0);
    expect(heardHtml(save)).not.toContain(SERIALS[0]!.title);
    for (const id of ['mug.1', 'lost.bolt', 'from.the.future']) markTold(save, id);
    const html = heardHtml(save);
    expect(heardCount(save)).toBe(2);
    expect(html).toContain('It is grey.');
    expect(html).toContain('It was a slow bolt.');
    expect(html).toContain('1 of 7');
    expect(html).not.toContain('beaker');
  });
});
