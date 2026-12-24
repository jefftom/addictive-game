import type { Settings } from './save';

/** When the fleet hangs its lanterns: by the calendar, all year round, or not at all. */
export type WinterMode = 'season' | 'on' | 'off';
export const WINTER_MODES: readonly WinterMode[] = ['season', 'on', 'off'];

/** Lantern Week: 18 December to 2 January, by the captain's own clock. Looks only, and never the only chance to see them. */
export function lanternWeek(now: Date): boolean {
  const day = now.getDate();
  return now.getMonth() === 11 ? day >= 18 : now.getMonth() === 0 && day <= 2;
}

export function isWinter(settings: Pick<Settings, 'winter'>, now: Date): boolean {
  return settings.winter === 'on' || (settings.winter === 'season' && lanternWeek(now));
}
