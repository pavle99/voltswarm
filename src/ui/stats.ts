import { LUCK_BRINGS, luckOf } from "../sim/luck.ts";
import { fireRate } from "../sim/mythics/bonus.ts";
import { momentumDamage } from "../sim/passives/bonus.ts";
import { chargeNeeded } from "../sim/passives/charge.ts";
import { CRACK, MOMENTUM } from "../sim/passives/tuning.ts";
import { BASE_STATS, overcritText, scarShare } from "../sim/stats.ts";
import type { World } from "../sim/types.ts";
/** The player's current numbers, for the Tab card and the pause screen. */
import { damageTaken } from "../sim/upgrades/boon-info.ts";
import { el, formatMultiplier } from "./dom.ts";

const percent = (n: number): string => `${Math.round(n * 100)}%`;
/** A change from the base value, such as +12% or -15%. */
const change = (ratio: number): string => `${ratio >= 0.995 ? "+" : ""}${percent(ratio - 1)}`;

/** What the passives do beyond the numbers above, for those owned. */
function passiveRows(world: World): [string, string][] {
  const { power } = world;
  const rows: [string, string][] = [];
  if (power.thrusters)
    rows.push([
      "Thrusters damage",
      `+${percent(momentumDamage(world))} of +${percent((MOMENTUM.idle + MOMENTUM.damage) * power.thrusters)}`,
    ]);
  if (power.magnet)
    rows.push(["Shockwave charge", percent(Math.min(1, world.passiveState.charge / chargeNeeded(world)))]);
  if (power.breaker) rows.push(["Cracked enemies take", `+${percent(CRACK.damage * power.breaker)}`]);
  return rows;
}

export function statRows(world: World): [string, string][] {
  const s = world.stats;
  const p = world.player;
  const taken = damageTaken(world);
  const surge = world.buffs.surge > 0 ? 2 : 1;
  const overcrit = overcritText(s.critChance);
  return [
    ["Health", `${Math.max(Math.ceil(p.hp), 0)} / ${Math.round(p.maxHp)}`],
    ...(world.scars > 0 ? [["Scarred", `-${percent(1 - scarShare(world.scars))} max HP`] as [string, string]] : []),
    ...(s.regen > 0 ? [["Repair", `${s.regen.toFixed(1)} HP/s`] as [string, string]] : []),
    ...(p.shield > 0 ? [["Shield", `+${Math.ceil(p.shield)}`] as [string, string]] : []),
    ...(taken < 1 ? [["Damage taken", change(taken)] as [string, string]] : []),
    ["Damage", change(s.damageMul * surge)],
    ["Crit chance", percent(s.critChance)],
    ...(overcrit ? [["Overcrit", overcrit] as [string, string]] : []),
    ["Crit damage", formatMultiplier(s.critMul)],
    ["Fire rate", change(fireRate(world) / s.cooldownMul)],
    ["Move speed", change(s.moveSpeed / BASE_STATS.moveSpeed)],
    ["Pickup radius", change(s.pickupRadius / BASE_STATS.pickupRadius)],
    ...passiveRows(world),
    ["Extra projectiles", `+${s.extraProjectiles}`],
    ["Luck", String(Math.round(luckOf(world)))],
    ["Reroll / banish / lock", `${world.rerolls} / ${world.banishes} / ${world.locks}`],
  ];
}

export function statList(rows: [string, string][]): HTMLElement {
  const list = el("dl", "vs-statlist");
  for (const [name, value] of rows) {
    list.append(el("dt", "", name), el("dd", "", value));
    if (name === "Luck") list.append(el("dd", "vs-stat-note", `Luck brings ${LUCK_BRINGS}.`));
  }
  return list;
}
