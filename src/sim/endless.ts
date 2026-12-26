/**
 * How the game carries on after a won run: enemies keep growing, and a boss comes back every few
 * minutes. In a normal run `world.endless` is null and everything here changes nothing.
 */
import { BOSS_SECONDS } from "./constants.ts";
import type { World } from "./types.ts";

/** Seconds from the start of endless, or a boss's end, to the next boss. With the fight itself that is about 3 minutes. */
export const BOSS_GAP = 160;

/** What each minute multiplies enemy health and damage by. Speed and numbers stay as they were at the win. */
const HP_PER_MINUTE = 1.3;
const DAMAGE_PER_MINUTE = 1.17;

/** How far the mix moves from Drifters to the tougher kinds, and the minutes it takes. */
const MIX_SHIFT = 0.25;
const MIX_MINUTES = 8;

/**
 * What a level costs, as a multiple of the usual XP. By now most level-ups only offer Amplify, and at the
 * usual price one would stop the game every ten seconds.
 */
const LEVEL_COST = 3;

/** The share of the normal swarm during a boss fight, and the seconds it takes to come back in full after one. */
const FIGHT_SHARE = 0.3;
const RETURN_SECONDS = 30;
/** A boss left alive this long loses the thinner swarm over the same time again, so dodging it forever is no way out. */
const FIGHT_PATIENCE = 60;

/** Minutes since the win; 0 in a normal run. */
function endlessMinutes(world: World): number {
  return world.endless ? Math.max(0, world.time - world.endless.from) / 60 : 0;
}

export function endlessGrowth(world: World, rule: "enemyHp" | "enemySpeed" | "enemyDamage" | "spawnRate"): number {
  if (!world.endless) return 1;
  if (rule === "enemyHp") return HP_PER_MINUTE ** endlessMinutes(world);
  return rule === "enemyDamage" ? DAMAGE_PER_MINUTE ** endlessMinutes(world) : 1;
}

/** Seconds into the run at which the next boss arrives. */
export const bossDue = (world: World): number => world.endless?.nextBoss ?? BOSS_SECONDS;

/** The time that sets how many enemies come. It stands still in endless. */
export const crowdTime = (world: World): number => Math.min(world.time, world.endless?.from ?? Infinity);

/** Multiplies the XP a level takes. */
export const levelCost = (world: World): number => (world.endless ? LEVEL_COST : 1);

/** A boss fight gets a thinner swarm. In endless it thickens again bit by bit once the boss is gone. */
export function swarmShare(world: World): number {
  if (!world.endless) return world.bossSpawned ? FIGHT_SHARE : 1;
  const { nextBoss } = world.endless;
  const late = world.bossSpawned
    ? (world.time - nextBoss - FIGHT_PATIENCE) / FIGHT_PATIENCE
    : (world.time - nextBoss + BOSS_GAP) / RETURN_SECONDS;
  return FIGHT_SHARE + (1 - FIGHT_SHARE) * Math.min(1, Math.max(0, late));
}

/** Multiplies the roll for an enemy's kind. Drifters hold the top of the range, so less than 1 means fewer of them. */
export const mixRoll = (world: World): number => 1 - MIX_SHIFT * Math.min(1, endlessMinutes(world) / MIX_MINUTES);
