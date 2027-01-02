/** The modifiers a run can have, and the rules they add up to. */

/** Optional difficulty switches, chosen before a run. */
export type ModifierId =
  | "overclock"
  | "hardened"
  | "swarm"
  | "frenzy"
  | "fragile"
  | "famine"
  | "scarred"
  | "shielded"
  | "draft"
  | "early"
  | "blackout";

/** A modifier as a run has it: the id alone at rank 1, with the rank after a colon above that. */
export type ModifierPick = ModifierId | `${"hardened" | "swarm" | "frenzy"}:${2 | 3}`;

/** Multipliers derived from the chosen modifiers. 1 means unchanged. */
export interface Rules {
  /** Real-time speed of the whole simulation (the sim itself still ticks at DT). */
  timeScale: number;
  enemyHp: number;
  enemySpeed: number;
  enemyDamage: number;
  spawnRate: number;
  /**
   * How many times as many enemies the modifiers bring; each is worth that much less XP and score. The extra
   * ones of Threat levels are not in it: they count in full.
   */
  crowd: number;
  playerHp: number;
  pickupRate: number;
  healDrops: boolean;
  /** Multiplies the boss's health, on top of enemyHp. */
  bossHp: number;
  /** Multiplies the time between elites. */
  eliteGap: number;
  /** Elites have two types instead of one. */
  twinElites: boolean;
  /** Every hit costs some max HP. */
  scarring: boolean;
  /** Enemies ignore the first hit. */
  shielded: boolean;
  /** Cards dealt to choose from. */
  cards: number;
  /** Seconds into the run at which the boss arrives. */
  bossAt: number;
  /** How far from the ship an enemy can be seen. */
  sight: number;
}
