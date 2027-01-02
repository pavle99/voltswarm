/** Magnet's charge, filled by time and the gems collected. Apart from the pulse it pays for, which needs combat.ts. */
import { xpForLevel } from "../loot/level-price.ts";
import type { World } from "../types.ts";
import { SHOCKWAVE } from "./tuning.ts";

/** Worth of gems one pulse takes. It grows with the level, as the gems do; endless's fixed price doesn't count. */
export const chargeNeeded = (world: World): number =>
  Math.max(SHOCKWAVE.least, (world.endless ? xpForLevel(world.player.level) : world.player.xpToNext) * SHOCKWAVE.share);

/** Adds to the charge, up to what can wait. */
export function addCharge(world: World, value: number): void {
  if (!world.power.magnet) return;
  const state = world.passiveState;
  state.charge = Math.min(chargeNeeded(world) * SHOCKWAVE.banked, state.charge + value);
}
