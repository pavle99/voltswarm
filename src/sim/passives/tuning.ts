/** Numbers for what Thrusters, Magnet and Breaker do beyond their plain stat. Per summed level. */
export const MOMENTUM = {
  /** Damage at full momentum. */
  damage: 0.1,
  /** Seconds of moving to fill it, and of standing to lose it all. */
  build: 3,
  drain: 0.75,
} as const;

/** Share of max HP Regenerator repairs a second, per summed level. */
export const REGENERATOR = { share: 0.001 } as const;

/** Crit chance Targeting adds per summed level. */
export const TARGETING_CRIT = 0.12;

export const CRACK = {
  /** Extra damage a cracked enemy takes. */
  damage: 0.04,
  seconds: 4,
} as const;

export const SHOCKWAVE = {
  radius: 190,
  /** Before time and difficulty scaling. */
  damage: 24,
  knockback: 60,
  /** Share of a level's XP that fills one charge, and the least it takes. */
  share: 1 / 4,
  least: 6,
  /** Seconds between two pulses, and how many charges can wait, so a Magnet pickup gives only a few. */
  gap: 1,
  banked: 2,
} as const;
