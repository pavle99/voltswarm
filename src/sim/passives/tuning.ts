/** Numbers for what Thrusters, Magnet and Breaker do beyond their plain stat. Per summed level. */
export const MOMENTUM = {
  /** Damage the engines always add, and what full momentum adds on top. */
  idle: 0.06,
  damage: 0.06,
  /** Seconds of moving to fill it, and of standing to lose it all. */
  build: 2,
  drain: 3,
} as const;

/** Share of max HP Regenerator repairs a second, per summed level. */
export const REGENERATOR = { share: 0.002 } as const;

/** Crit chance Targeting adds per summed level. */
export const TARGETING_CRIT = 0.12;

export const CRACK = {
  /** Extra damage a cracked enemy takes. */
  damage: 0.04,
  seconds: 4,
} as const;

export const SHOCKWAVE = {
  radius: 240,
  /** Before time and difficulty scaling. */
  damage: 45,
  knockback: 60,
  /** Share of a level's XP that fills one charge, and the least it takes. */
  share: 1 / 6,
  least: 6,
  /** Seconds a charge takes to fill with no gems at all. */
  seconds: 7,
  /** Seconds between two pulses, and how many charges can wait, so a Magnet pickup gives only a few. */
  gap: 1,
  banked: 2,
} as const;
