/** On its own so that the dash can feed the quake without importing the traits that read the dash. */
import type { World } from "../types.ts";
import { QUAKE } from "./tuning.ts";

/** What the slam hit counts towards the next quake. */
export function slamCharge(world: World, hits: number): void {
  world.trait.charge = Math.min(1, world.trait.charge + hits * QUAKE.slam);
}
