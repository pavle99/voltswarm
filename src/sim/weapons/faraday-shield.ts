/** What the Faraday Cage keeps off the ship: most of anything electric, and nearly all of a blink's arrival. */
import type { World } from "../types.ts";

const SHIELD = { electric: 0.75, blink: 0.9 };

/** The floor's charged plates and a Pylon's wire. */
const ELECTRIC: ReadonlySet<string> = new Set(["floor", "pylon wire"]);

/** The share of a hit from `source` that gets through to the ship. */
export function cageShare(world: World, source: string): number {
  if (!world.weapons.some((w) => w.evolved === "faraday")) return 1;
  if (ELECTRIC.has(source)) return 1 - SHIELD.electric;
  return source.endsWith("blinker contact") ? 1 - SHIELD.blink : 1;
}
