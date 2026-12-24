import { describe, expect, it } from 'vitest';
import { Input } from '../src/core/input';
import { onDash, seatAt, tableLayout } from '../src/core/table';
import { PARTY } from '../src/game/content/party';
import { makePartyConfig } from '../src/game/runconfig';
import { World } from '../src/game/world';
import { PartyNight } from '../src/meta/partynight';

/** CSS pixels: small and tall phones both ways up, tablets, a square window. */
const SCREENS: [number, number][] = [[360, 640], [412, 839], [390, 844], [863, 360], [915, 412], [768, 1024], [1024, 768], [810, 1080], [700, 700]];

describe('two captains at one touch screen', () => {
  it('gives each of them a dash button and a thumb rest off the ring and on the screen, whatever the screen', () => {
    for (const [w, h] of SCREENS) for (const dpr of [1, 2]) for (const safe of [[0, 0], [34, 59]] as const) {
      const t = tableLayout(w * dpr, h * dpr, dpr, safe), at = `${w}x${h}@${dpr}`;
      expect(t.ring, at).toBeGreaterThan(110 * dpr);
      for (const s of [...t.dash, ...t.stick]) {
        expect(s.x - s.r, at).toBeGreaterThanOrEqual(0);
        expect(s.x + s.r, at).toBeLessThanOrEqual(t.w);
        expect(s.y + s.r, at).toBeLessThanOrEqual(t.h);
        expect(s.y - s.r, at).toBeGreaterThan(t.h / 2);
      }
      for (const d of t.dash) expect(Math.hypot(d.x - t.w / 2, d.y - t.h / 2) - d.r, at).toBeGreaterThan(t.ring);
      // Nobody pauses by dashing.
      expect(Math.hypot(t.dash[0].x - t.pause.x, t.dash[0].y - t.pause.y), at).toBeGreaterThan(t.dash[0].r + 20 * dpr);
    }
  });

  it('knows whose half a finger is in, and mirrors the button at the far end', () => {
    const t = tableLayout(824, 1678, 2), [near, far] = t.dash;
    expect([seatAt(t, 1600), seatAt(t, 100)]).toEqual([0, 1]);
    expect(onDash(t, 0, near.x, near.y)).toBe(true);
    expect(onDash(t, 0, 150, near.y)).toBe(false);
    expect(onDash(t, 1, t.w - far.x, t.h - far.y)).toBe(true);
    expect(onDash(t, 1, far.x, t.h - far.y)).toBe(false);
  });

  it('starts both at their own end, and the crew at the sides', () => {
    for (const n of [2, 4]) {
      const w = new World(makePartyConfig('shove', 3, Array.from({ length: n }, () => ({ ship: 'spark' as const })), true));
      const spots = [[0, PARTY.spots], [0, -PARTY.spots], [PARTY.spots, 0], [-PARTY.spots, 0]];
      w.players.forEach((p, i) => {
        expect(p.x).toBeCloseTo(spots[i]![0]!, 3);
        expect(p.y).toBeCloseTo(spots[i]![1]!, 3);
      });
    }
  });

  it('keeps them there for the rematch', () => {
    const people = [{ ship: 'spark' as const }, { ship: 'vanguard' as const }];
    const night = new PartyNight({ people, games: ['crown'], crew: true, level: 0, seed: 4, across: true });
    expect(night.names.slice(0, 2)).toEqual(['P1', 'P2']);
    const again = night.again();
    expect([again.across, again.people]).toEqual([true, 2]);
    expect(again.open().players[1]!.y).toBeLessThan(0);
  });
});

describe('who feels it', () => {
  it('a phone shakes for whoever holds it, and never for the crew', () => {
    const input = new Input();
    input.lastDevice = 'touch';
    const feels = (): unknown[] => [0, 1, 2, 3].map((pid) => input.outlet(pid));
    expect(feels()).toEqual(['phone', null, null, null]);
    input.setMode('table');
    expect(feels()).toEqual(['phone', 'phone', null, null]);
  });
});
