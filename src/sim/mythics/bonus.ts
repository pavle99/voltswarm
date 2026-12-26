/** Mythics that change how hard and how fast everything hits. */
import type { Enemy, World } from "../types.ts";
import { siegeBonus } from "./siege.ts";

/** Event Horizon: extra damage to enemies this close, for a slower ship. */
export const HORIZON = { radius: 190, damage: 0.6, speed: 0.85 };
/** Redline: fire rate added at full health, and as much more as health is missing. */
export const REDLINE = { base: 0.15, missing: 1 };
export const REACTOR_DAMAGE = 2;

function horizonBonus({ player }: World, e: Enemy): number {
  const reach = HORIZON.radius + e.radius;
  return (e.x - player.x) ** 2 + (e.y - player.y) ** 2 <= reach * reach ? 1 + HORIZON.damage : 1;
}

/** What Mythics multiply a hit on this enemy by. */
export function damageAgainst(world: World, e: Enemy): number {
  let bonus = 1;
  if (world.mythics.includes("horizon")) bonus *= horizonBonus(world, e);
  if (world.mythics.includes("siege")) bonus *= siegeBonus(world);
  return bonus;
}

/** How much faster weapons fire. */
export function fireRate(world: World): number {
  if (!world.mythics.includes("redline")) return 1;
  const { hp, maxHp } = world.player;
  return 1 + REDLINE.base + REDLINE.missing * Math.min(1, Math.max(0, 1 - hp / maxHp));
}
