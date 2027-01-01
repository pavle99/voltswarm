/** The numbers of Mirage's decoys. The card texts are written from them too. */

/**
 * A decoy stands `life` seconds. Common enemies within `lure` of it go for it instead of the ship.
 * Then it explodes out to `radius`.
 */
export const DECOY = { life: 2.5, lure: 340, radius: 170, damage: 40, knockback: 70 };
/**
 * Once it is gone, its enemies turn back to the ship over `seconds`, each starting up to
 * `stagger * (steps - 1)` seconds late, so they don't all come round at once.
 */
export const TURN = { seconds: 0.45, stagger: 0.08, steps: 8 };
/**
 * Afterimage: a hit that costs health throws a decoy `distance` away, towards where the enemies within
 * `look` of the ship are thickest. Then it takes `seconds` to be ready again.
 */
export const AFTERIMAGE = { seconds: 12, distance: 130, look: 220 };
