import type { Rarity } from "../types.ts";

interface RarityInfo {
  name: string;
  /** Chance of an offer rolling this rarity. */
  chance: number;
  /** How much of a normal level a passive pick is worth. */
  passive: number;
  /** Extra weapon damage, on top of the level itself. */
  weapon: number;
}

/** Rarest first, which is the order the roll is checked in. */
export const RARITIES: Record<Rarity, RarityInfo> = {
  // Never rolled: mythics are dealt on their own, see mythics.ts.
  mythic: { name: "Mythic", chance: 0, passive: 1, weapon: 0 },
  legendary: { name: "Legendary", chance: 0.02, passive: 3, weapon: 0.6 },
  epic: { name: "Epic", chance: 0.06, passive: 2, weapon: 0.3 },
  rare: { name: "Rare", chance: 0.14, passive: 1.5, weapon: 0.15 },
  uncommon: { name: "Uncommon", chance: 0.23, passive: 1.25, weapon: 0.08 },
  common: { name: "Common", chance: 0.55, passive: 1, weapon: 0 },
};

/** The share of cards that come out better than Common. */
export function aboveCommon(luck: number): number {
  return (1 - RARITIES.common.chance) * (1 + 0.15 * luck);
}

/** roll is uniform in [0, 1). Each rank of Luck adds 15% to the odds of anything above Common. */
export function rarityFor(roll: number, luck = 0): Rarity {
  let left = roll;
  for (const [rarity, info] of Object.entries(RARITIES) as [Rarity, RarityInfo][]) {
    left -= info.chance * (rarity === "common" ? 1 : 1 + 0.15 * luck);
    if (left < 0) return rarity;
  }
  return "common";
}
