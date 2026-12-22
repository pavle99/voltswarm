/** The daily run: one seed and one loadout per UTC day, the same for everyone. */
import { defaultLoadout } from './meta.ts';
import { MODIFIER_IDS } from './modifiers.ts';
import { createRng } from './rng.ts';
import type { ModifierId, World } from './types.ts';
import { createWorld } from './world.ts';

/** The UTC day as YYYY-MM-DD. The caller supplies the clock: the sim never reads it. */
export const dailyKey = (date: Date): string => date.toISOString().slice(0, 10);

export const dailySeed = (day: string): string => `daily-${day}`;

/** Zero to two modifiers, decided by the date alone. */
export function dailyModifiers(day: string): ModifierId[] {
  const rng = createRng(dailySeed(day), 'daily');
  const left = [...MODIFIER_IDS];
  return Array.from({ length: rng.int(3) }, () => left.splice(rng.int(left.length), 1)[0]!);
}

/** The profile has no say in it: base ship, Arc, default boss, no Workshop ranks. */
export function createDailyWorld(day: string): World {
  const world = createWorld(dailySeed(day), dailyModifiers(day), defaultLoadout());
  world.daily = day;
  return world;
}
