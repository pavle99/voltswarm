/** Elites arrive on a timer; each leaves a chest (chests.ts). */
import { ARENA_HALF, ELITE_GAP_MAX, ELITE_GAP_MIN } from "../constants.ts";
import { bossDue } from "../endless.ts";
import { hpScale } from "../scaling.ts";
import type { World } from "../types.ts";
import { addEnemy, makeElite } from "./enemy-core.ts";
import { pickKind } from "./spawner.ts";

/** Just past the view, so the arrow has a moment to announce it. */
const SPAWN_DISTANCE = 880;
/** Elites are drawn from the kinds this far ahead, so they also preview what is coming. */
const KIND_LEAD = 120;
/** None this close to the boss: its chest would come too late to matter. */
const LAST_CALL = 30;

export function updateElites(world: World): void {
  if (world.bossSpawned || world.time < world.nextElite || world.time > bossDue(world) - LAST_CALL) return;
  const rng = world.rng.elite;
  const angle = rng.range(0, Math.PI * 2);
  const kind = pickKind(world.time + KIND_LEAD, rng.next(), world.loadout.stage);
  const gap = rng.range(ELITE_GAP_MIN, ELITE_GAP_MAX) * world.rules.eliteGap;
  const { x, y } = world.player;
  let dx = Math.cos(angle) * SPAWN_DISTANCE;
  let dy = Math.sin(angle) * SPAWN_DISTANCE;
  if (Math.abs(x + dx) > ARENA_HALF) dx = -dx;
  if (Math.abs(y + dy) > ARENA_HALF) dy = -dy;
  world.nextElite = world.time + gap;
  const e = addEnemy(world, kind, x + dx, y + dy, hpScale(world.time));
  if (!e) return;
  makeElite(e);
  world.events.push("elite", e.x, e.y, 0, e.kind);
}
