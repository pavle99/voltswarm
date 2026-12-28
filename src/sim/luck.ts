/**
 * Luck: one number to the player, who is never told what it is worth. Each Workshop rank and each Fortune card
 * adds to it. 50 is the most the Workshop gives, 200 the most with five Legendary Fortune cards on top.
 *
 * It decides these, and nothing else (not pickups, chest sizes, shrines or how often Mythic choices come):
 *
 * | Luck | Common | Uncommon | Rare  | Epic  | Legendary | 4th Mythic card |
 * | ---- | ------ | -------- | ----- | ----- | --------- | --------------- |
 * | 0    | 55%    | 23%      | 14%   | 6%    | 2%        | 0%              |
 * | 10   | 41.8%  | 29.8%    | 18.1% | 7.8%  | 2.6%      | 20%             |
 * | 30   | 28.3%  | 36.7%    | 22.3% | 9.6%  | 3.2%      | 60%             |
 * | 50   | 21.4%  | 40.2%    | 24.5% | 10.5% | 3.5%      | 100%            |
 * | 100  | 13.3%  | 44.3%    | 27%   | 11.6% | 3.9%      | 100%            |
 * | 200  | 7.5%   | 47.3%    | 28.8% | 12.3% | 4.1%      | 100%            |
 *
 * The rarities are every card's roll on level-up, in chests (never below Rare) and on free Amplifies.
 */
import type { World } from "./types.ts";

export const LUCK_PER_RANK = 10;
/** What a Common Fortune adds; a rarer one adds as much more as any passive would. */
export const LUCK_PER_CARD = 10;
/** How much each point adds to the weight of every rarity above Common, against Common's own. */
const RARITY_WEIGHT = 0.07;
/** Chance of a fourth Mythic card per point. */
const FOURTH_MYTHIC = 0.02;

export const luckOf = ({ loadout, power }: Pick<World, "loadout" | "power">): number =>
  LUCK_PER_RANK * loadout.ranks.luck + LUCK_PER_CARD * (power.fortune ?? 0);

/** How much likelier than usual each rarity above Common is, before all the odds are scaled back to add up. */
export const rarityWeight = (luck: number): number => 1 + RARITY_WEIGHT * luck;

export const fourthMythicChance = (luck: number): number => Math.min(1, FOURTH_MYTHIC * luck);
