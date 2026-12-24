import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BEAMS, CREW_LEVELS, CROWN, CUSHION, PARTY, PARTY_GAMES, PARTY_IDS, PARTY_SHIP, POTATO, SHOVE } from '../src/game/content/party';
import { PartyBrain } from '../src/game/partybot';
import { makePartyConfig } from '../src/game/runconfig';
import type { ControlInput, GameEvent, PartyCue, PartyId } from '../src/game/types';
import { World } from '../src/game/world';
import { PartyMatch, bookNight, bookRound, gamesOn, normalizeParty, seatCrew, toggleGame } from '../src/meta/party';
import { PartyNight } from '../src/meta/partynight';
import { defaultSave, migrate } from '../src/meta/save';
import { PARTY_TALK } from '../src/story/party';
import { STORY } from '../src/story/script';
import { DT } from './helpers';

const still: ControlInput = { mx: 0, my: 0, dash: false };
type PartyEvent = Extract<GameEvent, { t: 'party' }>;

const ring = (id: PartyId, n = 4, assist: 0 | 1 | 2 = 0): World => new World(makePartyConfig(id, 5, Array.from({ length: n }, () => ({ ship: 'spark' as const, assist }))));

/** Runs for `secs`, everybody on `steer`, and hands back what happened. */
function run(w: World, secs: number, steer: (pid: number) => ControlInput = () => still): PartyEvent[] {
  const seen: PartyEvent[] = [];
  for (let i = 0; i < Math.round(secs / DT) && !w.party!.done; i++) {
    w.update(DT, w.players.map((p) => steer(p.pid)));
    seen.push(...w.events.filter((e): e is PartyEvent => e.t === 'party'));
    w.events.length = 0;
  }
  return seen;
}
/** Past the countdown. */
const begin = (w: World): PartyEvent[] => run(w, PARTY.ready + DT);
const put = (w: World, pid: number, x: number, y: number): void => void Object.assign(w.players[pid]!, { x, y, vx: 0, vy: 0 });
const has = (seen: PartyEvent[], e: PartyCue): boolean => seen.some((x) => x.e === e);

/** The crew plays a round among itself. */
function crewRound(id: PartyId, seed: number, skills: number[]): { w: World; seen: PartyEvent[]; time: number } {
  const w = new World(makePartyConfig(id, seed, skills.map(() => ({ ship: 'spark' as const }))));
  const brains = skills.map((s, i) => new PartyBrain(new Rng(seed * 31 + i), s));
  const seen: PartyEvent[] = [];
  let time = 0;
  for (let i = 0; i < 120 / DT && !w.party!.done; i++) {
    w.update(DT, brains.map((b, pid) => b.input(w, pid, DT)));
    if (w.party!.phase === 'play') time = w.party!.t;
    seen.push(...w.events.filter((e): e is PartyEvent => e.t === 'party'));
    w.events.length = 0;
  }
  return { w, seen, time };
}

