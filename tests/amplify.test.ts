import { expect, test } from "vitest";

import type { PassiveId, World } from "../src/sim/types.ts";
import { amplifyBonus } from "../src/sim/upgrades/amplify.ts";
import {
  banishOffer,
  chestReward,
  chooseUpgrade,
  openLevelUp,
  PASSIVE_INFO,
  rerollOffers,
  toggleLock,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

/** Every slot full and every upgrade taken. */
function finished(seed = "amp"): World {
  const w = createWorld(seed);
  w.weapons = [
    { id: "arc", level: 5, boost: 1, timer: 0, evolved: "stormweb" },
    { id: "orbit", level: 5, boost: 1, timer: 0, evolved: "grinder" },
    { id: "pulse", level: 5, boost: 1, timer: 0, evolved: "nova" },
  ];
  for (const id of ["capacitor", "magnet", "plating", "overcharge", "breaker"] as PassiveId[])
    w.passives[id] = PASSIVE_INFO[id].maxLevel;
  w.pendingLevels = 1;
  return w;
}

const amplified = (w: World) => w.offers.filter((o) => o.kind === "amplify");

test("a finished build gets one Amplify card per weapon", () => {
  const w = finished();
  openLevelUp(w);
  expect(amplified(w)).toHaveLength(3);
  expect(new Set(w.offers.map((o) => o.id)).size).toBe(3);
  const [offer] = w.offers;
  chooseUpgrade(w, 0);
  expect(w.weapons.find((x) => x.id === offer.id)!.boost).toBeCloseTo(1 + amplifyBonus(offer.rarity));
  // Not a level: the weapon's cards list those.
  expect(w.history).toStrictEqual({});
  expect(w.weapons.every((x) => x.level === 5)).toBe(true);
});

test("Amplify only fills the gaps that normal upgrades leave", () => {
  for (let i = 0; i < 40; i++) {
    const w = finished(`gap-${i}`);
    w.passives.overcharge = 4;
    openLevelUp(w);
    expect(w.offers.filter((o) => o.id === "overcharge")).toHaveLength(1);
    expect(amplified(w)).toHaveLength(2);
    w.passives.breaker = 4;
    w.passives.plating = 4;
    openLevelUp(w);
    expect(amplified(w)).toStrictEqual([]);
  }
});

test("a weapon with a card of its own gets no Amplify card beside it", () => {
  const w = finished();
  delete w.weapons[0].evolved;
  openLevelUp(w);
  // Arc is ready to evolve, which takes two cards.
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["evolution", "evolution", "amplify"]);
  expect(w.offers[2].id).not.toBe("arc");
  w.weapons[0].level = 4;
  openLevelUp(w);
  expect(w.offers.filter((o) => o.id === "arc").map((o) => o.kind)).toStrictEqual(["weapon"]);
  expect(amplified(w)).toHaveLength(2);
});

test("a locked Amplify card never takes a place from an evolution", () => {
  const w = finished();
  w.pendingLevels = 2;
  w.locks = 2;
  openLevelUp(w);
  toggleLock(w, 0);
  toggleLock(w, 1);
  expect(w.locks).toBe(0);
  const kept = w.offers.slice(0, 2).map((o) => o.id);
  delete w.weapons[0].evolved;
  chooseUpgrade(w, 2);
  expect(w.offers.filter((o) => o.kind === "evolution")).toHaveLength(2);
  expect(amplified(w).map((o) => o.id)).toStrictEqual(kept);
});

test("a banish is refused on Amplify and costs nothing; a reroll deals new ones", () => {
  const w = finished();
  openLevelUp(w);
  const { banishes, rerolls } = w;
  banishOffer(w, 0);
  expect(w.banishes).toBe(banishes);
  expect(w.banished.size).toBe(0);
  const before = w.offers;
  rerollOffers(w);
  expect(w.rerolls).toBe(rerolls - 1);
  expect(w.offers).not.toStrictEqual(before);
  expect(amplified(w)).toHaveLength(3);
});

test("banishing the last normal upgrade puts Amplify in its place", () => {
  const w = finished();
  w.passives.overcharge = 4;
  openLevelUp(w);
  banishOffer(
    w,
    w.offers.findIndex((o) => o.id === "overcharge"),
  );
  expect(amplified(w)).toHaveLength(3);
});

test("a chest makes up its number with Rare or better Amplify cards", () => {
  const w = finished();
  w.passives.overcharge = 4;
  w.chestSizes = [3];
  const reward = chestReward(w);
  expect(reward.map((o) => o.kind)).toStrictEqual(["passive", "amplify", "amplify"]);
  expect(reward.every((o) => o.rarity !== "common" && o.rarity !== "uncommon")).toBe(true);
});

test("Repair is left only when no weapon can be amplified", () => {
  const w = finished();
  for (const { id } of w.weapons) w.banished.add(id);
  openLevelUp(w);
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["heal"]);
});
