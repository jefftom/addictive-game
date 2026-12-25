/** What the pilots of the squad in the air are called. Empty in a solo run. */
let names: readonly string[] = [];

export const nameSquad = (squad: readonly (string | undefined)[]): void => void (names = squad.map((n) => n ?? ''));

/** Their name, or their number for whoever has not given one. */
export const pilotName = (pid: number): string => names[pid] || `P${pid + 1}`;

/** For call-outs, which are all in capitals. */
export const shoutName = (pid: number): string => pilotName(pid).toUpperCase();
