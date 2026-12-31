import { expect, test } from "vitest";

import { dropGem, updateGems } from "../src/sim/loot/gems.ts";
import { gemMultiplier, pickupBoost } from "../src/sim/luck.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { createWorld } from "../src/sim/world.ts";

/** The average of what gems are multiplied by, over an even spread of rolls. */
const average = (luck: number): number => {
  let sum = 0;
  for (let i = 0; i < 10000; i++) sum += gemMultiplier((i + 0.5) / 10000, luck);
  return sum / 10000;
};

test("Luck adds pickups and XP, and nothing without it", () => {
  expect(pickupBoost(0)).toBe(1);
  expect(pickupBoost(120)).toBeCloseTo(1.6);
  expect(average(0)).toBe(1);
  expect(average(50)).toBeCloseTo(1.1, 3);
  expect(average(120)).toBeCloseTo(1.24, 3);
});

test("a bigger gem only merges with its own kind, and no XP is lost", () => {
  const w = createWorld("merge");
  for (let i = 0; i < 210; i++) dropGem(w, w.player.x + 2000, w.player.y, 1);
  const marked = w.gems.items[0];
  marked.multiplier = 5;
  marked.value = 5;
  w.tick = 0;
  updateGems(w);
  const left = w.gems.items.slice(0, w.gems.count).map((g) => [g.multiplier, g.value]);
  expect(left.toSorted((a, b) => a[0] - b[0])).toEqual([
    [1, 209],
    [5, 5],
  ]);
});

test("a run saved before bigger gems loads with plain ones", () => {
  const w = createWorld("old");
  dropGem(w, 100, 100, 1);
  const save = JSON.parse(serializeRun(w)) as { rng: number[]; pools: { multiplier?: number }[][] };
  save.rng.pop();
  for (const pool of save.pools) for (const item of pool) delete item.multiplier;
  const back = restoreRun(JSON.stringify(save));
  expect(back?.gems.items[0].multiplier).toBe(1);
});
