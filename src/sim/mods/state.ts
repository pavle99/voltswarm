/** What the mods have in flight. Plain data, so a saved run keeps it. */
import type { WeaponId } from "../types.ts";

/** A burst around (x, y), or a jump from there to an enemy other than `from`. Lands at the end of the tick. */
export interface Strike {
  x: number;
  y: number;
  damage: number;
  source: WeaponId;
  burst: boolean;
  from: number;
}

/** A spot a kill left burning. */
export interface Patch {
  x: number;
  y: number;
  damage: number;
  source: WeaponId;
  ticks: number;
}

export interface ModState {
  strikes: Strike[];
  patches: Patch[];
  /** Hits since the last jump, by weapon. */
  hits: Partial<Record<WeaponId, number>>;
  /** Kills since the last repair. */
  kills: number;
  /** HP Leech may repair now. It refills with time, up to its cap. */
  repairs: number;
}

export const createModState = (): ModState => ({ strikes: [], patches: [], hits: {}, kills: 0, repairs: 0 });
