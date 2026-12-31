import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { critTier, overcritText } from "../src/sim/stats.ts";
import type { Rarity, World } from "../src/sim/types.ts";
import { applyOffer } from "../src/sim/upgrades/apply.ts";
import { offerFor } from "../src/sim/upgrades/deal.ts";
import { createWorld } from "../src/sim/world.ts";

const card = (w: World, rarity: Rarity) => offerFor(w, "passive", "targeting", rarity);
const take = (w: World, rarity: Rarity) => applyOffer(w, card(w, rarity));

test("every full 100% is a sure crit, and the rest the chance of one more", () => {
  expect([critTier(0.3, 0.29), critTier(0.3, 0.3)]).toStrictEqual([1, 0]);
  expect([critTier(1.3, 0.29), critTier(1.3, 0.31), critTier(2, 0.99)]).toStrictEqual([2, 1, 2]);
});

test("crits add up, one crit damage bonus each", () => {
  const w = createWorld("overcrit");
  const e = w.enemies.acquire()!;
  Object.assign(e, { kind: "drifter", hp: 100, dead: false });
  Object.assign(w.stats, { critChance: 2, critMul: 2 });
  damageEnemy(w, e, 10, "arc");
  expect(e.hp).toBe(70);
  w.stats.critChance = 3;
  damageEnemy(w, e, 10, "arc");
  expect(e.hp).toBe(30);
  expect(
    w.events.items
      .slice(0, w.events.count)
      .filter((v) => v.type === "crit")
      .map((v) => v.x2),
  ).toStrictEqual([2, 3]);
});

test("Targeting has no cap, and its card says what it does past 100%", () => {
  const w = createWorld("overcrit");
  expect(card(w, "legendary").description).toBe("+36% critical hit chance.");
  take(w, "legendary");
  take(w, "legendary");
  expect(card(w, "legendary").description).toBe("+36% critical hit chance: every hit crits, 18% twice.");
  take(w, "legendary");
  expect(w.stats.critChance).toBeCloseTo(1.18);
  expect(w.stats.critMul).toBe(2);
});

test("the overcrit line", () => {
  expect(overcritText(0.99)).toBe("");
  expect(overcritText(1)).toBe("every hit crits");
  expect(overcritText(2.3)).toBe("every hit crits twice, 30% three times");
});
