/** How much gives way around the player's ship, so it is never lost in its own fight. Pure. */

/** World units from the ship: fully quietened within INNER, untouched beyond OUTER. */
const QUIET_INNER = 50;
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

/** Gems this far beyond the pickup radius are still fully bright, and dim over the next stretch. */
export const GEM_BRIGHT_PAST = 90;
export const GEM_FADE = 260;
/** Opacity of a far gem: still easy to walk to. */
export const GEM_FAR_ALPHA = 0.4;
/** A gem worth this much or more never dims, and is drawn as a big one. */
export const BIG_GEM = 5;

/** Opacity of a gem (dx, dy) from the ship. Big, triple, five-fold and pulled gems never dim. */
export function gemOpacity(
  gem: { pulled: boolean; value: number; multiplier?: number },
  dx: number,
  dy: number,
  pickupRadius: number,
): number {
  const bright = gem.pulled || gem.value >= BIG_GEM || (gem.multiplier ?? 1) >= 3;
  return bright ? 1 : gemFade(dx, dy, pickupRadius);
}

/** Opacity of a small resting gem (dx, dy) from the ship. */
export function gemFade(dx: number, dy: number, pickupRadius: number): number {
  const near = pickupRadius + GEM_BRIGHT_PAST;
  const d2 = dx * dx + dy * dy;
  // Most gems are settled by the squared distance alone.
  if (d2 <= near * near) return 1;
  if (d2 >= (near + GEM_FADE) ** 2) return GEM_FAR_ALPHA;
  const k = (Math.sqrt(d2) - near) / GEM_FADE;
  return 1 - (1 - GEM_FAR_ALPHA) * k * k * (3 - 2 * k);
}

/** Share of the sight within which an enemy is fully lit. */
const LIT_SHARE = 0.7;

/** Opacity of an enemy (dx, dy) from the ship in Blackout: 1 near it, 0 from `sight` on. */
export function sightFade(dx: number, dy: number, sight: number): number {
  if (sight === Infinity) return 1;
  const d2 = dx * dx + dy * dy;
  if (d2 >= sight * sight) return 0;
  const lit = sight * LIT_SHARE;
  if (d2 <= lit * lit) return 1;
  const k = (Math.sqrt(d2) - lit) / (sight - lit);
  return 1 - k * k * (3 - 2 * k);
}
