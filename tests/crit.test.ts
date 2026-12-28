import { expect, test } from "vitest";

import { MAX_CRIT_CHANCE } from "../src/sim/stats.ts";
import type { Rarity, World } from "../src/sim/types.ts";
import { applyOffer } from "../src/sim/upgrades/apply.ts";
import { candidatesFor, offerFor } from "../src/sim/upgrades/deal.ts";
import { createWorld } from "../src/sim/world.ts";

const card = (w: World, rarity: Rarity) => offerFor(w, "passive", "targeting", rarity);
const take = (w: World, rarity: Rarity) => applyOffer(w, card(w, rarity));

test("crit chance past the cap turns into twice as much critical damage", () => {
  const w = createWorld("cap");
  for (let i = 0; i < 3; i++) take(w, "legendary");
  // 10% to start with and 72% from the cards: 7 past the cap.
  expect(w.stats.critChance).toBe(MAX_CRIT_CHANCE);
  expect(w.stats.critMul).toBeCloseTo(2.14);
  expect(candidatesFor(w).some((c) => c.id === "targeting")).toBe(true);
});

test("a card says what it adds on each side of the cap", () => {
  const w = createWorld("cap");
  expect(card(w, "legendary").description).toBe("+24% critical hit chance.");
  take(w, "legendary");
  take(w, "legendary");
  expect(card(w, "legendary").description).toBe("+17% critical hit chance and +14% critical damage.");
  take(w, "legendary");
  expect(card(w, "common").description).toBe("+16% critical damage, as crit chance is at its most.");
});