describe('a round', () => {
  it('counts three, two, one before anybody can move', () => {
    const w = ring('shove');
    const at = w.players.map((p) => [p.x, p.y]);
    const seen = run(w, PARTY.ready - 0.1, () => ({ mx: 1, my: 0, dash: true }));
    expect(seen.map((e) => e.n)).toEqual([2, 1]);
    expect(w.players.map((p) => [p.x, p.y])).toEqual(at);
    expect(run(w, 0.2).some((e) => e.e === 'count' && e.n === 0)).toBe(true);
    expect(w.party!.phase).toBe('play');
  });

  it('has no storm in it: no enemies, no weapons, no score', () => {
    const w = ring('crown');
    run(w, 12);
    expect(w.enemies).toHaveLength(0);
    expect(w.players.every((p) => p.build.weapons.length === 0)).toBe(true);
    expect(w.score).toBe(0);
  });

  it('seats everybody at the same distance, with the same ship under them', () => {
    const w = new World(makePartyConfig('shards', 9, [{ ship: 'bastion' }, { ship: 'phantom' }, { ship: 'tug' }]));
    for (const p of w.players) expect(Math.hypot(p.x, p.y)).toBeCloseTo(PARTY.spots, 5);
    begin(w);
    const from = w.players.map((p) => [p.x, p.y] as const);
    w.players.forEach((_, i) => put(w, i, 0, (i - 1) * 90));
    from.length = 0;
    from.push(...w.players.map((p) => [p.x, p.y] as const));
    run(w, 0.5, () => ({ mx: 1, my: 0, dash: false }));
    const gone = w.players.map((p, i) => p.x - from[i]![0]);
    for (const d of gone) expect(d).toBeCloseTo(gone[0]!, 5);
  });

  it('is the same round for the same seed', () => {
    for (const id of PARTY_IDS) {
      const [a, b] = [crewRound(id, 42, [0.6, 0.6, 0.6]), crewRound(id, 42, [0.6, 0.6, 0.6])];
      expect(b.seen).toEqual(a.seen);
      expect(b.w.party!.winners).toEqual(a.w.party!.winners);
    }
  });

  it('always ends in time with a winner, whatever the game and the table', () => {
    for (const id of PARTY_IDS) for (const skills of [[0.95, 0.25], [0.6, 0.6, 0.6], [0.6, 0.6, 0.6, 0.6]]) for (let seed = 1; seed <= 4; seed++) {
      const { w, seen, time } = crewRound(id, seed, skills);
      expect(w.party!.done, id).toBe(true);
      expect(time).toBeLessThanOrEqual(PARTY_GAMES[id].limit + 0.1);
      expect(w.party!.winners.length).toBeGreaterThan(0);
      expect(seen.filter((e) => e.e === 'win').map((e) => e.pid)).toEqual(w.party!.winners);
      for (const p of w.players) expect(Number.isFinite(p.x + p.y)).toBe(true);
    }
  });

  it('pays off to be good at it', () => {
    for (const id of PARTY_IDS) {
      let best = 0;
      for (let seed = 1; seed <= 24; seed++) if (crewRound(id, seed, [0.95, 0.25]).w.party!.winners.includes(0)) best++;
      expect(best, id).toBeGreaterThan(13);
    }
  });
});

describe('bumping into people', () => {
  it('a dash sends somebody flying, and remembers whose it was', () => {
    const w = ring('shove', 2);
    begin(w);
    put(w, 0, -60, 0);
    put(w, 1, 0, 0);
    const seen = run(w, 0.2, (pid) => (pid === 0 ? { mx: 1, my: 0, dash: true } : still));
    expect(seen.find((e) => e.e === 'hit')).toMatchObject({ pid: 1, by: 0 });
    expect(w.players[1]!.vx).toBeGreaterThan(300);
    expect(w.party!.crew[1]!.reel).toBeGreaterThan(0);
  });

  it('two dashes head on clash, and both fly', () => {
    const w = ring('shove', 2);
    begin(w);
    put(w, 0, -80, 0);
    put(w, 1, 80, 0);
    const seen = run(w, 0.2, (pid) => ({ mx: pid === 0 ? 1 : -1, my: 0, dash: true }));
    expect(has(seen, 'clash')).toBe(true);
    expect(has(seen, 'hit')).toBe(false);
    expect(w.players[0]!.vx).toBeLessThan(0);
    expect(w.players[1]!.vx).toBeGreaterThan(0);
  });

  it('a helping hand softens the blow and adds a life', () => {
    const far = [0, 2].map((assist) => {
      const w = ring('shove', 2, assist as 0 | 2);
      begin(w);
      put(w, 0, -60, 0);
      put(w, 1, 0, 0);
      run(w, 0.15, (pid) => (pid === 0 ? { mx: 1, my: 0, dash: true } : still));
      return w.players[1]!.x;
    });
    expect(far[1]).toBeLessThan(far[0]!);
    expect(ring('beams', 2, 2).party!.crew[0]!.pips).toBe(PARTY.pips + 2);
  });
});

