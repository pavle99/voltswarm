/** Harvest: the XP gems pulse's rings pass over fly to the ship. */
import type { Ring, World, WeaponState } from "../types.ts";

const harvests = (weapon: WeaponState | undefined): boolean => Boolean(weapon?.mods?.includes("harvest"));

/** Sets flying the gems between `inner` and `outer` from (x, y). */
function drag(world: World, x: number, y: number, inner: number, outer: number): void {
  const { items, count } = world.gems;
  for (let i = 0; i < count; i++) {
    const g = items[i];
    if (g.pulled) continue;
    const d2 = (g.x - x) ** 2 + (g.y - y) ** 2;
    if (d2 >= inner * inner && d2 <= outer * outer) g.pulled = true;
  }
}

/** What this ring swept over this tick. */
export function harvest(world: World, weapon: WeaponState | undefined, ring: Ring): void {
  if (!harvests(weapon)) return;
  const inner = Math.max(0, Math.min(ring.radius, ring.prevRadius));
  drag(world, ring.x, ring.y, inner, Math.max(ring.radius, ring.prevRadius));
}

/** Nova has no ring: its blast reaches everything within `radius` of the ship at once. */
export function harvestBlast(world: World, weapon: WeaponState, radius: number): void {
  if (harvests(weapon)) drag(world, world.player.x, world.player.y, 0, radius);
}
