/** The numbers of the newer Mythics. The card texts are written from them too. */

/** Bolts per gem hit the closest enemy within `reach`. At most `perTick` leave at once and `most` wait for a target. */
export const VOLLEY = { damage: 13, reach: 420, perTick: 2, most: 90 };
/** `cooldown` is the share of the ship ability's own that is left. */
export const RIFT = { damage: 14, width: 62, life: 3, every: 0.4, slow: 0.6, most: 6, cooldown: 0.5 };
/** Damage added at a full charge, which takes `seconds` inside the circle. */
export const SIEGE = { radius: 130, seconds: 5, damage: 0.9 };
/** A shard per `kills`, up to `places` of them, circling at `radius`. */
export const HALO = { damage: 26, blast: 62, kills: 6, places: 8, radius: 105, spin: 2.6, size: 10 };
/** At most `most` hits are passed on per tick, so a screenful of them stays cheap. */
export const ENTANGLE = { share: 0.4, slow: 1.5, reach: 140, most: 40 };
/** Extra damage to enemies this close, for a slower ship. */
export const HORIZON = { radius: 190, damage: 0.6, speed: 0.85 };
/** Fire rate added at full health, and as much more as health is missing. */
export const REDLINE = { base: 0.15, missing: 1 };
export const REACTOR = { damage: 2, hp: 0.5 };
