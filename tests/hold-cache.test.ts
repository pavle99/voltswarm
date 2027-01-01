// What happens in the arena while cards are closed: only a card that no longer holds is changed.
import { expect, test } from "vitest";

import { gainXp } from "../src/sim/loot/gems.ts";
import type { Offer, World } from "../src/sim/types.ts";
import { MYTHIC_LEVELS } from "../src/sim/upgrades/mythic-offer.ts";
import {
  chooseUpgrade,
  claimChest,
  closeWaiting,
  openWaiting,
  toggleLock,
  waitingCount,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { finished } from "./build-world.ts";

/** The setting on and `levels` level-ups waiting. */
function holding(levels = 2, world = createWorld("kept")): World {
  world.queue.hold = true;
  for (let i = 0; i < levels; i++) gainXp(world, world.player.xpToNext - world.player.xp);
  return world;
}

/** Opens what waits and closes it again, so there are cards to come back to. */
function shelve(world: World): Offer[] {
  openWaiting(world);
  const cards = [...world.offers];
  closeWaiting(world);
  return cards;
}

/** A cache holding exactly these, touched and collected. */
function cache(world: World, ...reward: Offer[]): void {
  Object.assign(world, { status: "chest", pendingChests: 1, chestSizes: [1], reward });
  claimChest(world, 0);
}

const others = (cards: readonly Offer[], at: number): Offer[] => cards.filter((_, i) => i !== at);
const upgrade = (cards: readonly Offer[]): number => cards.findIndex((c) => c.kind !== "amplify");

test("a cache that levels a kept card updates that card alone", () => {
  const world = holding();
  const cards = shelve(world);
  const at = upgrade(cards);
  const rerolls = world.rng.offer.state;
  cache(world, cards[at]);
  expect(world.status).toBe("playing");
  expect(world.offers).toStrictEqual(cards);
  openWaiting(world);
  const { id, level, rarity } = cards[at];
  expect(world.offers[at]).toMatchObject({ id, level: level + 1, rarity });
  expect(others(world.offers, at)).toStrictEqual(others(cards, at));
  // Nothing was dealt anew.
  expect(world.rng.offer.state).toBe(rerolls);
});

test.each([false, true])("a kept card that got maxed out is replaced, and a lock comes back (locked: %s)", (locked) => {
  const world = holding();
  openWaiting(world);
  const at = world.offers.findIndex((c) => c.kind === "passive" || c.kind === "weapon");
  if (locked) toggleLock(world, at);
  const cards = [...world.offers];
  const locks = world.locks;
  closeWaiting(world);
  const card = cards[at];
  // One card per level up to the last. The first may take a new weapon, the rest raise it.
  const levels = Array.from({ length: card.maxLevel - card.level + 1 }, (_, i) => card.level + i);
  cache(world, ...levels.map((level, i) => ({ ...card, level, isNew: i === 0 && card.isNew })));
  openWaiting(world);
  expect(world.offers).toHaveLength(3);
  expect(world.offers.map((c) => c.id)).not.toContain(card.id);
  expect(others(world.offers, at)).toStrictEqual(others(cards, at));
  expect(world.locks).toBe(locked ? locks + 1 : locks);
});

test("a filled slot replaces only the card that needed it", () => {
  const world = holding(1);
  openWaiting(world);
  const newWeapon: Offer = { ...world.offers[0], kind: "weapon", id: "mines", level: 1, maxLevel: 5 };
  world.offers = [newWeapon, ...world.offers.slice(1).filter((c) => c.id !== "mines")];
  const cards = [...world.offers];
  closeWaiting(world);
  world.weapons.push({ id: "orbit", level: 1, boost: 1, timer: 0 }, { id: "pulse", level: 1, boost: 1, timer: 0 });
  openWaiting(world);
  expect(world.offers[0].id).not.toBe("mines");
  // Orbit and Pulse were put in the slots, so their own cards moved up a level and no new weapon fits.
  const changed = (c: Offer) => c.id === "orbit" || c.id === "pulse" || (c.kind === "weapon" && c.isNew);
  const untouched = cards.flatMap((c, i) => (i === 0 || changed(c) ? [] : [i]));
  expect(untouched.length).toBeGreaterThan(0);
  expect(untouched.map((i) => world.offers[i])).toStrictEqual(untouched.map((i) => cards[i]));
});

test("evolving from a cache takes the kept evolution cards off the table", () => {
  const world = createWorld("kept");
  world.weapons = [{ id: "arc", level: 5, boost: 1, timer: 0 }];
  world.passives.capacitor = 1;
  holding(1, world);
  const cards = shelve(world);
  const forms = cards.filter((c) => c.kind === "evolution");
  expect(forms.length).toBeGreaterThan(1);
  cache(world, forms[0]);
  openWaiting(world);
  expect(world.offers.some((c) => c.kind === "evolution")).toBe(false);
  for (const card of world.offers) expect(card.id).not.toBe(forms[0].id);
  chooseUpgrade(world, 0);
  expect(world.status).toBe("playing");
});

test("an Amplify card follows its weapon's new name", () => {
  const world = finished();
  world.passives.magnet = 4;
  world.queue.hold = true;
  const cards = shelve(world);
  const at = cards.findIndex((c) => c.kind === "amplify");
  world.weapons.find((w) => w.id === cards[at].id)!.evolved = undefined;
  openWaiting(world);
  expect(others(world.offers, at)).toStrictEqual(others(cards, at));
  expect(world.offers[at].name).not.toBe(cards[at].name);
  expect(world.offers[at]).toMatchObject({ id: cards[at].id, rarity: cards[at].rarity });
});

/** A closed choice of Mythics. */
function mythics(): { world: World; cards: Offer[] } {
  const world = createWorld("kept");
  world.queue.hold = true;
  world.player.level = MYTHIC_LEVELS[0];
  world.pendingLevels = 1;
  return { world, cards: shelve(world) };
}

test("a Mythic a shrine gave away is replaced in the kept choice", () => {
  const { world, cards } = mythics();
  world.mythics.push(cards[1].id as World["mythics"][number]);
  openWaiting(world);
  expect(world.offers).toHaveLength(cards.length);
  expect(world.offers.map((c) => c.id)).not.toContain(cards[1].id);
  expect([world.offers[0], world.offers[2]]).toStrictEqual([cards[0], cards[2]]);
});

test("with the Mythic slots filled meanwhile, the usual cards are dealt instead", () => {
  const { world } = mythics();
  world.mythics = ["chain", "conductor", "phoenix", "twin"];
  openWaiting(world);
  expect(world.offers.map((c) => c.kind)).not.toContain("mythic");
  chooseUpgrade(world, 0);
  expect(waitingCount(world)).toBe(0);
  expect(world.status).toBe("playing");
});

test("a weapon readied by a cache keeps its free mod when a kept mod is picked for another", () => {
  const world = createWorld("kept");
  world.queue.hold = true;
  world.weapons.push({ id: "orbit", level: 2, boost: 1, timer: 0 }, { id: "mines", level: 1, boost: 1, timer: 0 });
  world.pendingMods = 1;
  const cards = shelve(world);
  const other = cards.findIndex((c) => c.weapon !== "orbit");
  world.readyMods.push("orbit");
  world.pendingMods++;
  openWaiting(world);
  expect(world.offers).toStrictEqual(cards);
  chooseUpgrade(world, other);
  expect(world.readyMods).toStrictEqual(["orbit"]);
  expect(world.offers.every((c) => c.weapon === "orbit")).toBe(true);
});
