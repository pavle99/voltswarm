/**
 * Every way health comes back goes through here. What a repair doesn't fit becomes a shield, which hits use up before
 * health and which otherwise stays.
 */
import { DT } from "./constants.ts";
import type { World } from "./types.ts";

/** The most shield, as a share of max HP. */
const SHIELD_SHARE = 0.1;

export const shieldCap = (world: World): number => Math.round(world.player.maxHp * SHIELD_SHARE);

/** Whether a repair would still do something: health is missing, or the run has a shield with room in it. */
export const canRepair = (world: World): boolean =>
  world.player.hp < world.player.maxHp || (world.rules.healDrops && world.player.shield < shieldCap(world));

export function repair(world: World, amount: number): void {
  const p = world.player;
  // Rounded, so a sliver left over from adding fractions builds nothing.
  const over = Math.round(amount - (p.maxHp - p.hp));
  p.hp = Math.min(p.maxHp, p.hp + amount);
  // A run that allows no repair has no shield either, whatever little it does give back.
  if (over > 0 && world.rules.healDrops) p.shield = Math.min(shieldCap(world), p.shield + over);
}

/** One tick of `stats.regen`. Unlike other repair it only fills what is missing and never builds a shield. */
export function regen({ player, stats }: World): void {
  if (player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + stats.regen * DT);
}

/** Takes what it can of a hit onto the shield, and returns what is left for health. */
export function shieldHit({ player }: World, damage: number): number {
  const taken = Math.min(player.shield, damage);
  player.shield -= taken;
  return damage - taken;
}
