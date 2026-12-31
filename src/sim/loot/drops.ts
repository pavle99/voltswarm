/** Which pickup appears, and putting it on the ground. */
import { clampToArena } from "../arena.ts";
import { PICKUP_LIFE } from "../constants.ts";
import { breedOf } from "../enemies/breeds.ts";
import { luckOf, pickupBoost } from "../luck.ts";
import { pushOut } from "../terrain/cover.ts";
import type { Enemy, PickupKind, World } from "../types.ts";

const WEIGHTS: Record<PickupKind, number> = { heal: 30, magnet: 20, surge: 22, bomb: 14, stasis: 14 };
export const PICKUP_KINDS = Object.keys(WEIGHTS) as PickupKind[];

export function pickPickupKind(roll: number, healAllowed: boolean): PickupKind {
  const kinds = healAllowed ? PICKUP_KINDS : PICKUP_KINDS.filter((k) => k !== "heal");
  let left = roll * kinds.reduce((sum, k) => sum + WEIGHTS[k], 0);
  for (const kind of kinds) {
    left -= WEIGHTS[kind];
    if (left < 0) return kind;
  }
  return kinds[kinds.length - 1];
}

export function addPickup(world: World, kind: PickupKind, x: number, y: number): void {
  // Full: the one closest to expiring makes room.
  if (world.pickups.count >= world.pickups.items.length) {
    let oldest = 0;
    for (let i = 1; i < world.pickups.count; i++) {
      if (world.pickups.items[i].life < world.pickups.items[oldest].life) oldest = i;
    }
    world.pickups.release(oldest);
  }
  const p = world.pickups.acquire()!;
  p.kind = kind;
  p.x = clampToArena(x, 20);
  p.y = clampToArena(y, 20);
  pushOut(world.terrain, p, 20);
  p.px = p.x;
  p.py = p.y;
  p.life = PICKUP_LIFE;
  p.dead = false;
  world.events.push("drop", p.x, p.y, 0, kind);
}

/** Chance drop from a kill. Always draws one number per kill. */
export function maybeDrop(world: World, e: Enemy): void {
  const rng = world.rng.drop;
  const roll = rng.next();
  const base = breedOf(e.kind) === "bulwark" ? 0.015 : 0.0006;
  const chance = base * world.rules.pickupRate * pickupBoost(luckOf(world));
  if (e.kind === "boss" || roll >= chance) return;
  addPickup(world, pickPickupKind(rng.next(), world.rules.healDrops), e.x, e.y);
}
