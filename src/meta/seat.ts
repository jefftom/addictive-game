/**
 * Up to four captains share a device. What is too heavy for the save, their postcards and the run they left open,
 * lies next to it under the number of their chair; the first chair's lies where it always did.
 */
let seat = 0;

export const takeSeat = (n: number): void => void (seat = n);

export const seatKey = (key: string): string => (seat === 0 ? key : `${key}.${seat}`);

/** Does something at another captain's place. */
export function atSeat<T>(n: number, act: () => T): T {
  const was = seat;
  seat = n;
  try {
    return act();
  } finally {
    seat = was;
  }
}
