/**
 * How the game carries on after a won run: enemies keep growing, and a boss comes back every few
 * minutes. In a normal run `world.endless` is null and everything here changes nothing.
 */
import { pairFight } from "./bosses/fight.ts";
import { BOSS_SECONDS, DT, RUN_SECONDS } from "./constants.ts";
import type { World } from "./types.ts";

/** Seconds from the start of endless, or a boss's end, to the next boss. With the fight itself that is a little over 2 minutes. */
export const BOSS_GAP = 105;

/** What each minute multiplies enemy health and damage by. Speed and numbers stay as they were at the win. */
const HP_PER_MINUTE = 1.22;
const DAMAGE_PER_MINUTE = 1.13;
/** Minutes until enemies are back to what they were at the win. Before that they are weaker, so nobody falls right after it. */
const BREATHER_MINUTES = 1.5;
/**
 * From this many minutes after the win the growth speeds up by itself, so that no build lasts forever.
 * It starts from nothing and bends away slowly: by minute 15 health is 1.7 times what it would have
 * been, by minute 20 9 times. Damage bends far less, so that the end is a swarm that won't die, not
 * one big hit.
 */
const OVERRUN_FROM_MINUTES = 10;
const OVERRUN_HP = 0.022;
const OVERRUN_DAMAGE = 0.005;

/** How far the mix moves from Drifters to the tougher kinds, and the minutes it takes. */
const MIX_SHIFT = 0.25;
const MIX_MINUTES = 8;

/** What every level costs here, in place of the rising price: four to six levels a minute. */
export const ENDLESS_LEVEL_XP = 3000;

/** The share of the normal swarm during a boss fight, and the seconds it takes to come back in full after one. */
const FIGHT_SHARE = 0.2;
/** The same with two bosses at once. In endless, where far more comes, two get no more of it than one. */
const PAIR_SHARE = 0.4;
const RETURN_SECONDS = 45;
/** No closing ring and no elite comes this soon after a boss fell. What was due then waits. */
export const BOSS_CALM = 15;
/** The swarm eases off a little while the mini-boss is on the field. */
const MINI_SHARE = 0.65;
/** A boss left alive this long loses the thinner swarm over the same time again, so dodging it forever is no way out. */
const FIGHT_PATIENCE = 60;
/** Two take that much longer to bring down, however strong the build. */
const PAIR_PATIENCE = 100;

/** Minutes since the win; 0 in a normal run. */
function endlessMinutes(world: World): number {
  return world.endless ? Math.max(0, world.time - world.endless.from) / 60 : 0;
}

/** What the late speed-up multiplies by at a steepness; exactly 1 until it begins. */
const overrun = (world: World, steepness: number): number =>
  Math.exp(steepness * Math.max(0, endlessMinutes(world) - OVERRUN_FROM_MINUTES) ** 2);

/**
 * The late speed-up of enemy health, for enemies and bosses alone. It is not part of endlessGrowth(),
 * because what the ship deals in step with enemy health (a Mythic, a bomb, the dash) would keep pace
 * with it.
 */
export const endlessOverrun = (world: World): number => overrun(world, OVERRUN_HP);

export function endlessGrowth(world: World, rule: "enemyHp" | "enemySpeed" | "enemyDamage" | "spawnRate"): number {
  if (!world.endless) return 1;
  const minutes = endlessMinutes(world) - BREATHER_MINUTES;
  if (rule === "enemyHp") return HP_PER_MINUTE ** minutes;
  return rule === "enemyDamage" ? DAMAGE_PER_MINUTE ** minutes * overrun(world, OVERRUN_DAMAGE) : 1;
}

/** Seconds into the run at which the next boss arrives. */
export const bossDue = (world: World): number => world.endless?.nextBoss ?? world.rules.bossAt;

/** Seconds into a normal run at which the arena overloads: the same while after the boss as ever. */
export const overloadAt = (world: World): number => world.rules.bossAt + RUN_SECONDS - BOSS_SECONDS;

/**
 * The time that sets how many enemies come. It stands still in endless, as late there as after the usual boss:
 * an earlier one must not thin out what comes after it.
 */
export const crowdTime = (world: World): number =>
  world.endless ? Math.min(world.time, world.endless.from + BOSS_SECONDS - world.rules.bossAt) : world.time;

/** A boss fight gets a thinner swarm. In endless it thickens again bit by bit once the boss is gone. */
export function swarmShare(world: World): number {
  const pair = pairFight(world);
  if (!world.endless) {
    if (world.bossSpawned) return pair ? PAIR_SHARE : FIGHT_SHARE;
    return world.miniBoss.status === "here" ? MINI_SHARE : 1;
  }
  const { nextBoss } = world.endless;
  const patience = pair ? PAIR_PATIENCE : FIGHT_PATIENCE;
  const late = world.bossSpawned
    ? (world.time - nextBoss - patience) / patience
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
