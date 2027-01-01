import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { airborne } from "../dash.ts";
/** The Foundry floor's rhythm, and what a discharge does to whoever stands on the plate. */
import { anchored } from "../enemies/enemy-core.ts";
import { soak } from "../enemies/foundry.ts";
import { ruleNow } from "../meta/threat.ts";
import { hurtPlayer } from "../player.ts";
import { damageScale } from "../scaling.ts";
import type { Enemy, World } from "../types.ts";
import { chargePlate, CIRCUITS, circuitOf, type Floor, floorTaken, plateAt, plateX, plateY } from "./plates.ts";

/** Seconds from one circuit starting to charge to the next one, and how long each charges. */
export const BEAT_SECONDS = 4.2;
export const CHARGE_SECONDS = 1.8;
const FLOOR_DAMAGE = 15;
/** Shares of an enemy's full health a discharge takes. The boss runs on the same current: none. */
const SWARM_SHARE = 0.22;
const ELITE_SHARE = 0.04;

/** Charges the circuits one after another, the same order all run long. */
function keepTime(world: World, floor: Floor): void {
  if (floorTaken(world)) return;
  floor.next -= DT;
  if (floor.next > 0) return;
  floor.next += BEAT_SECONDS;
  for (let i = 0; i < floor.left.length; i++) if (circuitOf(i) === floor.circuit) chargePlate(floor, i, CHARGE_SECONDS);
  floor.circuit = (floor.circuit + 1) % CIRCUITS;
  world.events.push("charge", world.player.x, world.player.y);
}

/** Plates going off this tick. Reused. */
const live = new Set<number>();

function countDown(world: World, floor: Floor): void {
  live.clear();
  for (let i = 0; i < floor.left.length; i++) {
    if (floor.left[i] <= 0) continue;
    floor.left[i] -= DT;
    // The remainder of a countdown in steps of DT is not exactly 0.
    if (floor.left[i] > 1e-6) continue;
    floor.left[i] = 0;
    live.add(i);
    world.events.push("discharge", plateX(i), plateY(i));
  }
}

function shock(world: World, e: Enemy): void {
  if (anchored(e)) return;
  // A Dynamo drinks the current instead.
  if (e.kind === "dynamo") soak(world, e);
  else damageEnemy(world, e, e.maxHp * (e.elite ? ELITE_SHARE : SWARM_SHARE), "floor", 0, 0, false);
}

export function updateFloor(world: World): void {
  const { floor, player, enemies } = world;
  if (!floor) return;
  keepTime(world, floor);
  countDown(world, floor);
  if (live.size === 0) return;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (!e.dead && live.has(plateAt(e.x, e.y))) shock(world, e);
  }
  if (live.has(plateAt(player.x, player.y)) && !airborne(world))
    hurtPlayer(
      world,
      FLOOR_DAMAGE * damageScale(world.time, world.rules.bossAt) * ruleNow(world, "enemyDamage"),
      "floor",
    );
}
