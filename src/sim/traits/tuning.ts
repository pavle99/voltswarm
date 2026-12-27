/** The numbers of the ship traits. The card texts are written from them too. */

/**
 * Spark: an enemy dashed through, `reach` past the hull, takes `damage` once a dash and gives back
 * `refund` of the recharge, up to `most` of it.
 */
export const ARC_DASH = { damage: 9, reach: 10, refund: 0.06, most: 0.3 };
/**
 * Wisp: an enemy or shot that comes within `band` of the hull and leaves without a hit landing is a
 * near miss. `misses` of them raise a veil that takes the next hit. A boss counts again after `bossRearm` seconds.
 */
export const VEIL = { band: 40, misses: 3, invuln: 1, bossRearm: 3 };
/**
 * Bastion: enemies within `reach` build the quake, up to `most` of them counting; a full crowd
 * takes `seconds`. Each enemy the slam hits adds `slam` of a charge. The quake hits out to `radius`.
 */
export const QUAKE = { reach: 115, most: 8, seconds: 3.5, slam: 0.04, radius: 180, damage: 22, knockback: 35 };
