/**
 * Two captains at one touch screen, face to face: the first at its bottom edge, the second at its top.
 * Everything is worked out for the one at the bottom. The other one's half is the same, turned around.
 */
export interface TableLayout {
  w: number;
  h: number;
  /** Radius of the ring on the screen. It sits in the middle and leaves a strip for each captain's hands. */
  ring: number;
  /** Dash buttons, by seat, as that captain sees the screen. */
  dash: readonly [Spot, Spot];
  /** Where a thumb would rest: only a hint, the stick starts wherever it lands. */
  stick: readonly [Spot, Spot];
  /** Top edge of the two name plates in the corners the ring leaves free, and how wide they are. */
  plateY: number;
  plateW: number;
  /** Middle of the pause button, on the screen. */
  pause: { x: number; y: number };
}
export interface Spot { x: number; y: number; r: number }

/** Room for a thumb at each end of an upright screen. */
const STRIP = 170;
const EDGE = 10;

/** All in device pixels; `dpr` of them to a CSS pixel. `safe`: what the screen's own furniture takes at the bottom and the top. */
export function tableLayout(w: number, h: number, dpr: number, safe: readonly [number, number] = [0, 0]): TableLayout {
  const short = Math.min(w, h), upright = h >= w;
  const across = upright ? Math.min(w, h - 2 * STRIP * dpr) : Math.min(h, w - 2 * STRIP * dpr);
  const ring = across / 2 - 7 * dpr, edge = EDGE * dpr;
  const r = Math.min(60, Math.max(38, (short / dpr) * 0.095)) * dpr;
  const plateW = Math.min(170 * dpr, short * 0.32);
  /** How far below the middle the ring still reaches, this far from the side. */
  const under = (aside: number): number => {
    const dx = w / 2 - aside;
    return dx < ring ? Math.sqrt(ring * ring - dx * dx) + 6 * dpr : 0;
  };
  const seat = (inset: number): { dash: Spot; stick: Spot } => {
    // Away from the edge, where there is height to spare.
    const gap = Math.min(42 * dpr, h / 2 - inset * dpr - r * 2.25 - 4 * dpr), y = h - inset * dpr - r - Math.max(6 * dpr, gap);
    return { dash: { x: w - r - 24 * dpr, y, r }, stick: { x: r + 40 * dpr, y, r: r * 1.25 } };
  };
  const [near, far] = [seat(safe[0]), seat(safe[1])];
  const pocket = under(EDGE * dpr + 42 * dpr);
  return {
    w, h, ring, dash: [near.dash, far.dash], stick: [near.stick, far.stick],
    plateW, plateY: h / 2 + Math.max(pocket > 0 ? pocket + 46 * dpr : 26 * dpr, under(edge + plateW)),
    pause: { x: w - edge - 20 * dpr, y: h / 2 + (pocket > 0 ? pocket + 20 * dpr : 0) },
  };
}

/** Whose half a finger is in. */
export const seatAt = (t: TableLayout, y: number): 0 | 1 => (y >= t.h / 2 ? 0 : 1);

/** Whether a finger is on that captain's dash button, give or take. */
export function onDash(t: TableLayout, seat: 0 | 1, x: number, y: number): boolean {
  const d = t.dash[seat], [sx, sy] = seat === 0 ? [x, y] : [t.w - x, t.h - y];
  return Math.hypot(sx - d.x, sy - d.y) <= d.r * 1.3;
}
