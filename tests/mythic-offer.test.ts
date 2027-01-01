import { expect, test } from "vitest";

import { MYTHIC_SLOTS } from "../src/sim/constants.ts";
import type { MythicId, World } from "../src/sim/types.ts";
import { MYTHIC_LEVELS, shrineAdds } from "../src/sim/upgrades/mythic-offer.ts";
import { MYTHIC_IDS } from "../src/sim/upgrades/mythics.ts";
import {
  banishOffer,
  chooseUpgrade,
  openLevelUp,
  openPending,
  rerollOffers,
  toggleLock,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { seen } from "./mythic-world.ts";

/** Opens the first of the `pending` level-ups that end at `level`. */
function reach(w: World, level: number, pending = 1): void {
  w.player.level = level;
  w.pendingLevels = pending;
  openPending(w);
}

const ids = (w: World): string[] => w.offers.map((o) => o.id);
const mythicCards = (w: World): number => w.offers.filter((o) => o.kind === "mythic").length;

/** Banishes Mythics until only these can come up. */
function leave(w: World, left: readonly MythicId[]): void {
  for (const id of MYTHIC_IDS) if (!left.includes(id)) w.banished.add(id);
}

test("levels 12, 24 and 36 bring three different Mythics, and no other level brings any", () => {
  const w = createWorld("levels");
  const at: number[] = [];
  for (let level = 2; level <= 60; level++) {
    w.offers = [];
    reach(w, level);
    if (mythicCards(w) === 0) continue;
    at.push(level);
    expect(mythicCards(w)).toBe(3);
    expect(new Set(ids(w)).size).toBe(3);
    expect(w.offers).toHaveLength(3);
  }
  expect(at).toStrictEqual([12, 24, 36]);
  expect(at).toStrictEqual(MYTHIC_LEVELS);
});

test("of several waiting levels only the one that reaches a set level is a choice of Mythics", () => {
  const w = createWorld("pending");
  reach(w, 26, 4);
  const kinds: boolean[] = [];
  while (w.status === "levelup") {
    kinds.push(mythicCards(w) > 0);
    chooseUpgrade(w, 0);
  }
  expect(kinds).toStrictEqual([false, true, false, false]);
  expect(w.mythics).toHaveLength(1);
});

test("owned and banished Mythics and a risen Phoenix never come up", () => {
  const w = createWorld("useful");
  w.mythics = ["twin", "halo"];
  w.banished.add("chain").add("siege");
  w.phoenixSpent = true;
  const gone = ["twin", "halo", "chain", "siege", "phoenix"];
  const shown = new Set<string>();
  for (let i = 0; i < 300; i++) {
    w.offers = [];
    w.rerolls = 1;
    reach(w, 24);
    for (const id of ids(w)) shown.add(id);
    rerollOffers(w);
    for (const id of ids(w)) shown.add(id);
  }
  expect([...shown].toSorted()).toStrictEqual(MYTHIC_IDS.filter((id) => !gone.includes(id)).toSorted());
});

test("the levels bring three Mythics and leave the fourth slot alone", () => {
  const w = createWorld("three");
  reach(w, 60, 59);
  while (w.status === "levelup") chooseUpgrade(w, 0);
  expect(w.mythics).toHaveLength(3);
  expect(shrineAdds(w)).toBe(true);
});

test("with every slot taken it is an ordinary level-up", () => {
  const w = createWorld("full");
  w.mythics = MYTHIC_IDS.slice(0, MYTHIC_SLOTS);
  for (const level of MYTHIC_LEVELS) {
    w.offers = [];
    reach(w, level);
    expect(w.offers).toHaveLength(3);
    expect(mythicCards(w)).toBe(0);
  }
  expect(seen(w, "mythicOffer")).toBe(0);
});

test("each rank of Luck adds to the chance of a fourth card", () => {
  const w = createWorld("luck");
  const fourth = (rank: number): number => {
    w.loadout.ranks.luck = rank;
    let n = 0;
    for (let i = 0; i < 2000; i++) {
      w.offers = [];
      reach(w, 12);
      expect(new Set(ids(w)).size).toBe(w.offers.length);
      n += w.offers.length - 3;
    }
    return n / 2000;
  };
  expect(fourth(0)).toBe(0);
  expect(Math.abs(fourth(2) - 0.4)).toBeLessThan(0.05);
  expect(fourth(5)).toBe(1);
});

test("a reroll shows as many Mythics, none of them just shown, and costs a reroll", () => {
  for (const luck of [0, 5]) {
    const w = createWorld("reroll");
    w.loadout.ranks.luck = luck;
    w.rerolls = 2;
    reach(w, 12);
    const before = ids(w);
    rerollOffers(w);
    expect(w.rerolls).toBe(1);
    expect(mythicCards(w)).toBe(before.length);
    expect(ids(w).filter((id) => before.includes(id))).toStrictEqual([]);
  }
});

test("a reroll fills up with Mythics just shown once the others run out", () => {
  const w = createWorld("scarce");
  leave(w, ["volley", "halo", "siege", "horizon"]);
  reach(w, 12);
  const unseen = ["volley", "halo", "siege", "horizon"].find((id) => !ids(w).includes(id));
  rerollOffers(w);
  expect(ids(w)).toContain(unseen);
  expect(new Set(ids(w)).size).toBe(3);
});

test("banishing a Mythic replaces only its card, and it never returns", () => {
  const w = createWorld("banish");
  reach(w, 12);
  const [first, gone, third] = w.offers;
  banishOffer(w, 1);
  expect(w.banishes).toBe(0);
  expect(w.offers[0]).toBe(first);
  expect(w.offers[2]).toBe(third);
  expect(mythicCards(w)).toBe(3);
  expect([first.id, gone.id, third.id]).not.toContain(w.offers[1].id);
  for (let i = 0; i < 200; i++) {
    w.offers = [];
    reach(w, 24);
    expect(ids(w)).not.toContain(gone.id);
  }
});

test("banishing the last Mythics leaves fewer cards, then the usual ones", () => {
  const w = createWorld("banish-all");
  w.banishes = 2;
  leave(w, ["volley", "halo"]);
  reach(w, 12);
  expect(w.offers).toHaveLength(2);
  banishOffer(w, 0);
  expect(mythicCards(w)).toBe(1);
  expect(w.offers).toHaveLength(1);
  banishOffer(w, 0);
  expect(w.offers).toHaveLength(3);
  expect(mythicCards(w)).toBe(0);
});

test("a Mythic can't be locked", () => {
  const w = createWorld("lock");
  reach(w, 12);
  toggleLock(w, 0);
  expect(w.locks).toBe(1);
  expect(w.offers.some((o) => o.locked)).toBe(false);
});

test("locked cards sit out the choice of Mythics and come back in their places", () => {
  const w = createWorld("held");
  w.locks = 3;
  w.banishes = 1;
  reach(w, 25, 3);
  const [first, , third] = w.offers;
  toggleLock(w, 0);
  toggleLock(w, 2);
  chooseUpgrade(w, 1);
  expect(mythicCards(w)).toBe(3);
  expect(w.offers).toHaveLength(3);
  rerollOffers(w);
  banishOffer(w, 0);
  expect(mythicCards(w)).toBe(3);
  expect(w.locks).toBe(1);
  chooseUpgrade(w, 0);
  expect(w.offers).toHaveLength(3);
  expect(mythicCards(w)).toBe(0);
  expect(w.offers[0]).toMatchObject({ id: first.id, rarity: first.rarity, locked: "held" });
  expect(w.offers[2]).toMatchObject({ id: third.id, rarity: third.rarity, locked: "held" });
  expect(w.locks).toBe(1);
  expect(w.held).toStrictEqual([]);
});

test("locked cards also wait when no level-up follows the Mythics", () => {
  const w = createWorld("held-later");
  reach(w, 12, 2);
  toggleLock(w, 2);
  const { id } = w.offers[2];
  chooseUpgrade(w, 0);
  // That was level 11, this is level 12.
  expect(mythicCards(w)).toBe(3);
  chooseUpgrade(w, 0);
  expect(w.status).toBe("playing");
  reach(w, 13);
  expect(w.offers[2]).toMatchObject({ id, locked: "held" });
  expect(w.locks).toBe(0);
});

test("the choice and the Mythic taken are both announced", () => {
  const w = createWorld("events");
  w.player.level = 12;
  w.pendingLevels = 1;
  openLevelUp(w);
  expect(seen(w, "mythicOffer")).toBe(1);
  expect(seen(w, "mythic")).toBe(0);
  const { id } = w.offers[1];
  chooseUpgrade(w, 1);
  expect(w.mythics).toStrictEqual([id]);
  expect(seen(w, "mythic", id)).toBe(1);
  expect(seen(w, "mythicOffer")).toBe(1);
});
