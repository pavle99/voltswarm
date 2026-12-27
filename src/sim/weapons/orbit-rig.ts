/** What orbit's third form and signature mod have in flight. Plain data, so a saved run keeps it. */

/** One Boomerang blade's throw. It rides at home while `ticks` is 0. */
export interface Flight {
  /** Ticks flown, out of `ticks`. */
  at: number;
  ticks: number;
  /** Where it was thrown, and how far out it turns. */
  angle: number;
  reach: number;
  /** The enemy it was thrown at, so the next blade picks another. */
  target: number;
  /** Ids of the enemies this leg has already cut. */
  cut: number[];
}

export interface OrbitRig {
  /** By the blade's place in `world.blades`. */
  flights: Flight[];
  /** Throws so far. Every other one goes for the boss. */
  thrown: number;
}

export const createOrbitRig = (): OrbitRig => ({ flights: [], thrown: 0 });
