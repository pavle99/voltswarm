/** Lodestone, Mines' signature mod: a mine drags the enemies around it in just before it blows. */
import { DT } from "../constants.ts";
import { anchored } from "../enemies/enemy-core.ts";
import { eachNear } from "../near.ts";
import type { WeaponState, World } from "../types.ts";

/**
 * A mine due to go off pulls for `seconds` first, everything within `reach` times its blast, at `speed`.
 * Elites are heavy: they only come `elite` of the way.
 */
export const LODESTONE = { seconds: 0.3, reach: 1.5, speed: 320, elite: 0.3 };

/** Seconds a mine waits, pulling, before it blows. 0 without the mod. */
export const pullTime = (weapon: WeaponState): number => (weapon.mods?.includes("lodestone") ? LODESTONE.seconds : 0);

/** One tick of dragging towards (x, y). Bosses and the mini-boss stay where they are. */
export function pull(world: World, x: number, y: number, blast: number): void {
  const reach = blast * LODESTONE.reach;
  eachNear(world, x, y, reach, (e) => {
    if (e.dead || anchored(e)) return;
    const d = Math.hypot(x - e.x, y - e.y);
    if (d === 0 || d - e.radius > reach) return;
    const step = Math.min(d, LODESTONE.speed * DT * (e.elite ? LODESTONE.elite : 1));
    e.x += ((x - e.x) / d) * step;
    e.y += ((y - e.y) / d) * step;
  });
}
