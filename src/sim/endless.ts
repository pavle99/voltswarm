/**
 * How the game carries on after a won run: enemies keep growing, and a boss comes back every few
 * minutes. In a normal run `world.endless` is null and everything here changes nothing.
 */
import { BOSS_SECONDS, DT } from "./constants.ts";
import type { World } from "./types.ts";

/** Seconds from the start of endless, or a boss's end, to the next boss. With the fight itself that is a little over 2 minutes. */
export const BOSS_GAP = 105;

/** What each minute multiplies enemy health and damage by. Speed and numbers stay as they were at the win. */
const HP_PER_MINUTE = 1.22;
const DAMAGE_PER_MINUTE = 1.13;
/** Minutes until enemies are back to what they were at the win. Before that they are weaker, so nobody falls right after it. */
const BREATHER_MINUTES = 1.5;

/** How far the mix moves from Drifters to the tougher kinds, and the minutes it takes. */
const MIX_SHIFT = 0.25;
const MIX_MINUTES = 8;

/**
 * What a level costs, as a multiple of the usual XP. By now most level-ups only offer Amplify, and at the
 * usual price one would stop the game every ten seconds.
 */
const LEVEL_COST = 3;

/** The share of the normal swarm during a boss fight, and the seconds it takes to come back in full after one. */
const FIGHT_SHARE = 0.2;
const RETURN_SECONDS = 45;
/** No closing ring and no elite comes this soon after a boss fell. What was due then waits. */
export const BOSS_CALM = 15;
/** The swarm eases off a little while the mini-boss is on the field. */
const MINI_SHARE = 0.65;
/** A boss left alive this long loses the thinner swarm over the same time again, so dodging it forever is no way out. */
const FIGHT_PATIENCE = 60;

/** Minutes since the win; 0 in a normal run. */
function endlessMinutes(world: World): number {
  return world.endless ? Math.max(0, world.time - world.endless.from) / 60 : 0;
}

export function endlessGrowth(world: World, rule: "enemyHp" | "enemySpeed" | "enemyDamage" | "spawnRate"): number {
  if (!world.endless) return 1;
  const minutes = endlessMinutes(world) - BREATHER_MINUTES;
  if (rule === "enemyHp") return HP_PER_MINUTE ** minutes;
  return rule === "enemyDamage" ? DAMAGE_PER_MINUTE ** minutes : 1;
}

/** Seconds into the run at which the next boss arrives. */
export const bossDue = (world: World): number => world.endless?.nextBoss ?? BOSS_SECONDS;

/** The time that sets how many enemies come. It stands still in endless. */
export const crowdTime = (world: World): number => Math.min(world.time, world.endless?.from ?? Infinity);

/** Multiplies the XP a level takes. */
export const levelCost = (world: World): number => (world.endless ? LEVEL_COST : 1);

/** A boss fight gets a thinner swarm. In endless it thickens again bit by bit once the boss is gone. */
export function swarmShare(world: World): number {
  if (!world.endless) {
    if (world.bossSpawned) return FIGHT_SHARE;
    return world.miniBoss.status === "here" ? MINI_SHARE : 1;
  }
  const { nextBoss } = world.endless;
  const late = world.bossSpawned
    ? (world.time - nextBoss - FIGHT_PATIENCE) / FIGHT_PATIENCE
    : (world.time - nextBoss + BOSS_GAP) / RETURN_SECONDS;
  return FIGHT_SHARE + (1 - FIGHT_SHARE) * Math.min(1, Math.max(0, late));
}

/** Ticks since the win or the last boss's end, or null during a boss fight and in a normal run. */
export function ticksSinceBoss(world: World): number | null {
  if (!world.endless || world.bossSpawned) return null;
  return world.tick - Math.round((world.endless.nextBoss - BOSS_GAP) / DT);
}

/** Multiplies the roll for an enemy's kind. Drifters hold the top of the range, so less than 1 means fewer of them. */
export const mixRoll = (world: World): number => 1 - MIX_SHIFT * Math.min(1, endlessMinutes(world) / MIX_MINUTES);
