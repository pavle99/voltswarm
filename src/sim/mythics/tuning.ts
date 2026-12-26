/** The numbers of the newer Mythics. The card texts are written from them too. */

/** Bolts per gem hit the closest enemy within `reach`. At most `perTick` leave at once and `most` wait for a target. */
export const VOLLEY = { damage: 4, reach: 420, perTick: 2, most: 90 };
/** `cooldown` is the share of the ship ability's own that is left. */
export const RIFT = { damage: 18, width: 62, life: 3, every: 0.4, slow: 0.6, most: 6, cooldown: 0.5 };
/** Damage added at a full charge, which takes `seconds` inside the circle. */
export const SIEGE = { radius: 180, seconds: 4, damage: 1 };
/** A shard per `kills`, up to `places` of them, circling at `radius`. */
export const HALO = { damage: 20, blast: 70, kills: 10, places: 8, radius: 105, spin: 2.6, size: 10 };
/** At most `most` hits are passed on per tick, so a screenful of them stays cheap. */
export const ENTANGLE = { share: 0.25, slow: 1.5, reach: 140, most: 40 };
/** Extra damage to enemies this close, for a slower ship. */
export const HORIZON = { radius: 220, damage: 0.6, speed: 0.92 };
/** Fire rate added at full health, and as much more as health is missing. */
export const REDLINE = { base: 0.2, missing: 0.8 };
/** `damage` comes on top of the extra projectiles. */
export const TWIN = { projectiles: 2, damage: 0.2 };
export const REACTOR = { damage: 2, hp: 0.5 };
