import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { botInput } from '../src/game/bot';
import { World } from '../src/game/world';
import { NAME_MAX } from '../src/meta/captains';
import { GhostTape } from '../src/meta/ghosts';
import { PASS, PASS_COLORS, PASS_GAMES, PASS_MARKS, PassGame, seatNames, worth } from '../src/meta/pass';
import { normalizeParty } from '../src/meta/party';
import { PASS_TALK, passLine } from '../src/story/pass';
import { STORY } from '../src/story/script';
import { passCupHtml, passHandHtml, passPickHtml, passSetupHtml, turnText, turnVerdict } from '../src/ui/pass';

const people = ['Ada', 'Pip', 'Sam'];

/** Somebody's 45 seconds, without flying them. */
const scored = (g: PassGame, value: number, done = false): void => {
  g.book({ trial: { value, done, passed: value } } as unknown as World, '');
};

/** A round in which everybody gets what `by` says. */
const round = (g: PassGame, by: readonly number[]): void => {
  while (g.up !== null) scored(g, by[g.up]!);
};

describe('Pass It On', () => {
  it('gives a point for everyone who was beaten, and nothing for a tie', () => {
    const g = new PassGame(people, 3, new Rng(1));
    round(g, [50, 20, 50]);
    expect(g.points).toEqual([1, 0, 1]);
    expect(g.totals).toEqual([1, 0, 1]);
    expect(g.picker).toBe(1);
    expect(g.over).toBe(false);
  });

  it('lets the last pick, sends the leader first, and counts the last round double', () => {
    const g = new PassGame(people, 2, new Rng(3)), was = g.game;
    round(g, [30, 10, 20]);
    expect(g.offers).toHaveLength(PASS.choice);
    expect(new Set([...g.offers, was]).size).toBe(PASS.choice + 1);
    g.pick(was);
    expect(g.round).toBe(1);
    const next = g.offers[1]!;
    g.pick(next);
    expect([g.game, g.round, g.double]).toEqual([next, 2, true]);
    expect(g.order).toEqual([0, 2, 1]);
    // Two points behind, and still in it.
    round(g, [5, 40, 20]);
    expect(g.totals).toEqual([2, 4, 3]);
    expect(g.over).toBe(true);
    expect(g.champions).toEqual([1]);
    expect(g.offers).toEqual([]);
  });

  it('can end in a shared cup, and starts over with the same people', () => {
    const g = new PassGame(['Ada', 'Pip'], 1, new Rng(4));
    expect(g.double).toBe(false);
    round(g, [7, 7]);
    expect([...g.champions].sort()).toEqual([0, 1]);
    const again = g.again();
    expect([again.names, again.rounds, again.totals, again.turns]).toEqual([['Ada', 'Pip'], 1, [0, 0], []]);
  });

  it('plays every game once before one comes back', () => {
    const g = new PassGame(people, 5, new Rng(9)), seen = [g.game];
    while (g.round < 5) {
      round(g, [3, 2, 1]);
      g.pick(g.offers[0]!);
      seen.push(g.game);
    }
    expect(new Set(seen).size).toBe(5);
    // And there is always something to pick from, however long the evening gets.
    const long = new PassGame(people, 30, new Rng(9));
    while (long.round < 30) {
      round(long, [3, 2, 1]);
      expect(long.offers).toHaveLength(PASS.choice);
      expect(long.offers).not.toContain(long.game);
      long.pick(long.offers[0]!);
    }
  });

  it('puts a finished course before one that is not, and then goes by the clock', () => {
    const order = [{ value: 31, done: true }, { value: 44.9, done: true }, { value: 35, done: false }, { value: 12, done: false }];
    expect([...order].sort((a, b) => worth(b) - worth(a))).toEqual(order);
    expect(turnText('rings', order[0]!)).toBe('31.0 s');
    expect(turnText('rings', order[2]!)).toBe('35 of 36 gates');
    expect(turnText('derby', { value: 1204, done: false })).toBe('1,204 flattened');
  });

  it('sends everybody into the same storm for the same time, with nothing from the save and no medals', () => {
    for (const id of PASS_GAMES) {
      const g = new PassGame(people, 1, new Rng(11));
      g.game = id;
      const fly = (skill: number): { kinds: string[]; medals: number } => {
        const w = new World(g.config()), rng = new Rng(5), tape = new GhostTape();
        let medals = 0;
        const kinds: string[] = [];
        for (let i = 0; i < 60 * 60 && !w.gameOver; i++) {
          w.update(1 / 60, [botInput(w, rng, { skill })]);
          medals += w.events.filter((e) => e.t === 'medal').length;
          // Before anybody's guns have made a difference.
          if (i === 12) kinds.push(...w.enemies.map((e) => `${e.kind} ${Math.round(e.maxHp)}`));
          w.events.length = 0;
          tape.frame(w);
        }
        expect(w.time).toBeLessThanOrEqual(PASS.seconds + 0.02);
        const turn = g.book(w, tape.path());
        expect(Number.isFinite(turn.value)).toBe(true);
        return { kinds, medals };
      };
      const [a, b] = [fly(0.9), fly(0.4)];
      expect(a.kinds).toEqual(b.kinds);
      if (id !== 'repo') expect(a.kinds.length, id).toBeGreaterThan(0);
      expect(a.medals + b.medals).toBe(0);
      expect(g.ghost()!.length).toBeGreaterThan(1);
    }
  });

  it('takes two to eight names, none of them twice', () => {
    expect(seatNames(['Sam', 'sam', '  ', 'Sam'])).toEqual(['Sam', 'sam 2', expect.stringMatching(/\w+/), 'Sam 3']);
    const eight = seatNames(Array.from({ length: 12 }, () => ''));
    expect(new Set(eight).size).toBe(PASS.max);
    for (const n of seatNames(['Bartholomew the Great', 'Bartholomew the Great'])) expect(n.length).toBeLessThanOrEqual(NAME_MAX);
    expect(new Set(PASS_COLORS).size).toBe(PASS.max);
    expect(new Set(PASS_MARKS).size).toBe(PASS.max);
    expect(normalizeParty({ crowd: ['Ada', 7, '', '<b>x', ...eight] }).crowd.length).toBeLessThanOrEqual(PASS.max);
    expect(normalizeParty({ crowd: 'Ada' }).crowd).toEqual([]);
  });

  it('shows what is typed as text, and says how close it was', () => {
    const g = new PassGame(['<img src=x>', 'Pip'], 3, new Rng(2));
    g.game = 'contact';
    g.order = [0, 1];
    expect(passSetupHtml(g.names, 3)).not.toContain('<img');
    expect(passHandHtml(g, null, null, true)).toContain('goes first');
    scored(g, 40);
    expect(passHandHtml(g, g.turns[0]!, null, true)).not.toContain('<img');
    expect(turnVerdict(g, g.turns[0]!)).toBe('That is the mark to beat.');
    scored(g, 34);
    expect(turnVerdict(g, g.turns[1]!)).toBe('6 short of <img src=x>.');
    expect(passPickHtml(g, null)).toContain('picks what comes next');
    expect(passPickHtml(g, null)).not.toContain('<img');
    g.rounds === 3 && g.pick(g.offers[0]!);
    round(g, [1, 1]);
    g.pick(g.offers[0]!);
    round(g, [9, 1]);
    expect(passCupHtml(g, null)).toContain('The cup goes to &lt;img src=x&gt;');
  });

  it('has the crew say nice things, short enough to read', () => {
    for (const lines of Object.values(PASS_TALK)) {
      expect(lines.length).toBeGreaterThan(2);
      for (const { crew, text } of lines) {
        expect(STORY.characters.some((c) => c.id === crew), crew).toBe(true);
        const line = passLine(text, 'Grandma WXYZ', crew);
        expect(line, line).not.toContain('{');
        expect(line.length, line).toBeLessThanOrEqual(72);
        if (crew === 'gauge') expect(line).not.toContain('!');
        if (crew === 'facetius') expect(line).toBe(line.toUpperCase());
        if (crew === 'nocturne') expect(line).toBe(line.toLowerCase());
        if (crew === 'biscuit') expect(line).toMatch(/^Mrrp/);
      }
    }
  });
});
