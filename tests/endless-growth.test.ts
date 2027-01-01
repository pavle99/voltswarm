import { expect, test } from "vitest";

import { ENDLESS_LEVEL_XP } from "../src/sim/endless.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import type { ModifierId } from "../src/sim/meta/rules.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import type { World } from "../src/sim/types.ts";
import { WEAPON_STEP } from "../src/sim/upgrades/boon-info.ts";
import { boonOffers } from "../src/sim/upgrades/boon-offer.ts";
import { chooseUpgrade, openPending, openWaiting, rerollOffers, waitingCount } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { boonsKey } from "../src/ui/build-key.ts";
import { finished } from "./build-world.ts";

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

/** A finished build that went on after its win, with the choice for its first level open. */
function choice(seed = "steps"): World {
  const w = finished(seed);
  w.pendingLevels = 0;
  w.mythics = ["chain", "conductor", "halo"];
  w.status = "won";
  keepGoing(w);
  for (const weapon of w.weapons) weapon.mods = ["echo", "chill"];
  levelUp(w);
  openPending(w);
  return w;
}

test("every endless level offers three cards, with a weapon and something that is none", () => {
  const w = choice();
  w.rerolls = 30;
  const kinds = new Set<string>();
  for (let i = 0; i < 30; i++) {
    expect(w.offers).toHaveLength(3);
    const weapons = w.offers.filter((o) => w.weapons.some((owned) => owned.id === o.id));
    expect(weapons.length).toBeGreaterThan(0);
    expect(weapons.length).toBeLessThan(3);
    for (const o of w.offers) kinds.add(o.kind);
    rerollOffers(w);
  }
  expect([...kinds].toSorted()).toEqual(["boon", "extra"]);
});

test("the third card is a weapon as often as it was with six stats to choose from", () => {
  const w = choice();
  // Three weapons, five passives and six stats: two and ten are left for it after one of each.
  let second = 0;
  const deals = 6000;
  for (let i = 0; i < deals; i++) {
    const weapons = boonOffers(w).filter((o) => w.weapons.some((owned) => owned.id === o.id));
    if (weapons.length === 2) second++;
  }
  expect(second / deals).toBeCloseTo(2 / 12, 1);
  expect(Math.abs(second / deals - 2 / 12)).toBeLessThan(0.02);
});

test("Warhead and Charm are among the endless cards, Charm five times at most", () => {
  const w = choice();
  const offered = (id: string): boolean => {
    for (let i = 0; i < 200; i++) if (boonOffers(w).some((o) => o.id === id)) return true;
    return false;
  };
  expect([offered("warhead"), offered("charm")]).toEqual([true, true]);
  w.boons.taken = { charm: 5, warhead: 40 };
  expect([offered("warhead"), offered("charm")]).toEqual([true, false]);
});

test("a step past the last level adds damage or power and leaves the level alone", () => {
  const w = choice();
  const weapon = w.weapons[0];
  const before = weapon.boost;
  w.offers = [{ ...w.offers[0], id: weapon.id, level: 6 }];
  chooseUpgrade(w, 0);
  expect(weapon).toMatchObject({ level: 5, boost: before + WEAPON_STEP });
  expect(w.boons.extra).toEqual({ [weapon.id]: 1 });
  expect(w.status).toBe("playing");
});

test("levels opened by hand are put by and opened later", () => {
  const w = choice();
  chooseUpgrade(w, 0);
  w.queue.hold = true;
  levelUp(w);
  openPending(w);
  expect(w.status).toBe("playing");
  expect(waitingCount(w)).toBe(1);
  openWaiting(w);
  expect(w.offers.some((o) => o.kind === "extra")).toBe(true);
});

test("a run saved on the choice loads, and so does one saved before the steps existed", () => {
  const w = choice();
  expect(restoreRun(serializeRun(w))!.offers).toEqual(w.offers);
  delete w.boons.grown;
  delete w.boons.extra;
  expect(restoreRun(serializeRun(w))!.boons).toEqual(w.boons);
});

test("a step changes the fingerprint the HUD redraws its build by", () => {
  const w = choice();
  const before = boonsKey(w);
  w.boons.extra = { plating: 1 };
  expect(boonsKey(w)).not.toBe(before);
});
