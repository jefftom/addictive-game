import { describe, expect, it } from 'vitest';
import { makeRunConfig } from '../src/game/runconfig';
import { JETTISON_RANK } from '../src/game/stats';
import { applyOffer, canJettison, generateOffers, jettison, offerCandidates, offerKey, type Offer } from '../src/game/upgrades';
import { World } from '../src/game/world';

const world = (seed = 5, workshop: Record<string, number> = {}, ships?: ('spark' | 'vanguard')[]) =>
  new World(makeRunConfig({ seed, rank: 10, workshop, players: ships?.map((ship) => ({ ship })) }));

/** A hand and the index of its first card that may go. */
function deal(w: World, cache = false, pid = 0): { hand: Offer[]; i: number } {
  for (;;) {
    const hand = generateOffers(w, 3, cache, pid);
    const i = hand.findIndex(canJettison);
    if (i >= 0) return { hand, i };
  }
}

describe('jettison', () => {
  it('replaces one card, keeps the others and never deals the thrown one again', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = world(seed);
      const { hand, i } = deal(w, seed % 3 === 0);
      const next = jettison(w, hand, i, seed % 3 === 0)!;
      expect(next).toHaveLength(3);
      expect(new Set(next.map(offerKey)).size).toBe(3);
      hand.forEach((o, j) => { if (j !== i) expect(next[j]).toBe(o); });
      const gone = offerKey(hand[i]!);
      expect(offerKey(next[i]!)).not.toBe(gone);
      for (let k = 0; k < 40; k++) expect(generateOffers(w, 3).map(offerKey)).not.toContain(gone);
    }
  });

  it('costs one charge and stops when they run out', () => {
    const w = world(5, { airlock: 2 });
    expect(w.players[0]!.jettisons).toBe(3);
    for (let left = 2; left >= 0; left--) {
      const { hand, i } = deal(w);
      expect(jettison(w, hand, i)).not.toBeNull();
      expect(w.players[0]!.jettisons).toBe(left);
    }
    const { hand, i } = deal(w);
    expect(jettison(w, hand, i)).toBeNull();
    expect(w.players[0]!.jettisoned).toHaveLength(3);
  });

  it('refuses upgrades to fitted gear, evolutions and bonus cards without charging', () => {
    const w = world();
    const own = w.players[0]!.build.weapons[0]!.id;
    const hand: Offer[] = [{ kind: 'weapon', id: own, level: 2, isNew: false }, { kind: 'evolve', id: own }, { kind: 'heal' }];
    for (let i = 0; i < 4; i++) expect(jettison(w, hand, i)).toBeNull();
    expect(w.players[0]!.jettisons).toBe(1);
  });

  it('is unlocked by rank and belongs to one captain', () => {
    expect(new World(makeRunConfig({ seed: 1, rank: JETTISON_RANK - 1 })).players[0]!.jettisons).toBe(0);
    expect(new World(makeRunConfig({ seed: 1, rank: JETTISON_RANK })).players[0]!.jettisons).toBe(1);
    const w = world(5, {}, ['spark', 'vanguard']);
    const { hand, i } = deal(w, false, 1);
    jettison(w, hand, i, false, 1);
    const key = offerKey(hand[i]!);
    expect([w.players[0]!.jettisons, w.players[1]!.jettisons]).toEqual([1, 0]);
    expect(offerCandidates(w, true, 1).map((c) => offerKey(c.offer))).not.toContain(key);
    if (!key.endsWith(w.players[0]!.build.weapons[0]!.id)) expect(offerCandidates(w, true, 0).map((c) => offerKey(c.offer))).toContain(key);
  });

  it('still deals a full hand once almost everything is gone', () => {
    const w = world(8, { airlock: 2 });
    const p = w.players[0]!;
    p.jettisons = 99;
    for (let n = 0; n < 60; n++) {
      const hand = generateOffers(w, 3);
      const i = hand.findIndex(canJettison);
      if (i < 0) break;
      const next = jettison(w, hand, i)!;
      expect(new Set(next.map(offerKey)).size).toBe(3);
    }
    applyOffer(w, generateOffers(w, 3)[0]!);
    expect(generateOffers(w, 3)).toHaveLength(3);
  });
});
