/** For Wisp's near misses: 0 not yet close, 1 close now, 2 spent. */
export type Near = 0 | 1 | 2;

/** What the ship's trait remembers; see traits/traits.ts. Plain data only. */
export interface TraitState {
  /** Wisp: the share of a veil gathered, 1 while it is up. Bastion: the share of a quake built. Mirage: how ready the next decoy is. */
  charge: number;
  /** Spark: the dash moved the ship this tick, and the ids it has zapped on the way. */
  sweeping: boolean;
  zapped: number[];
  /** Wisp: seconds before the boss can be a near miss again. */
  bossRearm: number;
}