describe('the six games', () => {
  it('Shove Off: the ring shrinks, and past its edge you are out', () => {
    const w = ring('shove', 3);
    begin(w);
    w.players.forEach((_, i) => put(w, i, (i - 1) * 60, 0));
    run(w, SHOVE.from + 4);
    expect(w.party!.ring).toBeLessThan(PARTY.ring);
    w.party!.crew[2]!.by = 0;
    w.party!.crew[2]!.byAt = w.time;
    put(w, 2, PARTY.ring + 20, 0);
    expect(run(w, 0.1).find((e) => e.e === 'out')).toMatchObject({ pid: 2, by: 0, n: 2 });
    expect(w.party!.crew[0]!.kos).toBe(1);
    expect(w.players[2]!.alive).toBe(false);
  });

  it('Hot Engine: a touch hands it over, not straight back, and it takes its holder with it', () => {
    const w = ring('potato', 2);
    begin(w);
    const e = w.party!.engine;
    expect(e.holder).toBeGreaterThanOrEqual(0);
    expect(e.left).toBeLessThanOrEqual(POTATO.fuse[1]);
    const had = e.holder;
    put(w, 0, 0, 0);
    put(w, 1, 30, 0);
    expect(run(w, 0.1).filter((x) => x.e === 'pass')).toHaveLength(1);
    expect(e.holder).toBe(1 - had);
    put(w, 0, -100, 0);
    put(w, 1, 100, 0);
    e.left = 0.05;
    const seen = run(w, 0.3);
    expect(has(seen, 'boom')).toBe(true);
    expect(w.party!.winners).toEqual([had]);
  });

  it('Crown Duty: seconds add up on the wearer, and a dash knocks it off', () => {
    const w = ring('crown', 2);
    begin(w);
    put(w, 0, 0, 0);
    put(w, 1, -200, 0);
    run(w, 1.5);
    expect(w.party!.crown.holder).toBe(0);
    expect(w.party!.crew[0]!.score).toBeGreaterThan(1);
    put(w, 1, -60, 0);
    expect(has(run(w, 0.2, (pid) => (pid === 1 ? { mx: 1, my: 0, dash: true } : still)), 'loose')).toBe(true);
    expect(w.party!.crown.holder).not.toBe(0);
    w.party!.crown.holder = 0;
    w.party!.crew[0]!.score = CROWN.goal - 0.01;
    run(w, 0.1);
    expect(w.party!.winners).toEqual([0]);
  });

  it('Shard Rush: a hit spills some, and the most shards win', () => {
    const w = ring('shards', 2);
    begin(w);
    w.party!.shards = [];
    w.party!.crew[1]!.score = 20;
    put(w, 0, -60, 0);
    put(w, 1, 0, 0);
    const spill = run(w, 0.2, (pid) => (pid === 0 ? { mx: 1, my: 0, dash: true } : still)).find((e) => e.e === 'spill')!;
    expect(spill.pid).toBe(1);
    expect(spill.n).toBeGreaterThan(1);
    w.party!.crew[0]!.score = 99;
    w.party!.t = PARTY_GAMES.shards.limit;
    run(w, 0.05);
    expect(w.party!.winners).toEqual([0]);
  });

  it('Lighthouse: the light burns whoever stands in it, and lets a dash through', () => {
    const burn = (dash: boolean): PartyEvent[] => {
      const w = ring('beams', 2);
      begin(w);
      run(w, BEAMS.warm + 0.2);
      const arm = w.party!.arms[0]!;
      const a = arm.a + arm.dir * 0.12;
      put(w, 0, Math.cos(a) * 200, Math.sin(a) * 200);
      put(w, 1, -Math.cos(a) * 200, -Math.sin(a) * 200);
      // Straight at it.
      return run(w, 0.3, (pid) => (pid === 0 && dash ? { mx: Math.sin(a) * arm.dir, my: -Math.cos(a) * arm.dir, dash: true } : still));
    };
    expect(burn(false).find((e) => e.e === 'burn')).toMatchObject({ pid: 0, n: PARTY.pips - 1 });
    const clean = burn(true);
    expect(has(clean, 'burn')).toBe(false);
    expect(has(clean, 'slip')).toBe(true);
  });

  it('Comet Tennis: a dash sends a comet off, and it costs whoever it hits a life', () => {
    const w = ring('dodge', 2);
    begin(w);
    const c = w.party!.comets[0]!;
    w.party!.comets = [c];
    Object.assign(c, { x: 0, y: 0, vx: 0, vy: 0 });
    put(w, 0, -60, 0);
    put(w, 1, 200, 0);
    const seen = run(w, 0.6, (pid) => (pid === 0 ? { mx: 1, my: 0, dash: true } : still));
    expect(seen.find((e) => e.e === 'launch')).toMatchObject({ pid: 0 });
    expect(seen.find((e) => e.e === 'splat')).toMatchObject({ pid: 1, by: 0 });
    expect(w.party!.crew[1]!.pips).toBe(PARTY.pips - 1);
  });
});

