/** What each owned Mythic is worth right now, in a few words. No DOM, so it can be used in Node. */
import { CHAIN_SHARE, SPARK_SHARE } from "../sim/constants.ts";
import { dashCooldown, DASHES } from "../sim/dash.ts";
import { fireRate } from "../sim/mythics/bonus.ts";
import { haloPlaces } from "../sim/mythics/halo.ts";
import { siegeBonus } from "../sim/mythics/siege.ts";
import { strength } from "../sim/mythics/strength.ts";
import { ENTANGLE, HALO, HORIZON, RIFT, VOLLEY } from "../sim/mythics/tuning.ts";
import { BASE_STATS } from "../sim/stats.ts";
import type { MythicId, World } from "../sim/types.ts";

const percent = (share: number): string => `${Math.round(100 * share)}%`;
/** Damage that grows with the run, before the player's own bonuses, like the numbers on the weapon cards. */
const damage = (world: World, base: number): string => `${Math.round(base * strength(world))} dmg`;

const STATUS: Record<MythicId, (world: World) => string> = {
  chain: () => `Explosions deal ${percent(CHAIN_SHARE)} of the enemy's max HP`,
  conductor: () => `Arcs carry ${percent(SPARK_SHARE)} of the hit`,
  phoenix: (world) => (world.phoenixSpent ? "Already used" : "Ready"),
  twin: (world) => `+${world.stats.extraProjectiles} extra projectiles in all`,
  reactor: (world) => `${Math.round(world.player.maxHp)} max HP now`,
  volley: (world) => `${damage(world, VOLLEY.damage)} a bolt`,
  redline: (world) => `+${percent(fireRate(world) - 1)} fire rate now`,
  slipstream: (world) => {
    const burn = RIFT.damage * (world.stats.moveSpeed / BASE_STATS.moveSpeed);
    const { name } = DASHES[world.loadout.ship];
    return `${name} every ${dashCooldown(world).toFixed(1)}s · Rift burns ${damage(world, burn)} every ${RIFT.every}s`;
  },
  horizon: () => `Reaches ${HORIZON.radius} around the ship`,
  siege: (world) => `+${percent(siegeBonus(world) - 1)} damage now`,
  halo: (world) => {
    const shards = world.mythicState.shards.filter(Boolean).length;
    return `${shards} of ${haloPlaces(world)} shards · ${damage(world, HALO.damage)} each`;
  },
  entangle: () => `Crits slow for ${ENTANGLE.slow}s · Hits pass up to ${ENTANGLE.reach} away`,
};

export const mythicStatus = (world: World, id: MythicId): string => STATUS[id](world);
