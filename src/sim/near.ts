/** Walking the enemies around a point. */
import { MAX_ENEMY_RADIUS } from "./enemies/enemy-core.ts";
import type { Enemy, World } from "./types.ts";

/**
 * Visits every enemy that could reach into the circle, then the boss, which is too big for the grid.
 * These are candidates, the dead included: the caller still checks the distance.
 */
export function eachNear(world: World, x: number, y: number, radius: number, visit: (e: Enemy) => void): void {
  const { grid, enemies, boss } = world;
  const n = grid.query(x, y, radius + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss") visit(e);
  }
  if (boss) visit(boss);
}
