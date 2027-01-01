import type { Boss, Enemy, World } from "../types.ts";

/** How far a living enemy in reach of (x, y) is, or -1. Its radius extends the reach. */
export function distanceInReach(e: Enemy, x: number, y: number, reach: number): number {
  if (e.dead) return -1;
  const d = Math.hypot(e.x - x, e.y - y);
  return d > reach + e.radius ? -1 : d;
}

/** Of two bosses, whether to go for `a`: not one behind its shield, then the one closer to falling. */
export function bossFirst(a: Boss, b: Boss): boolean {
  const open = a.fight.guard.shield <= 0;
  return open === b.fight.guard.shield <= 0 ? a.hp < b.hp : open;
}

/** The boss in reach of (x, y) to go for, if there is one. Any in `skip` are passed over. */
export function bossInReach(world: World, x: number, y: number, reach: number, skip?: Set<number>): Boss | null {
  let best: Boss | null = null;
  for (const boss of world.bosses) {
    if (distanceInReach(boss, x, y, reach) < 0 || skip?.has(boss.id)) continue;
    if (!best || bossFirst(boss, best)) best = boss;
  }
  return best;
}

/**
 * A boss if one is in reach of (x, y), else the enemy with the most health to start with; nearest among
 * equals. Ordinary enemies for which `passOver` holds are left out.
 */
export function toughestNear(
  world: World,
  x: number,
  y: number,
  reach: number,
  passOver?: (e: Enemy) => boolean,
): Enemy | null {
  const boss = bossInReach(world, x, y, reach);
  if (boss) return boss;
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < world.enemies.count; i++) {
    const e = world.enemies.items[i];
    const d = distanceInReach(e, x, y, reach);
    if (d < 0) continue;
    if (best && (e.maxHp < best.maxHp || (e.maxHp === best.maxHp && d >= bestDistance))) continue;
    if (passOver?.(e)) continue;
    best = e;
    bestDistance = d;
  }
  return best;
}

/** The same, as seen from the ship. */
export const toughest = (world: World, reach: number): Enemy | null =>
  toughestNear(world, world.player.x, world.player.y, reach);
