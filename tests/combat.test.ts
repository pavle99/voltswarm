import { expect, test } from "vitest";

import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { step } from "../src/sim/step.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

test("arc kills a nearby enemy, which drops a gem that gets collected", () => {
  const w = createWorld("kill");
  addEnemy(w, "drifter", 60, 0, 0.5);
  for (let i = 0; i < 120 && w.kills === 0; i++) step(w, still);
  expect(w.kills).toBe(1);
  expect(w.enemies.count).toBe(0);
  for (let i = 0; i < 120 && w.player.xp === 0; i++) step(w, still);
  expect(w.player.xp).toBe(1);
  expect(w.gems.count).toBe(0);
});

test("enough XP levels up, possibly several times", () => {
  const w = createWorld("xp");
  gainXp(w, 100);
  expect(w.player.level).toBeGreaterThan(3);
  expect(w.pendingLevels).toBe(w.player.level - 1);
  expect(w.player.xp).toBeLessThan(w.player.xpToNext);
});
