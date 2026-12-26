/** What the Mythics remember during a run. Plain data only: saved runs store it as it is. */

/** The stretch a ship ability tore open, burning whatever stands in it. */
export interface Rift {
  x: number;
  y: number;
  x2: number;
  y2: number;
  /** Seconds left. */
  life: number;
  /** Seconds until it burns again. */
  beat: number;
  /** How hard it burns, set by the ship's speed when it was torn. */
  force: number;
}

export interface MythicState {
  /** Gem Volley: bolts still to fire. */
  bolts: number;
  /** Slipstream: open rifts, oldest first. */
  rifts: Rift[];
  /** Siege Core: the middle of the circle, and how charged it is, 0 to 1. */
  siege: { x: number; y: number; charge: number };
  /** Shard Halo: which places in the circle hold a shard, and kills counted towards the next. */
  shards: boolean[];
  shardKills: number;
  /** Entangle: damage on its way to a neighbour. */
  passes: { x: number; y: number; damage: number; from: number }[];
}

export const createMythicState = (): MythicState => ({
  bolts: 0,
  rifts: [],
  siege: { x: 0, y: 0, charge: 0 },
  shards: [],
  shardKills: 0,
  passes: [],
});
