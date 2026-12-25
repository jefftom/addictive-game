import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { MATE_IDS } from '../src/game/content/mates';
import { MODULE_IDS } from '../src/game/content/modules';
import { SHIP_IDS } from '../src/game/content/ships';
import { ULTS } from '../src/game/content/ults';
import { WORKSHOP } from '../src/game/content/workshop';
import { makeRunConfig, makeTrialConfig } from '../src/game/runconfig';
import type { UltId } from '../src/game/types';
import { World } from '../src/game/world';
import { Chase, RIVALS, paceLead } from '../src/meta/board';
import { applyDare, dareConfig, dareFrom, dareLink, dareRival, dareText, keepDare, leads } from '../src/meta/dare';
import { KEPT_DARES, decodeDare, encodeDare, normalizeDares, type Dare } from '../src/meta/darecode';
import { defaultSave, migrate } from '../src/meta/save';
import { STORY } from '../src/story/script';
import { dareEndHtml, dareHtml, daresHtml, dareVerdict } from '../src/ui/dares';

/** A run whose score doubles every minute, as real ones do. */
const pace = (time: number, score: number): Dare['line'] => ({ at: Array.from({ length: Math.floor(time / 10) }, (_, i) => Math.round(score * 2 ** (((i + 1) * 10 - time) / 60))), time, score });

const DARE: Dare = {
  seed: 0xfedcba98, ship: 'tempest', ult: 'hug', workshop: { hull: 5, might: 3, revival: 1 }, modules: [MODULE_IDS[1]!, MODULE_IDS[0]!],
  mate: { id: MATE_IDS[0]!, stars: 2 }, rescue: null, rank: 9, storm: 4, line: pace(462, 123_456),
};
/** Codes people have already sent must keep working: if this line changes, so must the letter after "SHD-". */
const PINNED = 'SHD-A2K_ty6mCOsAAAAEQRgCUBzgAAAeJALyFK01T9SVTV1Z9x3vheP5npGubhwnMdZ4Pq_T_o';

const random = (r: Rng): Dare => {
  const pick = <T>(l: readonly T[]): T => l[r.int(0, l.length - 1)]!;
  const mate = (): Dare['mate'] => (r.next() < 0.3 ? null : { id: pick(MATE_IDS), stars: r.int(1, 3) });
  return {
    seed: Math.floor(r.next() * 2 ** 32), ship: pick(SHIP_IDS), ult: pick(Object.keys(ULTS) as UltId[]),
    workshop: Object.fromEntries(WORKSHOP.map((w) => [w.id, r.int(0, w.maxLevel)] as const).filter(([, n]) => n > 0)),
    modules: MODULE_IDS.slice(r.int(0, 3)).slice(0, r.int(0, 2)), mate: mate(), rescue: mate(),
    rank: r.int(1, 63), storm: r.int(0, 10), line: pace(r.int(60, 1700), r.int(1, 90_000_000)),
  };
};

