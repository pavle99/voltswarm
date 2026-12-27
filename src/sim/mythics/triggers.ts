import { CHAIN_RADIUS, CHAIN_SHARE, SPARK_SHARE } from "../constants.ts";
/** What sets the Mythics off. It only takes notes here: `updateMythics` acts on them at the end of the tick. */
import { anchored } from "../enemies/enemy-core.ts";
import type { DamageSource, Enemy, World } from "../types.ts";
import { ENTANGLE, VOLLEY } from "./tuning.ts";

/** Gem Volley: one bolt per gem, and another for each doubling of its value. */
export function mythicGem(world: World, value: number): void {
  if (!world.mythics.includes("volley")) return;
  const state = world.mythicState;
  state.bolts = Math.min(VOLLEY.most, state.bolts + 1 + Math.floor(Math.log2(Math.max(1, value))));
}

export function mythicKill(world: World, e: Enemy): void {
  if (!anchored(e) && world.mythics.includes("chain")) {
    world.blasts.push({ x: e.x, y: e.y, radius: CHAIN_RADIUS, damage: e.maxHp * CHAIN_SHARE, source: "chain" });
  }
  const state = world.mythicState;
  if (world.mythics.includes("halo")) state.shardKills++;
}

const hooked = ({ hooks }: World, e: Enemy): boolean => {
  for (let i = 0; i < hooks.count; i++) if (hooks.items[i].target === e.id) return true;
  return false;
};

function entangle(world: World, e: Enemy, damage: number, source: DamageSource, crit: boolean): void {
  // Chain blasts, the floor and reactors take a share of an enemy's health. Passed on, damage bonuses would multiply that.
  if (source === "entangle" || source === "chain" || source === "floor" || source === "reactor") return;
  if (crit) e.slow = Math.max(e.slow, ENTANGLE.slow);
  const { passes } = world.mythicState;
  if (passes.length >= ENTANGLE.most || !(e.slow > 0 || hooked(world, e))) return;
  passes.push({ x: e.x, y: e.y, damage: damage * ENTANGLE.share, from: e.id });
}

/** `damage` is the hit before any bonus: those are added when it lands again elsewhere. */
export function mythicHit(world: World, e: Enemy, damage: number, source: DamageSource, crit: boolean): void {
  if (crit && world.mythics.includes("conductor"))
    world.sparks.push({ x: e.x, y: e.y, damage: damage * SPARK_SHARE, from: e.id });
  if (world.mythics.includes("entangle")) entangle(world, e, damage, source, crit);
}
