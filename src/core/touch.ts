/** Touch geometry is in CSS pixels, independent of HUD and world resolution. */
export const TOUCH_RADIUS = 52;

/** A finger that is up again this soon was not there to steer: it dashes. */
const TAP_MS = 220;
/** A tap that moved this far (of the stick's radius) was a flick, and says where to. */
const FLICK = 0.4;

/** What a finger did that was the only one on the glass and is gone after `ms`: a dash with a direction, one without, or nothing. */
export function tapped(dx: number, dy: number, ms: number, radius: number): { mx: number; my: number } | null {
  if (ms > TAP_MS) return null;
  const d = Math.hypot(dx, dy);
  return d >= radius * FLICK ? { mx: dx / d, my: dy / d } : { mx: 0, my: 0 };
}

export function touchVector(dx: number, dy: number, radius: number): { mx: number; my: number } {
  const distance = Math.hypot(dx, dy), dead = radius * 0.18;
  if (distance <= dead || radius <= 0) return { mx: 0, my: 0 };
  const strength = Math.min(1, (distance - dead) / (radius - dead));
  return { mx: dx / distance * strength, my: dy / distance * strength };
}

/** `side`: how much of that side of the screen is out of reach (a notch). `lefty`: the buttons go under the left thumb. */
export function dashLayout(width: number, height: number, dpr: number, side = 0, bottom = 0, lefty = false) {
  return { x: (lefty ? side + 62 : width - side - 62) * dpr, y: (height - bottom - 82) * dpr, r: 38 * dpr };
}

/** The ultimate button sits above the dash button, further in, clear of its hit area. */
export function ultLayout(dash: { x: number; y: number; r: number }, lefty = false) {
  return { x: dash.x + dash.r * (lefty ? 1.15 : -1.15), y: dash.y - dash.r * 2.2, r: dash.r * 0.8 };
}