describe('dare codes', () => {
  it('bring back the whole setup and the score, for any run', () => {
    const r = new Rng(5);
    for (let i = 0; i < 300; i++) {
      const d = random(r);
      const code = encodeDare(d);
      const back = decodeDare(code)!;
      expect({ ...back, line: { ...back.line, at: [] } }).toEqual({ ...d, line: { ...d.line, at: [] } });
      // The same dare keeps the same code, however often it is passed on.
      expect(encodeDare(back)).toBe(code);
    }
  });

  it('race within about a second of the real run', () => {
    const back = decodeDare(encodeDare(DARE))!;
    for (let t = 60; t < 440; t += 7) {
      const score = 123_456 * 2 ** ((t - 462) / 60) * 1.3;
      if (score < 123_456) expect(Math.abs(paceLead(back.line, t, score)! - paceLead(DARE.line, t, score)!), `${t} s`).toBeLessThan(1.5);
    }
  });

  it('are found in a link, in a whole message and across a line break', () => {
    const code = encodeDare(DARE);
    expect(code.length).toBeLessThan(110);
    const link = dareLink({ protocol: 'https:', origin: 'https://play.example', pathname: '/storm/' }, code)!;
    expect(link).toBe(`https://play.example/storm/?dare=${code}`);
    for (const text of [link, `${link}&x=1`, dareText(DARE, '🟦🟧', null), dareText(DARE, '', link), `hey SHD-A lol ${code}\nsee you there`, `${code.slice(0, 40)}\n  ${code.slice(40)}`]) expect(decodeDare(text)?.seed, text).toBe(DARE.seed);
    expect(dareLink({ protocol: 'file:', origin: 'null', pathname: '/x.html' }, code)).toBeNull();
  });

  it('refuse anything damaged or made up', () => {
    const code = encodeDare(DARE);
    for (const bad of ['', 'hello', 'SHD-A', code.slice(0, -1), code.slice(0, 60), code.toLowerCase(), code.replace('SHD-A', 'SHD-B')]) expect(decodeDare(bad), bad).toBeNull();
    let caught = 0;
    for (let i = 5; i < code.length; i++) if (!decodeDare(code.slice(0, i) + (code[i] === 'Q' ? 'R' : 'Q') + code.slice(i + 1))) caught++;
    expect(caught).toBe(code.length - 5);
  });

  it('sent before today still work', () => {
    expect(encodeDare(DARE)).toBe(PINNED);
    // Codes count along these lists. New entries go at the end; the Workshop cannot even grow without a new letter.
    expect(SHIP_IDS.slice(0, 5)).toEqual(['spark', 'vanguard', 'tempest', 'bastion', 'phantom']);
    expect(Object.keys(ULTS).slice(0, 5)).toEqual(['finale', 'ram', 'thunder', 'hug', 'timeout']);
    expect(WORKSHOP.map((w) => w.id)).toEqual(['hull', 'might', 'reach', 'haste', 'growth', 'greed', 'reflex', 'recovery', 'armor', 'reroll', 'airlock', 'revival']);
    expect(MODULE_IDS.slice(0, 12)).toEqual(['grabby', 'tank', 'canopy', 'ram', 'drum', 'salvage', 'breakfast', 'speaker', 'dice', 'amp', 'guns', 'shelf']);
    expect(MATE_IDS.slice(0, 8)).toEqual(['crumb', 'pip', 'dot', 'marge', 'nana', 'moss', 'deejay', 'kevin']);
  });
});

