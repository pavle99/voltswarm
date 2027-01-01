import { expect, test } from "vitest";

import { PASSIVE_SLOTS, WEAPON_SLOTS } from "../src/sim/constants.ts";
import type { Offer, PassiveId, WeaponId, World } from "../src/sim/types.ts";
import { chestReward } from "../src/sim/upgrades/cache.ts";
import { canReach } from "../src/sim/upgrades/evolutions.ts";
import { PASSIVE_INFO } from "../src/sim/upgrades/passive-info.ts";
import { slotsUsed } from "../src/sim/upgrades/slots.ts";
import {
  banishOffer,
  chooseUpgrade,
  claimChest,
  openLevelUp,
  rerollOffers,
  toggleLock,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

const PASSIVES: PassiveId[] = ["overcharge", "capacitor", "plating", "magnet", "breaker"];

/** A world with the Lance unlocked that owns this many weapons and passives, all at level 1. */
function owning(seed: string, weapons: number, passives: number): World {
  const w = createWorld(seed, [], { ...createWorld("x").loadout, lance: true });
  w.weapons = (["arc", "orbit", "pulse"] as const)
    .slice(0, weapons)
    .map((id) => ({ id, level: 1, boost: 1, timer: 0 }));
  for (const id of PASSIVES.slice(0, passives)) w.passives[id] = 1;
  return w;
}

const card = (kind: "weapon" | "passive", id: WeaponId | PassiveId, isNew = true): Offer => ({
  kind,
  id,
  rarity: "common",
  name: id,
  description: "",
  level: 1,
  maxLevel: 5,
  isNew,
});

const newOnes = (offers: Offer[]) => offers.filter((o) => o.isNew && o.kind !== "mythic");

test("full slots stop new weapons and passives in level-ups, rerolls and banishes", () => {
  for (let i = 0; i < 40; i++) {
    const w = owning(`full-${i}`, WEAPON_SLOTS, PASSIVE_SLOTS);
    w.rerolls = 3;
    w.banishes = 3;
    w.pendingLevels = 1;
    openLevelUp(w);
    expect(newOnes(w.offers)).toStrictEqual([]);
    rerollOffers(w);
    expect(newOnes(w.offers)).toStrictEqual([]);
    banishOffer(w, 0);
    expect(newOnes(w.offers)).toStrictEqual([]);
    expect(w.offers).toHaveLength(3);
  }
});

test("each kind has its own slots", () => {
  const kinds = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const w = owning(`half-${i}`, WEAPON_SLOTS, 1);
    openLevelUp(w);
    for (const o of newOnes(w.offers)) kinds.add(o.kind);
  }
  expect([...kinds]).toStrictEqual(["passive"]);
});

test("a chest never overfills the slots", () => {
  for (let i = 0; i < 60; i++) {
    const w = owning(`chest-${i}`, 2, 4);
    // Nothing owned can be levelled, so the chest has to bring new things.
    for (const weapon of w.weapons) weapon.level = 5;
    for (const id of Object.keys(w.passives) as PassiveId[]) w.passives[id] = PASSIVE_INFO[id].maxLevel;
    for (const weapon of w.weapons) weapon.evolved = weapon.id === "arc" ? "stormweb" : "grinder";
    w.chestSizes = [3];
    w.pendingChests = 1;
    w.reward = chestReward(w);
    expect(w.reward).toHaveLength(3);
    w.status = "chest";
    claimChest(w);
    expect(slotsUsed(w, "weapon")).toBeLessThanOrEqual(WEAPON_SLOTS);
    expect(slotsUsed(w, "passive")).toBeLessThanOrEqual(PASSIVE_SLOTS);
  }
});

test("a locked card that no longer fits hands its lock back after a pick", () => {
  const w = owning("lock-pick", 2, 1);
  w.locks = 2;
  w.pendingLevels = 2;
  openLevelUp(w);
  w.offers = [card("weapon", "pulse"), card("weapon", "wake"), card("passive", "thrusters")];
  toggleLock(w, 1);
  toggleLock(w, 2);
  expect(w.locks).toBe(0);
  chooseUpgrade(w, 0);
  expect(w.locks).toBe(1);
  expect(w.offers.some((o) => o.id === "wake")).toBe(false);
  // The passive still has room, so it stays where it was.
  expect(w.offers[2]).toMatchObject({ id: "thrusters", locked: "held" });
});

test("a locked card that no longer fits hands its lock back after a chest", () => {
  const w = owning("lock-chest", 2, 4);
  w.locks = 0;
  w.offers = [
    { ...card("weapon", "wake"), locked: "held", slot: 0 },
    { ...card("passive", "thrusters"), locked: "held", slot: 1 },
  ];
  w.status = "chest";
  w.pendingChests = 1;
  w.chestSizes = [1];
  w.reward = [card("weapon", "pulse")];
  claimChest(w);
  expect(w.locks).toBe(1);
  expect(w.offers.map((o) => o.id)).toStrictEqual(["thrusters"]);
});

test("an evolution is out of reach once its passive or weapon no longer fits", () => {
  const w = owning("reach", 2, 4);
  // Capacitor is owned, Plating and Thrusters are not.
  w.passives = { overcharge: 1, capacitor: 1, magnet: 1, breaker: 1 };
  expect(canReach(w, "arc")).toBe(true);
  expect(canReach(w, "wake")).toBe(true);
  w.passives.splitter = 1;
  expect(canReach(w, "arc")).toBe(true);
  expect(canReach(w, "wake")).toBe(false);
  expect(canReach(w, "pulse")).toBe(false);
  w.passives = { thrusters: 1, targeting: 1 };
  w.weapons.push({ id: "pulse", level: 1, boost: 1, timer: 0 });
  expect(canReach(w, "wake")).toBe(false);
  expect(canReach(w, "lance")).toBe(false);
  w.banished.add("plating");
  expect(canReach(w, "pulse")).toBe(false);
});
