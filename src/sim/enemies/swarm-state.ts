/** ring: closes in with one gap. wall: a line sweeping across. rush: a column of darts. */
export type SwarmKind = "ring" | "wall" | "rush";

/** The timed swarm events of a run. */
export interface SwarmState {
  /** Tick of the next warning. */
  next: number;
  /** Events announced or skipped so far. */
  count: number;
  /** Where this run's rotation of kinds starts. */
  first: number;
  /** Tick the announced event arrives; 0 when none is pending. */
  strikeAt: number;
  kind: SwarmKind;
  /** The side it comes from, or where the ring is open. */
  dirX: number;
  dirY: number;
}
