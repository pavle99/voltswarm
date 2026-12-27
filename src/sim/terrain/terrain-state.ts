/** What stands on the map for a whole run. Plain data, so a saved run keeps it. */

/** A solid round block or pillar. The only shape there is, so that nothing can get caught on it. */
export interface Cover {
  x: number;
  y: number;
  radius: number;
}

/** idle: charging from kills. ready: waiting to be touched. fuse: about to blow. spent: recovering. */
export type ReactorPhase = "idle" | "ready" | "fuse" | "spent";

export interface Reactor {
  x: number;
  y: number;
  phase: ReactorPhase;
  /** 0 to 1, how full it is. */
  charge: number;
  /** Seconds left of the fuse or of the recovery. */
  timer: number;
}

export interface Terrain {
  cover: Cover[];
  reactors: Reactor[];
}

export const emptyTerrain = (): Terrain => ({ cover: [], reactors: [] });
