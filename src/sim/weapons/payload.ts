/** Payload: the Drones' signature mod. A drone's last bite before it goes back bursts around it. */
import { modDamage } from "../combat.ts";
import { touches } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import type { World } from "../types.ts";

/**
 * A burst does `share` of a bite to everything within `radius`. A bite in the last `within` seconds of a flight
 * is the last one. Aegis' escorts never run out, so for them it is every `every`th ram.
 */
export const PAYLOAD = { radius: 65, share: 1, within: 0.5, every: 6 };

export function burst(world: World, x: number, y: number, bite: number): void {
  const { radius, share } = PAYLOAD;
  eachNear(world, x, y, radius, (e) => {
    if (!e.dead && touches(e, x, y, radius)) modDamage(world, e, bite * share, "drones");
  });
  world.events.push("fire", x, y, radius, "payloadblast");
}
