import type { Enemy, World } from "../../src/sim/types.ts";

/** Whether the enemy can be seen at all: with Blackout only those close to the ship can. */
export function canSee({ player, rules }: World, e: Enemy): boolean {
  return (e.x - player.x) ** 2 + (e.y - player.y) ** 2 < rules.sight ** 2;
}
