import { afterEach, describe, expect, it } from 'vitest';
import { nameSquad, pilotName, shoutName } from '../src/meta/names';
import { PartyNight } from '../src/meta/partynight';

afterEach(() => nameSquad([]));

describe('what the squad is called', () => {
  it('goes by name, and by number for whoever gave none', () => {
    nameSquad(['Ada', undefined]);
    expect([0, 1, 2].map(pilotName)).toEqual(['Ada', 'P2', 'P3']);
    expect(shoutName(0)).toBe('ADA');
  });

  it('forgets the last squad when the next run starts', () => {
    nameSquad(['Ada', 'Moose']);
    nameSquad([]);
    expect(pilotName(1)).toBe('P2');
  });

  it('is on the cards at a party, next to the crew', () => {
    const night = new PartyNight({ people: [{ ship: 'spark', name: 'Ada' }, { ship: 'tempest' }], games: ['shove'], crew: true, level: 1, seed: 7 });
    expect(night.names.slice(0, 2)).toEqual(['ADA', 'P2']);
    expect(new Set(night.names).size).toBe(4);
    const alone = new PartyNight({ people: [{ ship: 'spark', name: 'Ada' }], games: ['shove'], crew: true, level: 1, seed: 7 });
    expect(alone.names[0]).toBe('YOU');
  });
});
