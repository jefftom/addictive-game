import { describe, expect, it } from 'vitest';
import { RULE_IDS } from '../src/game/content/rules';
import { DOORS, doorNews, doorOpen, type DoorId } from '../src/meta/doors';
import { defaultSave, type SaveData } from '../src/meta/save';

const ids = Object.keys(DOORS) as DoorId[];
const flown = (runs: number): SaveData => {
  const s = defaultSave();
  s.stats.runs = runs;
  return s;
};
const open = (s: SaveData): DoorId[] => ids.filter((id) => doorOpen(s, id));

describe('the title screen opens up', () => {
  it('nothing on the first visit, everything after five runs, and never a door that shuts again', () => {
    expect(open(flown(0))).toEqual([]);
    expect(open(flown(5))).toEqual(ids);
    for (let n = 0; n < 7; n++) for (const id of open(flown(n))) expect(doorOpen(flown(n + 1), id)).toBe(true);
  });

  it('every one of the first runs brings something new, and says so', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(open(flown(n)).length).toBeGreaterThan(open(flown(n - 1)).length);
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => doorNews(flown(n))?.name ?? null)).toEqual([null, 'NEW ON THE TITLE SCREEN', 'TRIALS', 'PARTY GAMES', 'HOUSE RULES', "CAPTAINS' ROW", null]);
    // The text counts them.
    expect(doorNews(flown(4))!.text).toContain('Eighteen');
    expect(RULE_IDS).toHaveLength(18);
  });

  it('opens early for whoever has something waiting', () => {
    const dared = flown(0);
    dared.dares = [{ code: 'SHD-X', best: null }] as unknown as SaveData['dares'];
    expect(open(dared)).toEqual(['trials']);
    const won = flown(1);
    won.storm.unlocked = 1;
    expect(doorOpen(won, 'storm')).toBe(true);
    const guest = flown(0);
    guest.house.best['2:ice'] = { score: 1, time: 1, runs: 1 };
    expect(open(guest)).toEqual(['house']);
    guest.house.best = { '1:coffee': { score: 1, time: 1, runs: 1 } };
    expect(open(guest)).toEqual([]);
    guest.house.best = { '1:row': { score: 1, time: 1, runs: 1, falls: [40] } };
    expect(open(guest)).toEqual(['row']);
  });
});
