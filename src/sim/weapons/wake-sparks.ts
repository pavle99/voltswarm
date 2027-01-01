/** What the Wake's trail touches, and the sparks that jump from it to enemies that don't. */
import { damageEnemy } from "../combat.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import type { Ember, Enemy, World } from "../types.ts";

/** Places along the trail tried for each spark before giving up on it. */
const TRIES = 4;
/** Steps of this share of the trail spread any number of tries evenly along it. */
const GOLDEN = 0.618034;

export interface SparkStats {
  sparks: number;
  reach: number;
  spark: number;
}

export function onEmber(e: Enemy, { x, y, width }: Ember): boolean {
  const reach = width + e.radius;
  return (e.x - x) ** 2 + (e.y - y) ** 2 <= reach * reach;
}

const gapBetween = (e: Enemy, m: Ember): number => Math.hypot(e.x - m.x, e.y - m.y) - m.width - e.radius;

/** The part of the trail closest to an enemy. Only call it while there is a trail. */
export function closestEmber(world: World, e: Enemy): Ember {
  const { items, count } = world.embers;
  let best = items[0];
  let gap = gapBetween(e, best);
  for (let i = 1; i < count; i++) {
    const next = gapBetween(e, items[i]);
    if (next >= gap) continue;
    gap = next;
    best = items[i];
  }
  return best;
}

/** How far an enemy's edge is from the edge of the trail. Negative when it touches. */
export const gapTo = (world: World, e: Enemy): number => gapBetween(e, closestEmber(world, e));

export function onTrail(world: World, e: Enemy): boolean {
  const { items, count } = world.embers;
  for (let i = 0; i < count; i++) if (onEmber(e, items[i])) return true;
  return false;
}

/** Enemies this round of sparks may not jump to. */
const spent = new Set<number>();

/** The enemy closest to this ember that no part of the trail touches. */
function sparkTarget(world: World, ember: Ember, reach: number): Enemy | null {
  const { enemies, grid, bosses } = world;
  let best: Enemy | null = null;
  let gap = reach;
  const consider = (e: Enemy): void => {
    const next = gapBetween(e, ember);
    if (next > gap || e.dead || spent.has(e.id) || onTrail(world, e)) return;
    gap = next;
    best = e;
  };
  // Bosses are too big for the grid query, so they are looked at on their own.
  for (const boss of bosses) consider(boss);
  const n = grid.query(ember.x, ember.y, ember.width + reach + MAX_ENEMY_RADIUS);
  for (let k = 0; k < n; k++) consider(enemies.items[grid.found[k]]);
  return best;
}

/** One round of sparks from places spread along the trail, each to a different enemy. `struck` gets none. */
export function throwSparks(world: World, stats: SparkStats, damage: number, struck?: Enemy): void {
  const { embers, events } = world;
  let left = stats.sparks + world.stats.extraProjectiles;
  spent.clear();
  if (struck) spent.add(struck.id);
  for (let t = left * TRIES; t > 0 && left > 0; t--) {
    const from = embers.items[Math.floor((((world.tick + t) * GOLDEN) % 1) * embers.count)];
    const e = sparkTarget(world, from, stats.reach);
    if (!e) continue;
    left--;
    spent.add(e.id);
    events.push("arc", from.x, from.y, 0, "wake", e.x, e.y);
    damageEnemy(world, e, damage * stats.spark, "wake");
  }
}
