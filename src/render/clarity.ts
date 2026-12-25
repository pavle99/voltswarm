/** How much gives way around the player's ship, so it is never lost in its own fight. Pure. */

/** World units from the ship: fully quietened within INNER, untouched beyond OUTER. */
export const QUIET_INNER = 50;
export const QUIET_OUTER = 170;
/** Enemies hit this close to the ship flash softly instead of white. */
export const SOFT_FLASH_RADIUS = 120;

/** Opacity factor for something (dx, dy) from the ship: `floor` on top of it, 1 away from it. */
export function shipFade(dx: number, dy: number, floor: number): number {
  const d2 = dx * dx + dy * dy;
  if (d2 >= QUIET_OUTER * QUIET_OUTER) return 1;
  const k = Math.max(0, (Math.sqrt(d2) - QUIET_INNER) / (QUIET_OUTER - QUIET_INNER));
  return floor + (1 - floor) * k * k * (3 - 2 * k);
}
