/** What arc's third form and signature mod have in flight. Plain data, so a saved run keeps it. */
export interface ArcRig {
  /** Enemies Grounding holds where they are, and the ticks each has left. */
  held: { id: number; ticks: number }[];
}

export const createArcRig = (): ArcRig => ({ held: [] });
