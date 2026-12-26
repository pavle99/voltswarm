/** Siege Core: stay inside the circle and your damage climbs. Leave it and it starts over around you. */
import { DT } from "../constants.ts";
import type { World } from "../types.ts";

export const SIEGE = { radius: 130, seconds: 5, damage: 0.9 };

export const siegeBonus = (world: World): number => 1 + SIEGE.damage * world.mythicState.siege.charge;

export function updateSiege(world: World): void {
  const { siege } = world.mythicState;
  const { x, y } = world.player;
  if (Math.hypot(x - siege.x, y - siege.y) > SIEGE.radius) {
    siege.x = x;
    siege.y = y;
    siege.charge = 0;
    return;
  }
  if (siege.charge >= 1) return;
  siege.charge = Math.min(1, siege.charge + DT / SIEGE.seconds);
  if (siege.charge >= 1) world.events.push("fire", siege.x, siege.y, SIEGE.radius, "siege");
}
