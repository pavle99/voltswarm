import { moveAlong } from "../enemies/enemy-core.ts";
import type { Enemy, World } from "../types.ts";

/** Unit vector and distance to the player, from before the boss's last step. Reused every tick. */
export const aim = { x: 0, y: 0, dist: 0 };

/** Walks the boss toward the player, and returns true when the chase is over. */
export function stalk(world: World, boss: Enemy): boolean {
  const dx = world.player.x - boss.x;
  const dy = world.player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  aim.x = dx / dist;
  aim.y = dy / dist;
  aim.dist = dist;
  if (dist > 2) moveAlong(boss, aim.x, aim.y, boss.speed);
  return boss.phaseT <= 0;
}
