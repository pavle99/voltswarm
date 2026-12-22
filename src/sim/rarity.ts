import type { Rarity } from './types.ts';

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
  legendary: { name: 'Legendary', chance: 0.02, passive: 3, weapon: 0.6 },
  epic: { name: 'Epic', chance: 0.08, passive: 2, weapon: 0.3 },
  rare: { name: 'Rare', chance: 0.22, passive: 1.5, weapon: 0.15 },
  common: { name: 'Common', chance: 0.68, passive: 1, weapon: 0 },
};

/** roll is uniform in [0, 1). Each rank of Luck adds 15% to the odds of anything above Common. */
export function rarityFor(roll: number, luck = 0): Rarity {
  let left = roll;
  for (const [rarity, info] of Object.entries(RARITIES) as [Rarity, RarityInfo][]) {
    left -= info.chance * (rarity === 'common' ? 1 : 1 + 0.15 * luck);
    if (left < 0) return rarity;
  }
  return 'common';
}
