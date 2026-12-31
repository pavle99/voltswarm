import { expect, test } from "vitest";

import { ENDLESS_LEVEL_XP } from "../src/sim/endless.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import type { ModifierId, World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

function endless(modifiers: ModifierId[] = []): World {
  const w = createWorld("growth", modifiers);
  w.status = "won";
  keepGoing(w);
  return w;
}

const levelUp = (w: World): void => gainXp(w, ENDLESS_LEVEL_XP);

test("every level in endless adds 2% max HP, compounding, and repairs by as much", () => {
  const w = endless();
  const base = w.player.maxHp;
  w.player.hp = 50;
  levelUp(w);
  levelUp(w);
  expect(w.player.maxHp).toBe(Math.round(base * 1.02 ** 2));
  expect(w.player.hp).toBe(50 + w.player.maxHp - base);
});

test("a run that allows no repair still grows, but gets none", () => {
  const w = endless(["famine"]);
  const base = w.player.maxHp;
  w.player.hp = 50;
  levelUp(w);
  expect(w.player.maxHp).toBeGreaterThan(base);
  expect(w.player.hp).toBe(50);
});

test("before the boss a level leaves max HP alone", () => {
  const w = createWorld("growth");
  const base = w.player.maxHp;
  gainXp(w, w.player.xpToNext);
  expect(w.player.maxHp).toBe(base);
});
