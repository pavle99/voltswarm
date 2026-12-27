/** What wake's third form and signature mod have in flight. Plain data, so a saved run keeps it. */
export interface LoopPoint {
  x: number;
  y: number;
  /** Tick it was laid. */
  at: number;
}

export interface WakeRig {
  /** Snare: the unbroken trail that can still be closed into a loop, oldest first. */
  path: LoopPoint[];
  /** Snare: seconds until another loop can go off. */
  ready: number;
  /** Snare: the last loop that went off, as x, y pairs, and the seconds it is still drawn. */
  loop: number[];
  flash: number;
}

export const createWakeRig = (): WakeRig => ({ path: [], ready: 0, loop: [], flash: 0 });
