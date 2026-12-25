import { platform } from '../platform/platform';
import type { SaveStorage } from '../platform/storage';

/**
 * The BIG fridge: postcards the player wants to look at again. They stay on
 * this device, next to the save and not in it, because pictures are heavy.
 */

export const FRIDGE_KEY = 'shardstorm.fridge';
/** Magnets. When they run out the player says which card comes down; the fridge never drops one itself. */
export const FRIDGE_ROOM = 12;
/** Characters a picture may take, so that a full fridge never crowds out the save. */
const HEAVIEST = 200_000;
const JPEG = 'data:image/jpeg;base64,';

export interface Pinned {
  img: string;
  text: string;
}

const store = (): SaveStorage => platform().storage;

const fine = (c: unknown): c is Pinned => {
  const { img, text } = (c ?? {}) as Partial<Pinned>;
  return typeof img === 'string' && img.startsWith(JPEG) && img.length <= HEAVIEST && /^[\w+/=]*$/.test(img.slice(JPEG.length)) && typeof text === 'string';
};

/** The cards on the door, the latest first. */
export function fridge(at: SaveStorage = store()): Pinned[] {
  try {
    const all: unknown = JSON.parse(at.getItem(FRIDGE_KEY) ?? '[]');
    return Array.isArray(all) ? all.filter(fine).slice(0, FRIDGE_ROOM).map(({ img, text }) => ({ img, text: text.slice(0, 300) })) : [];
  } catch {
    return [];
  }
}

const hang = (cards: readonly Pinned[], at: SaveStorage): void => at.setItem(FRIDGE_KEY, JSON.stringify(cards));

/** False when there is no magnet left, the picture is not one, or the device has no room for it. */
export function pin(card: Pinned, at: SaveStorage = store()): boolean {
  const cards = fridge(at);
  if (cards.length >= FRIDGE_ROOM || !fine(card)) return false;
  hang([card, ...cards], at);
  if (at.kept?.(FRIDGE_KEY) ?? true) return true;
  // A card that would be gone after a restart is not on the fridge.
  hang(cards, at);
  return false;
}

/** Puts a whole door up, of a captain who came from somewhere else. */
export function fillFridge(cards: readonly Pinned[], at: SaveStorage = store()): void {
  hang(cards.filter(fine).slice(0, FRIDGE_ROOM), at);
  if (!(at.kept?.(FRIDGE_KEY) ?? true)) clearFridge(at);
}

export function unpin(i: number, at: SaveStorage = store()): void {
  hang(fridge(at).filter((_, n) => n !== i), at);
}

export const clearFridge = (at: SaveStorage = store()): void => at.removeItem(FRIDGE_KEY);
