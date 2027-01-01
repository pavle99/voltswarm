import { expect, test } from "vitest";

import { luckOf } from "../src/sim/luck.ts";
import { defaultLoadout } from "../src/sim/meta/meta.ts";
import { applyOffer } from "../src/sim/upgrades/apply.ts";
import { offerFor } from "../src/sim/upgrades/deal.ts";
import { rarityFor } from "../src/sim/upgrades/rarity.ts";
import { createWorld } from "../src/sim/world.ts";

/** The share of rolls that come out as Common, over an even spread of them. */
const commons = (luck: number): number => {
  let n = 0;
  for (let i = 0; i < 10000; i++) if (rarityFor((i + 0.5) / 10000, luck) === "common") n++;
  return n / 10000;
};

test("each point of Luck makes Common rarer, and it never runs out", () => {
  expect(commons(0)).toBeCloseTo(0.55, 3);
  expect(commons(50)).toBeCloseTo(0.214, 3);
  expect(commons(200)).toBeCloseTo(0.075, 3);
});

test("Workshop ranks, Fortune and Charm cards add up to one number", () => {
  const loadout = defaultLoadout();
  loadout.ranks.luck = 3;
  const w = createWorld("luck", [], loadout);
  expect(luckOf(w)).toBe(30);
  applyOffer(w, offerFor(w, "passive", "fortune", "legendary"));
  expect(luckOf(w)).toBe(60);
  w.boons.taken.charm = 5;
  expect(luckOf(w)).toBe(110);
});
