/** Every way health comes back goes through here. */
import type { World } from "./types.ts";

export function repair(world: World, amount: number): void {
  const p = world.player;
  p.hp = Math.min(p.maxHp, p.hp + amount);
}
