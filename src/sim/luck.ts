/**
 * Luck: one number to the player, who is never told what it is worth. Each Workshop rank, each Fortune card and
 * each Charm of the choice of three adds to it. 70 is the most the Workshop gives, 220 the most with five
 * Legendary Fortune cards on top, and Charm adds up to 50.
 *
 * It decides these, and nothing else (not the timed supply, chest sizes, shrines or how often Mythic choices
 * come):
 *
 * | Luck | Common | Uncommon | Rare  | Epic  | Legendary | 4th Mythic card | Pickups from kills | Gem ×2 | ×3   | ×5   | XP   |
 * | ---- | ------ | -------- | ----- | ----- | --------- | --------------- | ------------------ | ------ | ---- | ---- | ---- |
 * | 0    | 55%    | 23%      | 14%   | 6%    | 2%        | 0%              | ×1                 | 0%     | 0%   | 0%   | +0%  |
 * | 10   | 41.8%  | 29.8%    | 18.1% | 7.8%  | 2.6%      | 20%             | ×1.05              | 1.2%   | 0.2% | 0.1% | +2%  |
 * | 30   | 28.3%  | 36.7%    | 22.3% | 9.6%  | 3.2%      | 60%             | ×1.15              | 3.6%   | 0.6% | 0.3% | +6%  |
 * | 50   | 21.4%  | 40.2%    | 24.5% | 10.5% | 3.5%      | 100%            | ×1.25              | 6%     | 1%   | 0.5% | +10% |
 * | 100  | 13.3%  | 44.3%    | 27%   | 11.6% | 3.9%      | 100%            | ×1.5               | 12%    | 2%   | 1%   | +20% |
 * | 200  | 7.5%   | 47.3%    | 28.8% | 12.3% | 4.1%      | 100%            | ×2                 | 24%    | 4%   | 2%   | +40% |
 *
 * The rarities are every card's roll on level-up, in chests (never below Rare) and on free Amplifies. The XP
 * column is what the bigger gems add on average.
 */
import type { World } from "./types.ts";
import { boonStats } from "./upgrades/boon-info.ts";

export const LUCK_PER_RANK = 10;
/** What a Common Fortune adds; a rarer one adds as much more as any passive would. */
export const LUCK_PER_CARD = 10;
/** How much each point adds to the weight of every rarity above Common, against Common's own. */
const RARITY_WEIGHT = 0.07;
/** Chance of a fourth Mythic card per point. */
const FOURTH_MYTHIC = 0.02;
/** How much each point adds to the chance that a kill drops a pickup. */
const PICKUP_DROPS = 0.005;
/** Chance per point that a gem is worth this many times its XP. Rarest first. */
const BIG_GEMS = [
  { multiplier: 5, perPoint: 0.0001 },
  { multiplier: 3, perPoint: 0.0002 },
  { multiplier: 2, perPoint: 0.0012 },
] as const;

export const luckOf = (world: Pick<World, "loadout" | "power" | "boons">): number =>
  LUCK_PER_RANK * world.loadout.ranks.luck + LUCK_PER_CARD * (world.power.fortune ?? 0) + boonStats(world).luck;

/** How much likelier than usual each rarity above Common is, before all the odds are scaled back to add up. */
export const rarityWeight = (luck: number): number => 1 + RARITY_WEIGHT * luck;

export const fourthMythicChance = (luck: number): number => Math.min(1, FOURTH_MYTHIC * luck);

/** What Luck does, in words, for the places that explain it. */
export const LUCK_BRINGS = "better rarities, more pickups and bigger XP gems";

export const pickupBoost = (luck: number): number => 1 + PICKUP_DROPS * luck;

/** What a new gem's XP is multiplied by. roll is uniform in [0, 1). */
export function gemMultiplier(roll: number, luck: number): number {
  let under = 0;
  for (const { multiplier, perPoint } of BIG_GEMS) {
    under += perPoint * luck;
    if (roll < under) return multiplier;
  }
  return 1;
}
