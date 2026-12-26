import type { Enemy, World } from "../types.ts";

/** How far a living enemy in reach of (x, y) is, or -1. Its radius extends the reach. */
export function distanceInReach(e: Enemy, x: number, y: number, reach: number): number {
  if (e.dead) return -1;
  const d = Math.hypot(e.x - x, e.y - y);
  return d > reach + e.radius ? -1 : d;
}

/** The boss if it is in reach, else the enemy with the most health to start with; nearest among equals. */
export function toughest(world: World, reach: number): Enemy | null {
  const { x, y } = world.player;
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    const d = distanceInReach(e, x, y, reach);
    if (d < 0) continue;
    if (e.kind === "boss") return e;
    if (best && (e.maxHp < best.maxHp || (e.maxHp === best.maxHp && d >= bestDistance))) continue;
    best = e;
    bestDistance = d;
  }
  return best;
}
