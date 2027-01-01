/** What a mod does at the moment its weapon hits. Anything that hurts again is queued for the end of the tick. */
import { DT } from "../constants.ts";
import { canRepair, repair } from "../repair.ts";
import type { DamageSource, Enemy, WeaponState, World } from "../types.ts";
import {
  CHILL,
  CINDERS,
  ECHO,
  FRACTURE,
  LEECH,
  MOST_STRIKES,
  OPENER,
  OVERLOAD,
  REPULSOR,
  SALVAGE,
  SPLINTER,
} from "./tuning.ts";

/** The weapon behind this damage, if it has mods. */
export function modded(world: World, source: DamageSource): WeaponState | null {
  for (const weapon of world.weapons) if (weapon.id === source) return weapon.mods?.length ? weapon : null;
  return null;
}

/** What the weapon's mods multiply this hit by. */
export function modPower(weapon: WeaponState, e: Enemy): number {
  const mods = weapon.mods!;
  const overload = mods.includes("overload") ? OVERLOAD.power : 1;
  return overload * (mods.includes("opener") && e.hp > e.maxHp * OPENER.above ? OPENER.power : 1);
}

/** How far Repulsor pushes this enemy now, on top of the weapon's own knockback. */
export function shove(world: World, weapon: WeaponState, e: Enemy): number {
  if (!weapon.mods!.includes("repulsor") || world.tick < e.shoveAt) return 0;
  // Only what is closing in: pushing the far side of the crowd would keep it, and its XP, out of reach.
  if (Math.hypot(e.x - world.player.x, e.y - world.player.y) > REPULSOR.within) return 0;
  e.shoveAt = world.tick + REPULSOR.everyTicks;
  return REPULSOR.push;
}

function strike(world: World, e: Enemy, damage: number, weapon: WeaponState, burst: boolean): void {
  const { strikes } = world.modState;
  if (strikes.length >= MOST_STRIKES) return;
  strikes.push({ x: e.x, y: e.y, damage, source: weapon.id, burst, from: e.id });
}

/** Marks an elite as Salvage's for a while. Whatever its weapon does to it counts. */
export function markSalvage(world: World, e: Enemy, source: DamageSource): void {
  if (modded(world, source)?.mods!.includes("salvage")) e.salvageUntil = world.tick + Math.round(SALVAGE.seconds / DT);
}

/** One mark per elite, so two Salvage mods repair no more than one. */
export function salvage(world: World, e: Enemy): void {
  if (world.tick >= e.salvageUntil || !world.rules.healDrops) return;
  const { player } = world;
  repair(world, Math.round(player.maxHp * SALVAGE.share));
  world.events.push("collect", player.x, player.y, 0, "heal");
}

/** What Leech goes by now: more of it for a player low on health. */
export function leechNow({ player }: World): { boosted: boolean; heal: number; share: number } {
  const boosted = player.hp < player.maxHp * LEECH.low.below;
  const { heal, share } = boosted ? LEECH.low : LEECH;
  return { boosted, heal, share };
}

/** Leech pays out of what has refilled. A repair that finds too little, or nothing to mend, is lost. */
function leech(world: World): void {
  const { player, modState } = world;
  const { boosted, heal } = leechNow(world);
  const amount = Math.min(heal, Math.floor(modState.repairs));
  if (!world.rules.healDrops || !canRepair(world) || amount < 1) return;
  modState.repairs -= amount;
  repair(world, amount);
  if (boosted) world.events.push("leech", player.x, player.y, amount);
}

function onKill(world: World, weapon: WeaponState, e: Enemy, dealt: number): void {
  const state = world.modState;
  if (weapon.mods!.includes("cinders") && state.patches.length < CINDERS.most) {
    const ticks = CINDERS.pulses * CINDERS.everyTicks;
    state.patches.push({ x: e.x, y: e.y, damage: dealt * CINDERS.share, source: weapon.id, ticks });
  }
  if (weapon.mods!.includes("leech") && ++state.kills >= LEECH.kills) {
    state.kills = 0;
    leech(world);
  }
}

function onSurvive(world: World, weapon: WeaponState, e: Enemy, dealt: number): void {
  const mods = weapon.mods!;
  if (mods.includes("chill")) e.slow = Math.max(e.slow, CHILL.seconds);
  if (mods.includes("echo")) {
    if (e.echo === 0) e.echoAt = world.tick + ECHO.delayTicks;
    e.echo += dealt * ECHO.share;
    e.echoFrom = weapon.id;
  }
  if (mods.includes("fracture") && ++e.modHits >= FRACTURE.every) {
    e.modHits = 0;
    strike(world, e, dealt * FRACTURE.share, weapon, true);
  }
}

/** Everything the weapon's mods do once a hit for `dealt` has landed. */
export function modHit(world: World, weapon: WeaponState, e: Enemy, dealt: number): void {
  if (weapon.mods!.includes("splinter")) {
    const hits = (world.modState.hits[weapon.id] ?? 0) + 1;
    world.modState.hits[weapon.id] = hits % SPLINTER.every;
    if (hits >= SPLINTER.every) strike(world, e, dealt * SPLINTER.share, weapon, false);
  }
  if (e.dead) onKill(world, weapon, e, dealt);
  else onSurvive(world, weapon, e, dealt);
}
