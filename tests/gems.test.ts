import { expect, test } from "vitest";

import { dropGem, GEM_MERGE_FROM, updateGems } from "../src/sim/loot/gems.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

/** `count` one-XP gems in a small patch far from the player. */
function pile(world: World, count: number): void {
  for (let i = 0; i < count; i++) dropGem(world, 5000 + (i % 10), 5000 + (i % 7), 1);
}

const total = (world: World): number =>
  world.gems.items.slice(0, world.gems.count).reduce((sum, g) => sum + g.value, 0);

test("a crowded floor combines nearby gems without losing XP", () => {
  const w = createWorld("gems");
  pile(w, GEM_MERGE_FROM + 1);
  updateGems(w);
  expect(w.gems.count).toBe(1);
  expect(total(w)).toBe(GEM_MERGE_FROM + 1);
});

test("a few gems stay separate", () => {
  const w = createWorld("gems");
  pile(w, GEM_MERGE_FROM);
  updateGems(w);
  expect(w.gems.count).toBe(GEM_MERGE_FROM);
});
