/** Magnet's charge, filled by the gems collected. Apart from the pulse it pays for, which needs combat.ts. */
import { levelCost } from "../endless.ts";
import type { World } from "../types.ts";
import { SHOCKWAVE } from "./tuning.ts";

/** Worth of gems one pulse takes. It grows with the level, as the gems do; endless's dearer levels don't count. */
export const chargeNeeded = (world: World): number =>
  Math.max(SHOCKWAVE.least, (world.player.xpToNext / levelCost(world)) * SHOCKWAVE.share);

export function chargeGem(world: World, value: number): void {
  if (!world.power.magnet) return;
  const state = world.passiveState;
  state.charge = Math.min(chargeNeeded(world) * SHOCKWAVE.banked, state.charge + value);
}
