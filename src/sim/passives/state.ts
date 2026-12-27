/** What the passives remember during a run. */
export interface PassiveState {
  /** Thrusters' momentum, 0 to 1. */
  momentum: number;
  /** XP worth of gems saved towards Magnet's shockwaves. */
  charge: number;
  /** Seconds before the next one may go. */
  wait: number;
}

export const createPassiveState = (): PassiveState => ({ momentum: 0, charge: 0, wait: 0 });
