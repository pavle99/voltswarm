// Better caches from Threat 6, what Swarm's extra enemies pay and give, and what the later stages pay.
import { expect, test } from "vitest";

import { damageEnemy, removeDeadEnemies } from "../src/sim/combat.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { gainXp, updateGems } from "../src/sim/loot/gems.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { runScore, scoreMultiplier } from "../src/sim/meta/modifiers.ts";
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
  ["swarm", 1.5, 1.2],
  ["swarm:2", 2, 1.4],
] as const)("%s pays its bonus and nothing for the extra kills", (pick, more, bonus) => {
  const plain = createWorld("pay");
  const swarm = createWorld("pay", [pick]);
  for (const w of [plain, swarm]) Object.assign(w, { status: "won", time: 560 });
  plain.kills = 3000;
  swarm.kills = 3000 * more;
  expect(runScore(swarm)).toBe(Math.round(runScore(plain) * bonus));
});

/** XP the gems of that many destroyed Drifters are worth together, once collected. */
function xpFrom(kills: number, pick: "swarm" | "swarm:2" | "famine"): number {
  const world = createWorld("crowd", [pick]);
  for (let i = 0; i < kills; i++) {
    damageEnemy(world, addEnemy(world, "drifter", 2000, 0)!, 1e9, "arc");
    removeDeadEnemies(world);
  }
  let total = 0;
  for (let i = 0; i < world.gems.count; i++) total += world.gems.items[i].value / world.gems.items[i].multiplier;
  return total;
}

test.each([
  ["swarm", 450],
  ["swarm:2", 600],
] as const)("with %s the extra enemies add up to no extra XP", (pick, kills) => {
  expect(xpFrom(kills, pick)).toBeCloseTo(300);
});

test("without Swarm a Drifter is worth 1 XP", () => {
  expect(xpFrom(300, "famine")).toBe(300);
});

test("XP in fractions levels up like whole XP", () => {
  const world = createWorld("fractions", ["swarm"]);
  const { player } = world;
  const price = player.xpToNext;
  for (let i = 0; i < price * 1.5 + 1; i++) gainXp(world, 1 / 1.5);
  updateGems(world);
  expect(player.level).toBe(2);
});

test.each([
  ["grid", 1],
  ["rift", 1.2],
  ["foundry", 1.35],
] as const)("%s multiplies the score by %f, next to Threat and modifiers", (stage, pays) => {
  expect(scoreMultiplier(["famine"], 2, stage)).toBeCloseTo(1.5 * 1.5 * pays);
  const world = createWorld("stage", [], { ...defaultLoadout(), stage });
  Object.assign(world, { status: "won", time: 560, kills: 1000 });
  const grid = createWorld("stage");
  Object.assign(grid, { status: "won", time: 560, kills: 1000 });
  expect(runScore(world)).toBe(Math.round(runScore(grid) * pays));
});
