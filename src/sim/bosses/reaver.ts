import { ARENA_HALF, DT } from "../constants.ts";
import { addEnemy, mirrorInside, setPhase } from "../enemies/enemy-core.ts";
import { canOweMod } from "../mods/choice.ts";
import { hpScale } from "../scaling.ts";
import { sitesLeft } from "../sites.ts";
import type { Enemy, World } from "../types.ts";
import { applyHeal } from "../upgrades/apply.ts";
import { quietAmplify } from "../upgrades/quiet.ts";
import { fightReaver } from "./reaver-attacks.ts";
import { SECONDS_TO_KILL } from "./reaver-state.ts";
/**
 * The Reaver, a mini-boss halfway through a normal run: when it comes, what it takes to kill it,
 * what it leaves, and when it gives up. It is an ordinary entry in the enemy pool, so weapons
 * find it like anything else, and it is never `world.boss`. Its moves are in reaver-attacks.ts.
 */

const WARNING_SECONDS = 3;
/** Kept back until this long before the boss, it does not come at all. */
const LAST_ARRIVAL_LEAD = 90;
/** Still alive this long before the boss, it leaves. */
const LEAVE_LEAD = 30;
export const LEAVE_SECONDS = 1.5;
/** From its death to the reward, so the cards don't cover the blast. */
const REWARD_SECONDS = 0.8;

/** Room it needs before an elite, after one, after a swarm is announced, and before a map event. */
const ELITE_AHEAD = 11;
const ELITE_BEHIND = 9;
const SWARM_AHEAD = 9;
const SWARM_BEHIND = 14;
const SITE_AHEAD = 10;

const SPAWN_DISTANCE = 760;
/** The Reaver on the field, if it is there. */
export function findReaver(world: World): Enemy | null {
  if (world.miniBoss.status !== "here") return null;
  const { enemies } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.kind === "reaver" && !e.dead) return e;
  }
  return null;
}

/** The only place that says what killing it is worth: a choice of weapon mods. */
function miniBossReward(world: World): void {
  // With every slot spoken for by waiting mods it pays at once what a full build gets.
  if (world.queue.hold && !canOweMod(world)) {
    if (!quietAmplify(world, "legendary")) applyHeal(world);
  } else world.pendingMods++;
}

const seconds = (ticks: number): number => ticks * DT;

/** Notes when the last elite and swarm came: their own schedules only say when the next one will. */
function watch(world: World): void {
  const mini = world.miniBoss;
  if (mini.nextElite !== world.nextElite) {
    // The first look only learns the schedule; no elite has just arrived.
    if (mini.nextElite > 0) mini.eliteTick = world.tick;
    mini.nextElite = world.nextElite;
  }
  if (mini.swarms !== world.swarm.count) {
    mini.swarms = world.swarm.count;
    mini.swarmTick = world.tick;
  }
}

function eliteClear(world: World): boolean {
  return world.nextElite - world.time > ELITE_AHEAD && seconds(world.tick - world.miniBoss.eliteTick) > ELITE_BEHIND;
}

function swarmClear(world: World): boolean {
  const { swarm, tick } = world;
  const ahead = seconds(swarm.next - tick);
  // Past its last event, `next` stays in the past.
  const coming = swarm.strikeAt > 0 || (ahead >= 0 && ahead < SWARM_AHEAD);
  return !coming && seconds(tick - world.miniBoss.swarmTick) > SWARM_BEHIND;
}

/** No beacons or onslaught standing, and no map event about to open. */
function sitesClear(world: World): boolean {
  const { sites, siteSchedule, tick } = world;
  for (let i = 0; i < sites.count; i++) {
    const { kind } = sites.items[i];
    if (kind === "onslaught" || kind === "calm") return false;
  }
  const ahead = seconds(siteSchedule.next - tick);
  return !sitesLeft(world) || ahead < 0 || ahead > SITE_AHEAD;
}

/** Announces it once it is due and nothing else is going on. */
function waitForRoom(world: World): void {
  const mini = world.miniBoss;
  if (world.tick < mini.due) return;
  if (!eliteClear(world) || !swarmClear(world) || !sitesClear(world)) return;
  mini.status = "warned";
  mini.due = world.tick + Math.round(WARNING_SECONDS / DT);
  world.events.push("miniWarn", world.player.x, world.player.y);
}

function arrive(world: World): void {
  const mini = world.miniBoss;
  if (world.tick < mini.due) return;
  const angle = world.rng.mini.range(0, Math.PI * 2);
  const { x, y } = world.player;
  const dx = mirrorInside(x, Math.cos(angle) * SPAWN_DISTANCE, ARENA_HALF);
  const dy = mirrorInside(y, Math.sin(angle) * SPAWN_DISTANCE, ARENA_HALF);
  // A full pool: it tries again next tick.
  const e = addEnemy(world, "reaver", x + dx, y + dy, hpScale(world.time, world.rules.bossAt));
  if (!e) return;
  setPhase(e, "chase", 2);
  mini.status = "here";
  mini.room = e.maxHp / SECONDS_TO_KILL;
  mini.spin = world.rng.mini.next() < 0.5 ? 1 : -1;
  world.events.push("miniSpawn", e.x, e.y);
}

/** Gone without a kill, so without a reward. */
function withdraw(world: World, e: Enemy): void {
  e.dead = true;
  world.miniBoss.status = "done";
  world.events.push("miniGone", e.x, e.y, e.radius);
}

/**
 * Run late in the tick, after everything that can hurt it and before the dead are removed: a kill
 * ends the fight and earns the reward.
 */
export function settleMiniBoss(world: World): void {
  if (world.miniBoss.status !== "here") return;
  const { enemies } = world;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.kind !== "reaver" || !e.dead) continue;
    world.miniBoss.status = "beaten";
    world.miniBoss.due = world.tick + Math.round(REWARD_SECONDS / DT);
    return;
  }
  // Without it on the field there is nothing left to fight.
  if (!findReaver(world)) world.miniBoss.status = "done";
}

function tickHere(world: World): void {
  const mini = world.miniBoss;
  // Dead or gone: settleMiniBoss sees to it.
  const e = findReaver(world);
  if (!e) return;
  const pace = e.maxHp / SECONDS_TO_KILL;
  mini.room = Math.min(pace, mini.room + pace * DT);
  if (world.time >= world.rules.bossAt - LEAVE_LEAD && e.phase !== "leaving") setPhase(e, "leaving", LEAVE_SECONDS);
  if (e.phase !== "leaving") {
    fightReaver(world, e);
    return;
  }
  e.phaseT -= DT;
  if (e.phaseT <= 0) withdraw(world, e);
}

/** The boss is here or the run has gone on past it: no mini-boss any more. */
function crowdedOut(world: World): boolean {
  return world.bossSpawned || world.endless !== null;
}

function callOff(world: World): void {
  const e = findReaver(world);
  if (e) withdraw(world, e);
  world.miniBoss.status = "done";
}

function payOut(world: World): void {
  if (world.tick < world.miniBoss.due) return;
  world.miniBoss.status = "done";
  miniBossReward(world);
}

const STEPS = { waiting: waitForRoom, warned: arrive, here: tickHere };

export function updateMiniBoss(world: World): void {
  const { status } = world.miniBoss;
  if (status === "done") return;
  if (status === "beaten") return payOut(world);
  if (crowdedOut(world)) return callOff(world);
  watch(world);
  if (status !== "here" && world.time >= world.rules.bossAt - LAST_ARRIVAL_LEAD) world.miniBoss.status = "done";
  else STEPS[status](world);
}
