/** A stretch of ground Afterglow left burning, from (x, y) to (x2, y2). */
export interface Burn {
  x: number;
  y: number;
  x2: number;
  y2: number;
  width: number;
  damage: number;
  ticks: number;
}

/** What lance's third form and signature mod have in flight. Plain data, so a saved run keeps it. */
export interface LanceRig {
  burns: Burn[];
}

export const createLanceRig = (): LanceRig => ({ burns: [] });
