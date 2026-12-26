import { expect, test } from "vitest";

import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { MODIFIER_IDS, rulesFor, scoreMultiplier } from "../src/sim/meta/modifiers.ts";
import { createWorld } from "../src/sim/world.ts";

test("modifiers change enemies and the player", () => {
  const base = createWorld("m");
  const hard = createWorld("m", ["hardened", "frenzy", "fragile"]);
  const a = addEnemy(base, "drifter", 100, 0)!;
  const b = addEnemy(hard, "drifter", 100, 0)!;
  expect(b.hp).toBe(a.hp * 1.5);
  expect(b.speed).toBe(a.speed * 1.25);
  expect(b.damage).toBe(a.damage * 1.25);
  expect(hard.player.maxHp).toBe(50);
});

test("no modifiers means no change and a multiplier of one", () => {
  expect(scoreMultiplier([])).toBe(1);
  expect(rulesFor([]).timeScale).toBe(1);
  expect(scoreMultiplier(MODIFIER_IDS)).toBeGreaterThan(2);
});
