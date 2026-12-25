import type { SaveData } from './save';

/**
 * The Everything Catalogue: things for the bridge. Nothing in it makes anybody stronger. Each one is something
 * somebody on board has been asking for, and every few ranks there is a new page.
 */
export type ThingId =
  | 'plant' | 'mug' | 'rug' | 'eyes' | 'box' | 'lava' | 'jukebox' | 'hammock' | 'popcorn'
  | 'disco' | 'gong' | 'telescope' | 'cannon' | 'bath' | 'statue' | 'chair' | 'organ' | 'moon';

export interface ThingDef {
  id: ThingId;
  name: string;
  /** Rank that opens its page. */
  rank: number;
  cost: number;
  color: string;
}

const thing = (id: ThingId, name: string, rank: number, cost: number, color: string): ThingDef => ({ id, name, rank, cost, color });

/** In the order of the pages. */
export const THINGS: readonly ThingDef[] = [
  thing('plant', 'A Plastic Plant', 2, 150, '#7dffb2'),
  thing('mug', 'The Big Mug', 3, 250, '#ff8c42'),
  thing('rug', 'A Round Rug', 4, 400, '#ff8fb8'),
  thing('eyes', 'Googly Eyes, One Pair', 5, 600, '#7ff9ff'),
  thing('box', 'A Bigger Box', 6, 800, '#d9a86c'),
  thing('lava', 'A Lava Lamp', 7, 1100, '#b98aff'),
  thing('jukebox', 'A Jukebox', 8, 1500, '#ff4fd2'),
  thing('hammock', 'A Hammock', 9, 2000, '#6dff8a'),
  thing('popcorn', 'A Popcorn Machine', 10, 2700, '#ffe08a'),
  thing('disco', 'A Mirror Ball', 11, 3500, '#c9d6ff'),
  thing('gong', 'A Gong', 12, 4500, '#ffc93c'),
  thing('telescope', 'A Telescope', 13, 6000, '#8fb8ff'),
  thing('cannon', 'A Confetti Cannon', 14, 8000, '#ff5a72'),
  thing('bath', 'A Bathtub, Full', 15, 10_000, '#7ff9ff'),
  thing('statue', 'A Statue', 16, 13_000, '#ffd75e'),
  thing('chair', "The Captain's Recliner", 18, 17_000, '#ff8c42'),
  thing('organ', 'A Pipe Organ', 20, 22_000, '#c77dff'),
  thing('moon', 'A Moon, Small', 22, 30_000, '#ffe9c4'),
];

export const isThing = (v: unknown): v is ThingId => THINGS.some((t) => t.id === v);

export const normalizeThings = (raw: unknown): ThingId[] => (Array.isArray(raw) ? THINGS.map((t) => t.id).filter((id) => raw.includes(id)) : []);

export const owns = (save: SaveData, id: ThingId): boolean => save.things.includes(id);

/** On an open page, and not on the bridge yet. */
export const thingsForSale = (save: SaveData): ThingDef[] => THINGS.filter((t) => save.rank >= t.rank && !owns(save, t.id));

/** The page that opens next, if there is one. */
export const nextPage = (save: SaveData): ThingDef | null => THINGS.find((t) => save.rank < t.rank) ?? null;

export function buyThing(save: SaveData, id: ThingId): boolean {
  const def = thingsForSale(save).find((t) => t.id === id);
  if (!def || save.cores < def.cost) return false;
  save.cores -= def.cost;
  save.things.push(id);
  return true;
}
