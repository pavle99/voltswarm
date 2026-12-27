/** Rekindle, Wake's signature mod: a kill on the trail lights the trail around it up again. */
import type { Enemy, WeaponState, World } from "../types.ts";
import { onTrail } from "./wake-sparks.ts";

/**
 * Trail within `radius` of the kill burns again, each time for `share` of the time before, so it always
 * goes out. A stretch whose turn would be shorter than `least` seconds is spent.
 */
export const REKINDLE = { radius: 90, share: 0.6, least: 0.4 };

/** Call after the Wake has hurt an enemy. */
export function rekindle(world: World, weapon: WeaponState, e: Enemy): void {
  if (!e.dead || !weapon.mods?.includes("rekindle") || !onTrail(world, e)) return;
  const { items, count } = world.embers;
  let lit = false;
  for (let i = 0; i < count; i++) {
    const m = items[i];
    const next = m.full * REKINDLE.share;
    if (next < REKINDLE.least || next <= m.life) continue;
    if (Math.hypot(m.x - e.x, m.y - e.y) > REKINDLE.radius) continue;
    m.life = m.full = next;
    lit = true;
  }
  if (lit) world.events.push("fire", e.x, e.y, REKINDLE.radius, "rekindle");
}
