/** The latest hits on the player, so the end screen can say why a run ended. */
import type { World } from "./types.ts";

export const HITS_KEPT = 3;

/** One hit on the player. */
export interface Hit {
  source: string;
  damage: number;
  /** Sim seconds into the run. */
  time: number;
}

/** `source` is the lower-case text of the hurt event. */
export function rememberHit(world: World, damage: number, source: string): void {
  world.hits.push({ source, damage, time: world.time });
  if (world.hits.length > HITS_KEPT) world.hits.shift();
}