describe('out, but not gone', () => {
  const rimmed = (): World => {
    const w = ring('shove', 3);
    begin(w);
    put(w, 0, 0, 40);
    put(w, 1, 0, -40);
    put(w, 2, PARTY.ring + 20, 0);
    run(w, CUSHION.wait);
    return w;
  };

  it('whoever is out rides the rim and throws cushions that shove', () => {
    const w = rimmed(), p = w.players[2]!;
    expect(Math.hypot(p.x, p.y)).toBeGreaterThan(w.party!.ring);
    const rim = w.party!.crew[2]!.rim;
    run(w, 0.4, (pid) => (pid === 2 ? { mx: 0, my: 1, dash: false } : still));
    expect(w.party!.crew[2]!.rim).toBeGreaterThan(rim);
    const d = Math.hypot(p.x, p.y - 40);
    const seen = run(w, 1, (pid) => (pid === 2 ? { mx: -p.x / d, my: (40 - p.y) / d, dash: true } : still));
    expect(has(seen, 'toss')).toBe(true);
    expect(seen.find((e) => e.e === 'thump')).toMatchObject({ pid: 0, by: 2 });
    expect(p.alive).toBe(false);
  });

  it('a dash bats a cushion aside', () => {
    const w = rimmed();
    w.party!.cushions = [{ x: 60, y: 40, vx: -CUSHION.speed, vy: 0, by: 2, t: 0 }];
    const seen = run(w, 0.15, (pid) => (pid === 0 ? { mx: 1, my: 0, dash: true } : still));
    expect(has(seen, 'bat')).toBe(true);
    expect(has(seen, 'thump')).toBe(false);
  });
});

