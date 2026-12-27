/** Parry: orbit's blades catch enemy shots, and each catch throws a spark back. */
import { modDamage } from "../combat.ts";
import { eachNear } from "../near.ts";
import type { Enemy, World, WeaponState } from "../types.ts";
import { distanceInReach } from "./focus.ts";

/** A spark goes to the enemy nearest the ship within `range`, for this share of a blade's cut. */
export const PARRY = { range: 320, share: 0.6 };

function nearest(world: World): Enemy | null {
  const { x, y } = world.player;
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  eachNear(world, x, y, PARRY.range, (e) => {
    const d = distanceInReach(e, x, y, PARRY.range);
    if (d < 0 || d >= bestDistance) return;
    best = e;
    bestDistance = d;
  });
  return best;
}

/** The spark for a shot caught at (x, y). */
export function spark(world: World, weapon: WeaponState, x: number, y: number, damage: number): void {
  if (!weapon.mods?.includes("parry")) return;
  const e = nearest(world);
  if (!e) return;
  world.events.push("arc", x, y, 0, "", e.x, e.y);
  modDamage(world, e, damage * PARRY.share, "orbit");
}

function touchesBlade(world: World, x: number, y: number, radius: number): boolean {
  const { items, count } = world.blades;
  for (let i = 0; i < count; i++) {
    if ((items[i].x - x) ** 2 + (items[i].y - y) ** 2 < radius * radius) return true;
  }
  return false;
}

/** Destroys the enemy shots touching a blade of this size. */
export function parry(world: World, weapon: WeaponState, size: number, damage: number): void {
  if (!weapon.mods?.includes("parry")) return;
  const { shots } = world;
  for (let i = shots.count - 1; i >= 0; i--) {
    const { x, y, radius } = shots.items[i];
    if (!touchesBlade(world, x, y, size + radius)) continue;
    world.events.push("block", x, y);
    shots.release(i);
    spark(world, weapon, x, y, damage);
  }
}
