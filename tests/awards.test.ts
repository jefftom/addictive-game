import { describe, expect, it } from 'vitest';
import { makeRunConfig } from '../src/game/runconfig';
import { World } from '../src/game/world';
import { AWARDS, CONSOLATIONS, SquadTape, squadAwards, type PilotFacts } from '../src/meta/awards';
import { runCard } from '../src/meta/runcard';
import { resultFromWorld } from '../src/meta/result';
import { STORY } from '../src/story/script';

const pilot = (over: Partial<PilotFacts> = {}): PilotFacts => ({
  kills: 300, damage: 30000, dashKills: 10, perfects: 3, gems: 200, shaves: 4, cometKills: 3, weatherKills: 5, ults: 2, tags: 0, evolutions: 0, downs: 0, revivesGiven: 0, hitsTaken: 10, damageTaken: 120, caches: 1, away: 0.05, together: 0.1, ...over,
});
const names = (...team: PilotFacts[]): string[] => squadAwards(team).map((a) => a.name);

const squad = (): World => new World(makeRunConfig({ seed: 3, ship: 'spark', players: [{ ship: 'spark' }, { ship: 'bastion' }] }));

describe('squad awards', () => {
  it('gives everybody one award of their own', () => {
    const team = [pilot({ kills: 900, dashKills: 80, perfects: 20 }), pilot({ revivesGiven: 4 }), pilot({ downs: 5 }), pilot({ away: 0.6 })];
    const got = names(...team);
    expect(got).toHaveLength(4);
    expect(new Set(got).size).toBe(4);
    expect(got.slice(1)).toEqual(['Guardian Angel', 'Comeback Captain', 'Scenic Route']);
  });

  it('somebody who is best at everything still gets only one', () => {
    const ace = pilot({ kills: 2000, damage: 300000, dashKills: 200, perfects: 60, gems: 900, ults: 9, evolutions: 3, revivesGiven: 3, caches: 9 });
    const got = squadAwards([ace, pilot({ hitsTaken: 11 }), pilot({ hitsTaken: 12, gems: 260 })]);
    expect(new Set(got.map((a) => a.name)).size).toBe(3);
  });

  it.each(AWARDS.map((d) => [d.name] as const))('%s can be won', (name) => {
    const over: Record<string, Partial<PilotFacts>> = {
      'Top Gun': { kills: 900 }, 'Heavy Hitter': { damage: 200000 }, 'Guardian Angel': { revivesGiven: 3 }, Daredevil: { perfects: 30 }, 'By a Whisker': { shaves: 60 }, 'Ten-Pin Captain': { cometKills: 90 }, 'Weather Captain': { weatherKills: 200 }, 'Battering Ram': { dashKills: 90 },
      'Crate Expectations': { caches: 9 }, 'Shard Vacuum': { gems: 1500 }, 'Big Red Button': { ults: 12 }, 'Rope Artist': { tags: 5 }, 'Mad Scientist': { evolutions: 3 }, 'Comeback Captain': { downs: 5 },
      'Human Shield': { damageTaken: 900 }, 'Hard to Hit': { hitsTaken: 0 }, 'Scenic Route': { away: 0.7 }, 'Squad Glue': { together: 0.9 },
    };
    expect(names(pilot(over[name]), pilot())[0]).toBe(name);
  });

  it('only calls somebody the best when they are', () => {
    const got = squadAwards([pilot({ kills: 800 }), pilot({ kills: 790 }), pilot({ kills: 10 })]);
    expect(got.filter((a) => a.why.includes('more than anyone')).length).toBeLessThanOrEqual(1);
    expect(got[1]!.name).not.toBe('Top Gun');
  });

  it('a squad with nothing between them still goes home with something each', () => {
    const got = names(pilot(), pilot(), pilot(), pilot());
    expect(got).toEqual(CONSOLATIONS.map((a) => a.name));
  });

  it('is presented by people we know, in their own voice', () => {
    const cast = new Set(STORY.characters.map((c) => c.id));
    for (const a of [...AWARDS, ...CONSOLATIONS]) {
      expect(cast.has(a.speaker), a.name).toBe(true);
      expect(a.quip.length, a.quip).toBeLessThanOrEqual(72);
      if (a.speaker === 'gauge') expect(a.quip).not.toContain('!');
      if (a.speaker === 'nocturne') expect(a.quip).toBe(a.quip.toLowerCase());
    }
    expect(new Set([...AWARDS, ...CONSOLATIONS].map((a) => a.name)).size).toBe(AWARDS.length + CONSOLATIONS.length);
  });

  it('knows who wandered off, who stuck together and who took the crates', () => {
    const w = squad();
    const tape = new SquadTape();
    const [a, b] = [w.players[0]!, w.players[1]!];
    a.x = a.y = b.x = b.y = 0;
    tape.frame(w, 1);
    b.x = 2000;
    w.events.push({ t: 'pickup', kind: 'cache', value: 1, pid: 1 }, { t: 'pickup', kind: 'bomb', value: 1, pid: 1 });
    tape.frame(w, 3);
    // Nobody is off on their own while the other one is down.
    b.downed = true;
    w.events.length = 0;
    tape.frame(w, 100);
    expect(tape.facts(0)).toEqual({ caches: 0, away: 0.75, together: 0.25 });
    expect(tape.facts(1)).toEqual({ caches: 1, away: 0.75, together: 0.25 });
    expect(new SquadTape().facts(0)).toEqual({ caches: 0, away: 0, together: 0 });
  });

  it('shows on the run card', () => {
    const r = resultFromWorld(squad());
    expect(runCard(r, [])).not.toContain('P1');
    r.awards = squadAwards([pilot({ kills: 900 }), pilot({ revivesGiven: 3 })]);
    expect(runCard(r, []).split('\n').at(-1)).toBe('P1 Top Gun · P2 Guardian Angel');
  });
});
