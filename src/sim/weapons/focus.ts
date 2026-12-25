import type { Enemy, World } from '../types.ts';

/** The boss if it is in reach, else the enemy with the most health to start with; nearest among equals. */
export function toughest(world: World, reach: number): Enemy | null {
  const { x, y } = world.player;
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    if (e.dead) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > reach + e.radius) continue;
    if (e.kind === 'boss') return e;
    if (best && (e.maxHp < best.maxHp || (e.maxHp === best.maxHp && d >= bestDistance))) continue;
    best = e;
    bestDistance = d;
  }
  return best;
}
