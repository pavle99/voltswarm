import { expect, test } from "vitest";

import { keepGoing } from "../src/sim/meta/endless.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { isModLevel } from "../src/sim/mods/choice.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { computeStats } from "../src/sim/stats.ts";
import type { ModifierId, World } from "../src/sim/types.ts";
import { BOON_IDS, BOON_INFO, type BoonId } from "../src/sim/upgrades/boon-info.ts";
import { boonOffers, choosingBoon } from "../src/sim/upgrades/boon-offer.ts";
import {
  banishOffer,
  chooseUpgrade,
  openLevelUp,
  openPending,
  rerollOffers,
  toggleLock,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";
import { finished } from "./build-world.ts";

/** The sort of each card: the role of a stat, or amplify. */
const sorts = (w: World) => w.offers.map((o) => (o.kind === "boon" ? "stat" : o.kind));
/** At least one Amplify and one stat, weapons first, and no card twice. */
function expectMix(w: World): void {
  expect(["amplify stat stat", "amplify amplify stat"]).toContain(sorts(w).join(" "));
  expect(new Set(w.offers.map((o) => o.id)).size).toBe(3);
}

/** A maxed run that went on after its win. Levels 65 and 71 are the next to owe a mod. */
function endless(seed = "boons", modifiers: readonly ModifierId[] = []): World {
  const w = finished(seed);
  if (modifiers.length > 0) {
    const plain = createWorld(seed, modifiers);
    Object.assign(w, { rules: plain.rules, modifiers: plain.modifiers });
  }
  w.pendingLevels = 0;
  w.mythics = ["chain", "conductor", "halo"];
  w.status = "won";
  expect(keepGoing(w)).toBe(true);
  w.player.level = 60;
  return w;
}

/** Gains a level and opens what it brings. True if that was the choice. */
function levelUp(w: World): boolean {
  w.player.level++;
  w.pendingLevels++;
  openPending(w);
  return choosingBoon(w);
}

/** Levels up until the choice is on the table. */
function untilChoice(w: World): World {
  while (!levelUp(w));
  return w;
}

const pickBoon = (w: World, id: BoonId): void => {
  w.offers = [{ ...w.offers[2], id, level: (w.boons.taken[id] ?? 0) + 1 }];
  chooseUpgrade(w, 0);
};

/** Every mod taken, so no level owes one. */
function fullMods(w: World): World {
  for (const weapon of w.weapons) weapon.mods = ["echo", "chill"];
  return w;
}

test("every third automatic Amplify is a choice instead, of weapons and stats", () => {
  const w = fullMods(endless());
  for (let i = 0; i < 3; i++) {
    expect([levelUp(w), levelUp(w), levelUp(w)]).toStrictEqual([false, false, true]);
    expectMix(w);
    chooseUpgrade(w, i);
    expect([w.status, w.pendingLevels]).toStrictEqual(["playing", 0]);
  }
});

test("several levels at once give the same", () => {
  const w = fullMods(endless());
  w.player.level += 7;
  w.pendingLevels = 7;
  openPending(w);
  expect([choosingBoon(w), w.pendingLevels]).toStrictEqual([true, 5]);
  chooseUpgrade(w, 0);
  expect([choosingBoon(w), w.pendingLevels]).toStrictEqual([true, 2]);
  chooseUpgrade(w, 0);
  expect([w.status, w.pendingLevels, w.boons.quiet]).toStrictEqual(["playing", 0, 1]);
});

test("the choice comes before the boss too, and waits when level-ups are opened by the player", () => {
  const w = fullMods(finished());
  w.pendingLevels = 0;
  w.player.level = 45;
  expect([levelUp(w), levelUp(w), levelUp(w)]).toStrictEqual([false, false, true]);
  chooseUpgrade(w, 0);
  w.queue.hold = true;
  expect([levelUp(w), levelUp(w), levelUp(w)]).toStrictEqual([false, false, false]);
  expect([w.status, w.queue.banked, w.pendingLevels]).toStrictEqual(["playing", 1, 0]);
});

test("an Amplify card counts twice before the boss and four times in endless", () => {
  expect(boonOffers(finished())[0].times).toBe(2);
  expect(boonOffers(endless())[0].times).toBe(4);
});

test("both mixes come up, and Reticle with no limit", () => {
  const w = endless();
  const seen = new Set<string>();
  w.boons.taken.reticle = 30;
  for (let i = 0; i < 60; i++) {
    w.offers = boonOffers(w);
    expectMix(w);
    seen.add(sorts(w).join(" "));
  }
  expect(seen.size).toBe(2);
  const reticle = Array.from({ length: 60 }, () => boonOffers(w))
    .flat()
    .find((o) => o.id === "reticle")!;
  expect([reticle.level, reticle.maxLevel]).toStrictEqual([31, 0]);
  w.boons.taken.reticle = 0;
  const before = computeStats(w).critChance;
  w.boons.taken.reticle = 12;
  expect(computeStats(w).critChance).toBeCloseTo(before + 1.2);
});

/** One level, with the mod it may owe, and what it brought. */
function whatLevelBrings(w: World): string {
  if (isModLevel(w.player.level + 1)) w.pendingMods++;
  levelUp(w);
  const brought = w.status === "playing" ? "quiet" : w.offers[0].kind === "mod" ? "mod" : "choice";
  chooseUpgrade(w, 0);
  // Never a second screen for the same level.
  expect([w.status, w.pendingLevels]).toStrictEqual(["playing", 0]);
  return brought;
}

test("a level that opened a mod choice does not count, and brings no second screen", () => {
  const w = endless();
  const brought = Array.from({ length: 12 }, () => whatLevelBrings(w));
  // Levels 65 and 71 owe a mod.
  expect(brought.join(" ")).toBe("quiet quiet choice quiet mod quiet choice quiet quiet choice mod quiet");
  expect(w.boons.modLevels).toBe(0);
});

test("a choice that is due waits when its level opens a mod choice", () => {
  const w = endless();
  w.boons.quiet = 2;
  w.player.level = 64;
  expect([whatLevelBrings(w), whatLevelBrings(w)]).toStrictEqual(["mod", "choice"]);
});

test("an Amplify card is Epic or better, for a weapon that is owned and not banished", () => {
  const w = endless();
  w.banished.add("arc");
  for (let i = 0; i < 60; i++) {
    const [card] = boonOffers(w);
    expect(card.kind).toBe("amplify");
    expect(["epic", "legendary"]).toContain(card.rarity);
    expect(["orbit", "pulse"]).toContain(card.id);
  }
  for (const { id } of w.weapons) w.banished.add(id);
  expect(boonOffers(w).map((o) => o.kind)).toStrictEqual(["boon", "boon", "boon"]);
});

test("an Amplify card gives what it says, once", () => {
  const w = untilChoice(fullMods(endless()));
  const [card] = w.offers;
  const weapon = w.weapons.find((x) => x.id === card.id)!;
  const before = weapon.boost;
  chooseUpgrade(w, 0);
  expect(card.description).toContain(`+${Math.round((weapon.boost - before) * 100)}%`);
});

test("reroll deals another mix; lock and banish do nothing", () => {
  const w = untilChoice(fullMods(endless()));
  const before = w.offers;
  const ids = before.map((o) => o.id);
  Object.assign(w, { rerolls: 1, banishes: 3, locks: 3 });
  for (let i = 0; i < 3; i++) {
    toggleLock(w, i);
    banishOffer(w, i);
  }
  expect([w.offers, w.banishes, w.locks]).toStrictEqual([before, 3, 3]);
  rerollOffers(w);
  expect(w.rerolls).toBe(0);
  // The screen only sees that the cards changed if the array is another one.
  expect(w.offers).not.toBe(before);
  expectMix(w);
  // Three weapons and six stats, so a second deal can show nothing from the first but a weapon again.
  expect(w.offers.filter((o) => o.kind === "boon" && ids.includes(o.id))).toStrictEqual([]);
});

test("a locked card waits behind the choice and is still there after it", () => {
  const w = fullMods(endless());
  w.pendingLevels = 1;
  openLevelUp(w);
  toggleLock(w, 1);
  const kept = w.offers[1];
  w.boons.quiet = 2;
  // The level after this one is due to be the choice.
  w.pendingLevels = 2;
  chooseUpgrade(w, 0);
  expect(choosingBoon(w)).toBe(true);
  expect(w.offers).not.toContainEqual(expect.objectContaining({ locked: "held" }));
  chooseUpgrade(w, 1);
  expect(w.status).toBe("playing");
  expect(w.offers).toMatchObject([{ id: kept.id, rarity: kept.rarity, locked: "held" }]);
});

test("Bulkhead raises max HP and repairs, but under Famine it doesn't repair", () => {
  for (const famine of [false, true]) {
    const w = untilChoice(fullMods(endless("hull", famine ? ["famine"] : [])));
    w.player.hp = 10;
    const { maxHp } = w.player;
    const bulkhead = Array.from({ length: 40 }, () => boonOffers(w))
      .flat()
      .find((o) => o.id === "bulkhead")!;
    expect(bulkhead.description.includes("and repair")).toBe(!famine);
    pickBoon(w, "bulkhead");
    expect(w.player.maxHp).toBeGreaterThan(maxHp);
    expect(w.player.hp).toBe(famine ? 10 : 10 + w.player.maxHp - maxHp);
  }
});

test("each of the others does what it is for", () => {
  const w = untilChoice(fullMods(endless()));
  const plain = { ...w.stats };
  w.boons.taken = { dampers: 2, boosters: 1, coolant: 1, tractor: 1 };
  w.stats = computeStats(w);
  expect(w.stats.moveSpeed).toBeGreaterThan(plain.moveSpeed);
  expect(w.stats.cooldownMul).toBeLessThan(plain.cooldownMul);
  expect(w.stats.pickupRadius).toBeGreaterThan(plain.pickupRadius);
  Object.assign(w.player, { hp: 500, invuln: 0 });
  w.status = "playing";
  hurtPlayer(w, 100);
  expect(w.player.hp).toBeGreaterThan(400);
});

test("nothing is offered past its limit, and with the rest at theirs Reticle is left", () => {
  const w = untilChoice(fullMods(endless()));
  for (const id of BOON_IDS) if (id !== "reticle") w.boons.taken[id] = BOON_INFO[id].max;
  w.offers = boonOffers(w);
  expect(w.offers.map((o) => (o.kind === "boon" ? o.id : o.kind))).toStrictEqual(["amplify", "amplify", "reticle"]);
  // Still the same screen, so a reroll deals the same sort of card.
  w.rerolls = 1;
  rerollOffers(w);
  expect(w.offers.map((o) => o.times)).toStrictEqual([4, 4, undefined]);
  // Hits still land and the ship can still be steered.
  w.stats = computeStats(w);
  expect(w.stats.moveSpeed).toBeLessThan(400);
  Object.assign(w.player, { hp: 500, invuln: 0 });
  w.status = "playing";
  hurtPlayer(w, 100);
  expect(w.player.hp).toBeLessThan(450);
});

test("a run saved in the middle of the choice goes on the same way", () => {
  const w = untilChoice(fullMods(endless()));
  pickBoon(w, "dampers");
  untilChoice(w);
  const back = restoreRun(serializeRun(w))!;
  expect(back.boons).toStrictEqual(w.boons);
  expect(back.offers).toStrictEqual(w.offers);
  expect(back.stats).toStrictEqual(w.stats);
  back.rerolls = 1;
  w.rerolls = 1;
  rerollOffers(back);
  rerollOffers(w);
  expect(back.offers).toStrictEqual(w.offers);
});

test("a save from before the choice existed loads, and gets it", () => {
  const w = fullMods(endless());
  const saved = JSON.parse(serializeRun(w)) as { plain: Record<string, unknown>; rng: number[] };
  delete saved.plain.boons;
  delete saved.plain.amplified;
  saved.plain.quiet = null;
  saved.rng.pop();
  const back = restoreRun(JSON.stringify(saved))!;
  expect(back.boons.taken).toStrictEqual({});
  untilChoice(back);
  expect(back.offers).toHaveLength(3);
});
