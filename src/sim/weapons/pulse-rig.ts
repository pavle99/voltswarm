/** What pulse's third form and signature mod have in flight. Plain data, so a saved run keeps it. */
export interface PulseRig {
  /** Aftershock: where the ship has lately been, oldest first, as x, y pairs. */
  trail: number[];
  /** The strong enemies alive last tick, and where they stood. */
  watched: { id: number; x: number; y: number }[];
  /** The first tick another death may send out a ring. */
  readyAt: number;
}

export const createPulseRig = (): PulseRig => ({ trail: [], watched: [], readyAt: 0 });