describe('flying a dare', () => {
  it('gives the friend the same ship in the same storm', () => {
    const cfg = makeRunConfig({ seed: 77, ship: 'bastion', workshop: { hull: 2, haste: 4 }, modules: [MODULE_IDS[2]!], mate: { id: MATE_IDS[1]!, stars: 1 }, rescue: { id: MATE_IDS[0]!, stars: 1 }, rank: 7, storm: 3 });
    const theirs = dareConfig(decodeDare(encodeDare(dareFrom(cfg, pace(300, 5000))!))!);
    // The ultimate is spelled out, because the friend may have another one fitted.
    expect({ ...theirs, players: [{ ship: 'bastion' }] }).toEqual(cfg);
    const [a, b] = [new World(cfg), new World(theirs)];
    const idle = { mx: 0, my: 0, dash: false };
    for (let i = 0; i < 60 * 40; i++) for (const w of [a, b]) {
      w.update(1 / 60, idle as Parameters<World['update']>[1]);
      w.events.length = 0;
    }
    expect([b.score, b.enemies.map((e) => [e.kind, e.x, e.y]), b.players[0]!.hp]).toEqual([a.score, a.enemies.map((e) => [e.kind, e.x, e.y]), a.players[0]!.hp]);
  });

  it('is only made from a solo run worth beating', () => {
    const line = pace(120, 900);
    const cfg = makeRunConfig({ seed: 1 });
    expect(dareFrom(cfg, line)).not.toBeNull();
    expect(dareFrom(cfg, pace(59, 900))).toBeNull();
    // A friend would fly it without the helping hand.
    expect(dareFrom(makeRunConfig({ seed: 1, assist: 1 }), line)).toBeNull();
    expect(dareFrom(cfg, { ...line, score: 0 })).toBeNull();
    expect(dareFrom(makeRunConfig({ seed: 1, daily: 'blitz' }), line)).toBeNull();
    expect(dareFrom(makeRunConfig({ seed: 1, players: [{ ship: 'spark' }, { ship: 'spark' }] }), line)).toBeNull();
    expect(dareFrom(makeTrialConfig('rings'), line)).toBeNull();
  });

  it('puts the dare on the HUD in place of the Fleet Board and says when it is passed', () => {
    const c = new Chase(DARE.line, [dareRival(DARE)], 'THEM');
    expect(c.frame(200, 2000, 1)).toBeNull();
    expect(c.hud).toMatchObject({ next: { short: 'THE DARE', score: 123_456 }, against: 'THEM' });
    expect(c.hud.lead).toBeLessThan(0);
    expect(c.frame(300, 123_456, 1)).toBeNull();
    expect(c.frame(301, 123_457, 1)?.id).toBe('dare');
    expect(c.hud.next).toBeNull();
    expect(new Chase(null).hud).toMatchObject({ next: RIVALS[0], against: 'BEST' });
  });

  it('pays the cores of the run and touches nothing else', () => {
    const save = defaultSave();
    const before = structuredClone(save);
    const lost = applyDare(save, DARE, pace(200, 8000));
    expect(lost).toMatchObject({ beaten: false, first: true, tries: 1, best: 8000, newBest: false, passedAt: null });
    expect(lost.cores).toBeGreaterThan(0);
    const won = applyDare(save, DARE, pace(400, 200_000));
    expect(won).toMatchObject({ beaten: true, first: true, tries: 2, best: 200_000, newBest: true });
    expect(won.passedAt).toBeGreaterThan(300);
    expect(won.passedAt).toBeLessThan(400);
    expect(applyDare(save, DARE, pace(400, 150_000))).toMatchObject({ beaten: true, first: false, newBest: false, best: 200_000 });
    const paid = save.cores;
    expect(save).toEqual({ ...before, cores: paid, stats: { ...before.stats, coresEarned: paid }, dares: [{ code: encodeDare(DARE), tries: 3, best: 200_000 }] });
  });

  it('knows who was in front, minute by minute', () => {
    const line = pace(240, 4000);
    expect(leads(line, { ...line, at: line.at.map((s, i) => (i < 12 ? s * 2 : s / 2)), score: 3000, time: 200 })).toEqual(['you', 'you', 'them', 'them']);
    expect(leads(line, pace(300, 9000)).at(-1)).toBe('you');
  });

  it('are remembered, newest first, and survive a save', () => {
    const save = defaultSave();
    for (let i = 0; i < KEPT_DARES + 2; i++) keepDare(save, { ...DARE, seed: i });
    keepDare(save, { ...DARE, seed: 4 }).best = 50;
    expect(save.dares).toHaveLength(KEPT_DARES);
    expect(decodeDare(save.dares[0]!.code)!.seed).toBe(4);
    expect(new Set(save.dares.map((r) => r.code)).size).toBe(KEPT_DARES);
    expect(migrate(JSON.parse(JSON.stringify(save))).dares).toEqual(save.dares);
    expect(normalizeDares([{ code: '<b>x</b>' }, null, { code: save.dares[0]!.code, tries: -2, best: 'x' }])).toEqual([{ code: save.dares[0]!.code, tries: 0, best: 0 }]);
    expect(migrate({ version: 2, dares: 'nonsense' }).dares).toEqual([]);
  });
});

describe('what a dare says', () => {
  it('tells the friend what to beat and how to get there', () => {
    const text = dareText(DARE, '🟦⭐', null);
    expect(text).toMatch(/^SHARDSTORM · I dare you to beat 123,456\n🟦⭐\n07:42 in the /);
    expect(text).toContain('Storm Level 4');
    expect(text).toContain('paste this whole message on the title screen');
    expect(dareText(DARE, '', 'https://x/', true)).toMatch(/Dare beaten! Now beat 123,456[\s\S]*https:\/\/x\/$/);
  });

  it('is written out on every screen, in the words of a captain we know', () => {
    const save = defaultSave();
    const rec = keepDare(save, DARE);
    expect(daresHtml(save)).toContain('Not flown yet');
    expect(dareHtml(DARE, rec, false)).toContain('9 Workshop upgrades');
    const lost = applyDare(save, DARE, pace(200, 8000));
    expect(dareVerdict(lost)).toContain('115,457 points short');
    expect(dareEndHtml(lost, false, false)).toContain('The dare stands');
    const won = applyDare(save, DARE, pace(400, 200_000));
    expect(dareEndHtml(won, true, true)).toContain('Dare them back');
    expect(dareEndHtml(won, false, true)).not.toContain('Dare them back');
    expect(daresHtml(save)).toContain('Beaten with 200,000');
    expect(STORY.characters.some((c) => c.id === 'hotwire')).toBe(true);
  });
});
