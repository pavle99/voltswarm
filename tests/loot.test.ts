// Better caches from Threat 6, and what Swarm's extra enemies pay.
import { expect, test } from "vitest";

import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { runScore } from "../src/sim/meta/modifiers.ts";
import { chestReward } from "../src/sim/upgrades/cache.ts";
import { createWorld } from "../src/sim/world.ts";

/** How often each rarity comes out of many caches at this Threat level, as a share. */
function cacheShares(threat: number): Record<string, number> {
  const world = createWorld("cache odds", [], { ...defaultLoadout(), threat });
  world.chestSizes = [3];
  const counts: Record<string, number> = { rare: 0, epic: 0, legendary: 0 };
  let total = 0;
  for (let i = 0; i < 2000; i++) {
    for (const offer of chestReward(world)) {
      counts[offer.rarity]++;
      total++;
    }
  }
  return Object.fromEntries(Object.entries(counts).map(([rarity, n]) => [rarity, n / total]));
}

test.each([
  [6, 0.2],
  [8, 0.6],
  [10, 1],
])("at Threat %i that share of a cache's Rares are Epic", (threat, chance) => {
  const plain = cacheShares(5);
  const better = cacheShares(threat);
  expect(better.epic).toBeCloseTo(plain.epic + plain.rare * chance, 1);
  expect(better.rare).toBeCloseTo(plain.rare * (1 - chance), 1);
  expect(better.legendary).toBeCloseTo(plain.legendary, 1);
});

test("at Threat 10 nothing below Epic is left, and Threat 5 has the usual Rares", () => {
  expect(cacheShares(10).rare).toBe(0);
  expect(cacheShares(5).rare).toBeGreaterThan(0.5);
});

test.each([
  ["swarm", 1.5, 1.1],
  ["swarm:2", 2, 1.2],
] as const)("%s pays its bonus and nothing for the extra kills", (pick, more, bonus) => {
  const plain = createWorld("pay");
  const swarm = createWorld("pay", [pick]);
  for (const w of [plain, swarm]) Object.assign(w, { status: "won", time: 560 });
  plain.kills = 3000;
  swarm.kills = 3000 * more;
  expect(runScore(swarm)).toBe(Math.round(runScore(plain) * bonus));
});
