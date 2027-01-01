import { createRng } from "../rng.ts";
import type { World } from "../types.ts";
import { createWorld } from "../world.ts";
/** The daily run: one seed and one loadout per UTC day, the same for everyone. */
import { defaultLoadout } from "./meta.ts";
import { ORIGINAL_IDS } from "./modifiers.ts";
import type { ModifierId } from "./rules.ts";

/** The UTC day as YYYY-MM-DD. The caller supplies the clock: the sim never reads it. */
export const dailyKey = (date: Date): string => date.toISOString().slice(0, 10);

const dailySeed = (day: string): string => `daily-${day}`;

/** Zero to two modifiers, decided by the date alone. */
export function dailyModifiers(day: string): ModifierId[] {
  const rng = createRng(dailySeed(day), "daily");
  // Only the first six, so that no past or present day changes.
  const left = [...ORIGINAL_IDS];
  return Array.from({ length: rng.int(3) }, () => left.splice(rng.int(left.length), 1)[0]);
}

/** The profile has no say in it: base ship, Arc, default boss, no Workshop ranks. */
export function createDailyWorld(day: string): World {
  const world = createWorld(dailySeed(day), dailyModifiers(day), defaultLoadout());
  world.daily = day;
  return world;
}
