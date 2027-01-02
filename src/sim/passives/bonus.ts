/** Thrusters' momentum and Breaker's cracks, and what both multiply a hit by. */
import { DT } from "../constants.ts";
import type { Enemy, World } from "../types.ts";
import { CRACK, MOMENTUM } from "./tuning.ts";

/** Builds while the ship moves and drains fast while it stands. */
export function updateMomentum(world: World, moving: boolean): void {
  if (!world.power.thrusters) return;
  const state = world.passiveState;
  const change = moving ? DT / MOMENTUM.build : -DT / MOMENTUM.drain;
  state.momentum = Math.min(1, Math.max(0, state.momentum + change));
}

/** Damage Thrusters add right now, as a share: part of it always, the rest with momentum. */
export const momentumDamage = (world: World): number =>
  (MOMENTUM.idle + MOMENTUM.damage * world.passiveState.momentum) * (world.power.thrusters ?? 0);

export const isCracked = (world: World, e: Enemy): boolean => e.crackedUntil > world.tick;

/** A critical hit cracks what it lands on, if Breaker is owned. */
export function crack(world: World, e: Enemy): void {
  if (world.power.breaker) e.crackedUntil = world.tick + Math.round(CRACK.seconds / DT);
}

export function passiveBonus(world: World, e: Enemy): number {
  const cracked = isCracked(world, e) ? CRACK.damage * (world.power.breaker ?? 0) : 0;
  return (1 + momentumDamage(world)) * (1 + cracked);
}
