/** Steady repair from the Nanites upgrade and the Regenerator passive. */
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { DT } from "../src/sim/constants.ts";
import { defaultLoadout, emptyProfile, loadoutFor, parseProfile, type Ranks } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { Offer, World } from "../src/sim/types.ts";
import { applyOffer } from "../src/sim/upgrades/apply.ts";
import { boonOffers } from "../src/sim/upgrades/boon-offer.ts";
import { candidatesFor, offerFor } from "../src/sim/upgrades/deal.ts";
import { createWorld } from "../src/sim/world.ts";
import { emptyWorld } from "./mythic-world.ts";

const ranks = (nanites: number): Ranks => ({ ...defaultLoadout().ranks, nanites });

/** An empty arena where the player has `hp` out of 200. */
function hurt(hp: number, nanites = 0): World {
  const w = emptyWorld([], { ranks: ranks(nanites) });
  w.godMode = false;
  w.stats.maxHp = w.player.maxHp = 200;
  w.player.hp = hp;
  return w;
}

function wait(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.enemies.count = 0;
    w.status = "playing";
    step(w, { x: 0, y: 0 });
  }
}

/** Takes one more level of Regenerator, as the card would. */
function take(w: World, rarity: Offer["rarity"] = "common"): void {
  applyOffer(w, { ...offerFor(w, "passive", "regenerator"), rarity });
}

const offered = (w: World): boolean => candidatesFor(w).some((c) => c.id === "regenerator");

test("Nanites repair 0.1 HP a second per rank", () => {
  const w = hurt(100, 5);
  wait(w, 10);
  expect(w.player.hp).toBeCloseTo(105);
});

test("Regenerator repairs 0.2% of max HP a second per level, and a rarer card counts for more", () => {
  const w = createWorld("regen");
  take(w);
  expect(w.stats.regen).toBeCloseTo(0.002 * w.stats.maxHp);
  take(w, "legendary");
  expect(w.stats.regen).toBeCloseTo(0.008 * w.stats.maxHp);
});

test("the two add up", () => {
  const w = createWorld("both", [], { ...defaultLoadout(), ranks: ranks(3) });
  take(w);
  expect(w.stats.regen).toBeCloseTo(0.3 + 0.002 * w.stats.maxHp);
});

test("it fills missing health and never builds a shield", () => {
  const w = hurt(199.5, 5);
  wait(w, 10);
  expect([w.player.hp, w.player.shield]).toEqual([200, 0]);
});

test("where a run allows no repair there is none, and the card isn't offered", () => {
  const w = createWorld("famine", ["famine"], { ...defaultLoadout(), ranks: ranks(5) });
  expect(w.stats.regen).toBe(0);
  expect(offered(w)).toBe(false);
  w.player.hp -= 40;
  const before = w.player.hp;
  wait(w, 5);
  expect(w.player.hp).toBe(before);
  expect(offered(createWorld("fed"))).toBe(true);
});

test("endless offers it four steps past its last level", () => {
  const w = createWorld("steps");
  for (let i = 0; i < 5; i++) take(w);
  w.endless = { from: 0, points: 0, bosses: 0, nextBoss: 0 };
  const stepOffered = (): boolean => {
    for (let i = 0; i < 200; i++) if (boonOffers(w).some((o) => o.id === "regenerator")) return true;
    return false;
  };
  expect(stepOffered()).toBe(true);
  w.boons.extra = { regenerator: 4 };
  expect(stepOffered()).toBe(false);
});

test("a profile saved before Nanites loads with rank 0", () => {
  const saved = JSON.parse(JSON.stringify(emptyProfile())) as { ranks: Record<string, number> };
  delete saved.ranks.nanites;
  const profile = parseProfile(saved);
  expect(profile.ranks.nanites).toBe(0);
  expect(loadoutFor(profile).ranks.nanites).toBe(0);
});

test("a run saved before Nanites loads and repairs nothing", () => {
  const text = readFileSync(new URL("fixtures/run-0.18.1.txt", import.meta.url), "utf8");
  const w = restoreRun(text)!;
  expect(w.loadout.ranks.nanites).toBeUndefined();
  expect(w.stats.regen).toBe(0);
  w.godMode = true;
  step(w, { x: 0, y: 0 });
  expect(Number.isFinite(w.player.hp)).toBe(true);
});

test("a saved run goes on with the same repair", () => {
  const w = createWorld("keep", [], { ...defaultLoadout(), ranks: ranks(4) });
  take(w, "epic");
  w.player.hp = 50;
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.stats.regen).toBe(w.stats.regen);
  wait(w, 3);
  wait(copy, 3);
  expect(copy.player.hp).toBe(w.player.hp);
});