describe('the match', () => {
  const seats = (n: number, crew: number) => Array.from({ length: n }, (_, i) => ({ ship: 'spark' as const, crew: i >= n - crew ? 'hotwire' : null, name: `S${i}` }));

  it('plays every game once before any comes round again, and never one twice running', () => {
    for (let seed = 1; seed < 40; seed++) {
      const m = new PartyMatch(seats(4, 0), PARTY_IDS, new Rng(seed));
      const played: PartyId[] = [];
      for (let i = 0; i < 8; i++) {
        played.push(m.game);
        m.award([i % 4]);
      }
      expect(new Set(played.slice(0, 6)).size).toBe(6);
      for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1]);
    }
  });

  it('three stars take the cup, and it can be shared', () => {
    const m = new PartyMatch(seats(3, 0), PARTY_IDS, new Rng(1));
    m.award([0]);
    m.award([0, 1]);
    m.award([1]);
    expect(m.close).toEqual([0, 1]);
    expect(m.over).toBe(false);
    m.award([0, 1]);
    expect(m.champions).toEqual([0, 1]);
    m.award([2]);
    expect(m.stars).toEqual([3, 3, 0]);
  });

  it('fills the table with captains whose ships nobody is flying', () => {
    for (let seed = 1; seed < 30; seed++) {
      const table = seatCrew([{ ship: 'tempest', name: 'You' }], 4, new Rng(seed));
      expect(table).toHaveLength(4);
      expect(new Set(table.map((s) => s.ship)).size).toBe(4);
      for (const s of table.slice(1)) {
        expect(STORY.pilots[s.ship]).toBe(s.crew);
        expect(PARTY_TALK[s.crew!]).toBeDefined();
      }
      expect(table.some((s) => s.ship === 'carton')).toBe(false);
    }
  });

  it('counts for the save only against the crew, and only what people won', () => {
    const save = defaultSave();
    const m = new PartyMatch(seats(4, 3), PARTY_IDS, new Rng(3));
    m.award([1]);
    bookRound(save, 'shove', m);
    expect(save.party.rounds).toEqual({});
    m.award([0]);
    bookRound(save, 'crown', m);
    expect(save.party.rounds).toEqual({ crown: 1 });
    m.award([0]);
    m.award([0]);
    expect(bookNight(save, m).map((a) => a.id)).toContain('lifeofparty');
    expect(save.party).toMatchObject({ nights: 1, wins: 1 });

    const friends = new PartyMatch(seats(2, 0), PARTY_IDS, new Rng(3));
    for (let i = 0; i < 3; i++) friends.award([0]);
    bookNight(save, friends);
    expect(save.party).toMatchObject({ nights: 2, wins: 1 });
  });

  it('goes to whoever has won every game at least once', () => {
    const save = defaultSave();
    const m = new PartyMatch(seats(2, 1), PARTY_IDS, new Rng(3));
    m.last = [0];
    const got = PARTY_IDS.map((id) => bookRound(save, id, m).map((a) => a.id));
    expect(got.at(-1)).toContain('allrounder');
    expect(got.slice(0, -1).flat()).not.toContain('allrounder');
  });

  it('a night runs from the first countdown to the cup, and a rematch keeps the table', () => {
    const night = new PartyNight({ people: [{ ship: 'spark' }], games: ['shards', 'crown'], crew: true, level: 1, seed: 8, autoplay: true });
    const said: string[] = [];
    while (!night.match.over) {
      night.open();
      for (let i = 0; i < 120 / DT && !night.world.party!.done; i++) {
        night.tick(DT, () => still);
        night.world.events.length = 0;
      }
      const game = night.match.game;
      expect(night.close()).toBe(game);
      said.push(night.talk()!.text);
    }
    expect(night.match.round).toBeGreaterThanOrEqual(PARTY.stars);
    expect(new Set(said).size).toBe(said.length);
    const again = night.again();
    expect(again.match.seats).toEqual(night.match.seats);
    expect(again.match.stars).toEqual([0, 0, 0, 0]);
    expect(again.names[0]).toBe('YOU');
  });
});

describe('the save', () => {
  it('keeps the level and the games that are off, and always leaves one on', () => {
    const save = defaultSave();
    save.party.level = 2;
    for (const id of PARTY_IDS) toggleGame(save.party, id);
    expect(gamesOn(save.party)).toEqual([PARTY_IDS.at(-1)]);
    save.party.rounds = { beams: 4 };
    expect(migrate(JSON.parse(JSON.stringify(save))).party).toEqual(save.party);
  });

  it('survives nonsense', () => {
    for (const raw of [null, 7, [], { level: 9, off: 'all', nights: -3, wins: 'x', rounds: { shove: NaN, golf: 3 } }]) {
      expect(normalizeParty(raw)).toEqual(defaultSave().party);
    }
    expect(normalizeParty({ off: [...PARTY_IDS] }).off).toEqual([]);
  });
});

describe('what the captains say', () => {
  it('fits its box and stays in character', () => {
    for (const [id, talk] of Object.entries(PARTY_TALK)) {
      const lines = [...talk.won, ...talk.lost, talk.cup];
      for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(72);
      if (id === 'nocturne') for (const l of lines) expect(l).toBe(l.toLowerCase());
      if (id === 'hotwire') for (const l of lines) expect(l).toMatch(/—$/);
    }
    expect(Object.keys(PARTY_TALK).sort()).toEqual(Object.entries(STORY.pilots).filter(([ship]) => ship !== 'carton').map(([, id]) => id).sort());
    expect(CREW_LEVELS.map((l) => l.skill)).toEqual([...CREW_LEVELS.map((l) => l.skill)].sort());
    expect(PARTY_SHIP.recharge).toBeGreaterThan(PARTY_SHIP.dashTime);
  });
});
