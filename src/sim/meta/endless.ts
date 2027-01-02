/** Going on after a won run: starting it, its bosses, and paying for it once it ends. */
import { BOSS_CALM, BOSS_GAP, ENDLESS_LEVEL_XP } from "../endless.ts";
import { repair } from "../repair.ts";
import type { World } from "../types.ts";
import { type AchievementId, newlyDone, rewardFor } from "./achievements.ts";
import { BOSSES, type BossId, type Loadout, type Profile } from "./meta.ts";
import { basePoints, modifierInfo, scoreMultiplier } from "./modifiers.ts";

/** The part of a run after its win, once the player chose to keep going; see endless.ts. */
export interface EndlessState {
  /** When it began, in seconds into the run. */
  from: number;
  /** The run's points at that moment, all of them paid already. */
  points: number;
  /** Bosses destroyed since. */
  bosses: number;
  /** When the next boss arrives, or the current one did, in seconds into the run. */
  nextBoss: number;
  /** `points` counts kills as basePoints does now. Missing in a run saved in endless by 0.18.1 or older. */
  sharedKills?: true;
}

/** Seconds the player can't be hurt after choosing to go on. */
const SAFE_SECONDS = 2;
/** Seconds to the first elite and the first swarm event. */
const FIRST_ELITE_IN = 25;
/** Points for each boss destroyed after the first. */
const BOSS_POINTS = 5000;
/** Score per Charge: three times what a normal run asks, so starting a new one stays the better way to earn. */
const ENDLESS_SCORE_PER_CHARGE = 3000;
/** What Swarm paid while every kill counted in full, for the runs that started endless then. */
const OLD_SWARM_BONUS = 1.25;

export interface EndlessResult {
  profile: Profile;
  earned: number;
  /** Points made since the win. */
  score: number;
  /** Seconds survived since the win. */
  seconds: number;
  bosses: number;
  /** The longest one so far. */
  record: boolean;
  /** Endless goals reached; their rewards are part of `earned`. */
  achieved: AchievementId[];
}

/** A daily's score has to stay comparable, and a run only goes on from its win. */
export const canKeepGoing = (world: World): boolean =>
  world.status === "won" && world.endless === null && world.daily === null;

/** The next boss of the stage. Only the first stage has several to take turns. */
function rotated(loadout: Loadout): Loadout {
  if (loadout.stage !== "grid") return loadout;
  const ids = Object.keys(BOSSES) as BossId[];
  return { ...loadout, boss: ids[(ids.indexOf(loadout.boss) + 1) % ids.length] };
}

/** Clears the stage of whatever boss just fell, restores the player and sets when the next one comes. */
function awaitBoss(world: World): void {
  // Healing is scarce this late. Without this a win on the last of its health would end moments later.
  repair(world, world.player.maxHp);
  world.bosses = [];
  world.bossSpawned = false;
  // Everything that shows or drives the next boss reads it from the loadout.
  world.loadout = rotated(world.loadout);
  world.endless!.nextBoss = world.time + BOSS_GAP;
}

/**
 * Turns a won run back into a running one. It must have been paid out already: from here on only
 * settleEndless() pays, and only for what is added. False if this run can't go on.
 */
export function keepGoing(world: World): boolean {
  if (!canKeepGoing(world)) return false;
  world.endless = { from: world.time, points: basePoints(world), bosses: 0, nextBoss: 0, sharedKills: true };
  awaitBoss(world);
  world.player.xpToNext = ENDLESS_LEVEL_XP;
  world.nextElite = world.time + FIRST_ELITE_IN;
  world.shots.clear();
  // What hurt before the win has nothing to do with how endless ends.
  world.hits = [];
  world.player.invuln = SAFE_SECONDS;
  world.status = "playing";
  return true;
}

/** An endless boss fight is over: count the `fallen` and carry on. */
export function endlessBossDown(world: World, fallen: number): void {
  world.endless!.bosses += fallen;
  awaitBoss(world);
  // Its timer ran on through the fight, so one would be due at once.
  world.nextElite = Math.max(world.nextElite, world.time + BOSS_CALM);
}

/** The points made since the win, with the run's multiplier. */
function endlessScore(world: World): number {
  if (!world.endless) return 0;
  const { points, bosses, sharedKills } = world.endless;
  // A run from before keeps the old rule to its end: its `points` were counted by it.
  const added = basePoints(world, sharedKills ? undefined : 1) - points + bosses * BOSS_POINTS;
  let multiplier = scoreMultiplier(world.modifiers, world.loadout.threat, world.loadout.stage);
  if (!sharedKills && world.modifiers.includes("swarm")) multiplier *= OLD_SWARM_BONUS / modifierInfo("swarm").factor;
  return Math.round(Math.max(0, added) * multiplier);
}

/**
 * Pays for the endless part alone. The win was settled before it began, so runs, best score and
 * unlocks stay as that left them, and only the endless goals are checked.
 */
export function settleEndless(p: Profile, world: World): EndlessResult {
  const score = endlessScore(world);
  const seconds = world.endless ? world.time - world.endless.from : 0;
  const result = { score, seconds, bosses: world.endless?.bosses ?? 0 };
  if (world.cheated) return { ...result, profile: p, earned: 0, record: false, achieved: [] };
  const achieved = newlyDone(world, p);
  const earned = Math.floor(score / ENDLESS_SCORE_PER_CHARGE) + rewardFor(achieved);
  const record = seconds > p.records.longestEndless;
  const records = { ...p.records, longestEndless: Math.max(seconds, p.records.longestEndless) };
  const profile = { ...p, charge: p.charge + earned, achievements: [...p.achievements, ...achieved], records };
  return { ...result, earned, record, achieved, profile };
}
