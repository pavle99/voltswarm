/** What a card says about the passives that do more than change a stat, at a rarity worth `m` levels. */
import { CRACK, MOMENTUM, REGENERATOR } from "./tuning.ts";

export const thrustersText = (m: number): string =>
  `+${Math.round(8 * m)}% move speed, +${Math.round(100 * MOMENTUM.idle * m)}% damage. Keep moving for +${Math.round(100 * (MOMENTUM.idle + MOMENTUM.damage) * m)}%.`;

export const magnetText = (m: number): string =>
  `+${Math.round(40 * m)}% pickup radius. A shockwave charges up, faster with gems.`;

export const breakerText = (m: number): string =>
  `+${Math.round(30 * m)}% critical damage. Crits crack enemies: they take +${Math.round(100 * CRACK.damage * m)}% damage.`;

/** A share of max HP as a percentage, without trailing zeros. */
export const regenShare = (m: number): string => `${Number((100 * REGENERATOR.share * m).toFixed(3))}%`;

export const regeneratorText = (m: number): string => `Repairs ${regenShare(m)} of max HP a second.`;
