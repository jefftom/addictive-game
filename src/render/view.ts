/** The visible part of the world, in world units. */
export interface ViewRect { x: number; y: number; w: number; h: number }

/** True if a circle could touch the view. */
export function seen(v: ViewRect, x: number, y: number, r: number): boolean {
  return x > v.x - r && x < v.x + v.w + r && y > v.y - r && y < v.y + v.h + r;
}
