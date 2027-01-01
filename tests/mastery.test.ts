/** Mastery's shared rules: buying ranks, what they ask for and what each one puts into a run. */
import { expect, test } from "vitest";

import { createDailyWorld } from "../src/sim/meta/daily.ts";
import {
  buyMastery,
  emptyMastery,
  fullMastery,
  MASTERY_COSTS,
  masteryNeed,
  refundMastery,
  sellMastery,
} from "../src/sim/meta/mastery.ts";
import { emptyProfile, loadoutFor, parseProfile, type Profile, refund, settleRun } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { START_WEAPONS } from "../src/sim/meta/start-weapons.ts";
import { modPairs } from "../src/sim/mods/choice.ts";
import { isSignature, SIGNATURE_MODS } from "../src/sim/mods/info.ts";
import type { WeaponId, World } from "../src/sim/types.ts";
import { EVOLUTION_PASSIVE, evolutionOffers, evolve, formsOf, PATHS, THIRD } from "../src/sim/upgrades/evolutions.ts";
import { chooseUpgrade, claimChest, openLevelUp, openPending } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

/** A run holding one weapon, maxed and ready to evolve, with that weapon at `rank`. */
function ready(weapon: WeaponId, rank: number): World {
  const loadout = { ...loadoutFor(emptyProfile()), mastery: { [weapon]: rank } };
  const w = createWorld("mastery", [], loadout);
  w.weapons = [{ id: weapon, level: 5, boost: 1, timer: 1 }];
  w.passives[EVOLUTION_PASSIVE[weapon]] = 1;
  return w;
}

/** A profile that meets every requirement. */
function earned(charge: number): Profile {
  const p = emptyProfile();
  p.charge = charge;
  p.mastery.maxed = [...START_WEAPONS];
  p.mastery.wins = Object.fromEntries(START_WEAPONS.map((id) => [id, 5]));
  return p;
}

test("ranks are bought in order, cost what they say and are left alone by an upgrade refund", () => {
  let p = earned(3000);
  for (const [i, cost] of MASTERY_COSTS.entries()) {
    const before = p.charge;
    p = buyMastery(p, "orbit")!;
    expect(p.mastery.ranks.orbit).toBe(i + 1);
    expect(before - p.charge).toBe(cost);
  }
  expect(buyMastery(p, "orbit")).toBeNull();
  expect(refund(p).mastery).toStrictEqual(p.mastery);
  expect(refund(p).charge).toBe(p.charge);
});

test("ranks are sold back latest first at the price paid, keeping what was earned", () => {
  const start = earned(2000);
  const full = [0, 1, 2].reduce((p) => buyMastery(p, "orbit")!, start);
  const two = sellMastery(full, "orbit")!;
  expect(two.mastery.ranks.orbit).toBe(2);
  expect(two.charge - full.charge).toBe(MASTERY_COSTS[2]);
  const none = sellMastery(sellMastery(two, "orbit")!, "orbit")!;
  expect(none).toStrictEqual(start);
  expect(sellMastery(none, "orbit")).toBeNull();
  expect(refundMastery(buyMastery(full, "arc")!)).toStrictEqual(start);
});

test("a rank can't be bought without the Charge or before it is earned", () => {
  expect(buyMastery(earned(MASTERY_COSTS[0] - 1), "arc")).toBeNull();
  const p = { ...emptyProfile(), charge: 10_000 };
  expect(buyMastery(p, "arc")).toBeNull();
  const first = buyMastery({ ...p, mastery: { ...emptyMastery(), maxed: ["arc"] } }, "arc")!;
  expect(buyMastery(first, "arc")).toBeNull();
  const second = buyMastery({ ...first, mastery: { ...first.mastery, wins: { arc: 1 } } }, "arc")!;
  expect(second.mastery.ranks.arc).toBe(2);
  expect(buyMastery(second, "arc")).toBeNull();
  expect(masteryNeed(second, "arc", 3)).toStrictEqual({ have: 1, need: 3 });
});

test("an unlocked start already counts as a level 5 reached, except for Arc", () => {
  const p = { ...emptyProfile(), unlocked: ["orbit", "lance-start"] as Profile["unlocked"] };
  expect(masteryNeed(p, "orbit", 1).have).toBe(1);
  expect(masteryNeed(p, "lance", 1).have).toBe(1);
  expect(masteryNeed(p, "arc", 1).have).toBe(0);
  expect(masteryNeed(p, "pulse", 1).have).toBe(0);
});

test("a finished run is counted once: levels always, evolved weapons only when won", () => {
  const w = ready("pulse", 0);
  evolve(w, "nova");
  w.status = "lost";
  const lost = settleRun(emptyProfile(), w).profile;
  expect(lost.mastery.maxed).toStrictEqual(["pulse"]);
  expect(lost.mastery.wins).toStrictEqual({});
  w.status = "won";
  const once = settleRun(lost, w).profile;
  expect(once.mastery.wins).toStrictEqual({ pulse: 1 });
  expect(settleRun(once, w).profile.mastery.wins).toStrictEqual({ pulse: 2 });
});

test("a run that used debug tools counts for nothing", () => {
  const w = ready("pulse", 0);
  w.status = "won";
  w.cheated = true;
  expect(settleRun(emptyProfile(), w).profile.mastery).toStrictEqual(emptyMastery());
});

test("an old profile has no ranks and loses nothing, and a bad one is cleaned up", () => {
  const old = JSON.parse(JSON.stringify(emptyProfile())) as Record<string, unknown>;
  delete old.mastery;
  const loaded = parseProfile({ ...old, charge: 900, weaponWins: ["arc"] });
  expect(loaded.mastery).toStrictEqual(emptyMastery());
  expect(loaded.charge).toBe(900);
  const bad = parseProfile({
    mastery: { ranks: { arc: 9, orbit: -1, bogus: 2, pulse: "3" }, maxed: ["arc", "bogus"], wins: { arc: 2.7 } },
  });
  expect(bad.mastery).toStrictEqual({ ranks: { arc: 4 }, maxed: ["arc"], wins: { arc: 2 } });
});

test("the daily run has no mastery, whatever the player owns", () => {
  const w = createDailyWorld("2026-12-27");
  expect(w.loadout.mastery).toStrictEqual({});
  for (const id of START_WEAPONS) expect(formsOf(w.loadout, id)).toStrictEqual(PATHS[id]);
});

test.each(START_WEAPONS)("%s is offered its third form only at rank 3", (weapon) => {
  expect(evolutionOffers(ready(weapon, 2)).map((o) => o.id)).toStrictEqual(PATHS[weapon]);
  expect(evolutionOffers(ready(weapon, 3)).map((o) => o.id)).toStrictEqual([...PATHS[weapon], THIRD[weapon]]);
});

test.each(START_WEAPONS)("%s is offered its signature mod only from rank 1, and no other", (weapon) => {
  const signatures = (w: World) => modPairs(w).flatMap((p) => (isSignature(p.mod) ? [p.mod] : []));
  expect(signatures(ready(weapon, 0))).toStrictEqual([]);
  expect(signatures(ready(weapon, 1))).toStrictEqual([SIGNATURE_MODS[weapon]]);
});

test("three evolution cards are all dealt, and taking one of them evolves the weapon", () => {
  const w = ready("arc", 3);
  w.pendingLevels = 1;
  openLevelUp(w);
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["evolution", "evolution", "evolution"]);
  chooseUpgrade(w, 2);
  expect(w.weapons[0].evolved).toBe("faraday");
});

test("a cache holds all three paths on top of its other upgrades, and only the picked one is taken", () => {
  const w = ready("arc", 3);
  w.pendingChests = 1;
  w.chestSizes = [2];
  openPending(w);
  expect(w.reward.filter((o) => o.kind === "evolution")).toHaveLength(3);
  expect(w.reward).toHaveLength(4);
  claimChest(w, 1);
  expect(w.weapons[0].evolved).toBe("thunderhead");
});

test("from rank 2 an evolving weapon is owed a mod of its own at once", () => {
  const w = ready("arc", 2);
  w.weapons.push({ id: "orbit", level: 1, boost: 1, timer: 1 });
  w.pendingLevels = 1;
  openLevelUp(w);
  chooseUpgrade(w, 0);
  expect(w.offers.map((o) => [o.kind, o.weapon])).toStrictEqual([
    ["mod", "arc"],
    ["mod", "arc"],
    ["mod", "arc"],
  ]);
  chooseUpgrade(w, 0);
  expect(w.pendingMods).toBe(0);
  expect(w.readyMods).toStrictEqual([]);
  expect(w.weapons[0].mods).toHaveLength(1);
  expect(w.status).toBe("playing");
});

test("below rank 2, and with no room for one, evolving owes no mod", () => {
  const low = ready("arc", 1);
  evolve(low, "stormweb");
  expect(low.pendingMods).toBe(0);
  const full = ready("arc", 2);
  full.weapons[0].mods = ["chill", "cull"];
  evolve(full, "stormweb");
  expect(full.pendingMods).toBe(0);
});

test("a saved run keeps its mastery, and one saved before mastery resumes without any", () => {
  const w = ready("arc", 3);
  expect(restoreRun(serializeRun(w))!.loadout.mastery).toStrictEqual({ arc: 3 });
  const full = createWorld("old", [], { ...loadoutFor(emptyProfile()), mastery: fullMastery() });
  const data = JSON.parse(serializeRun(full)) as {
    plain: Record<string, unknown> & { loadout: { mastery?: unknown } };
  };
  delete data.plain.loadout.mastery;
  delete data.plain.readyMods;
  delete data.plain.rigs;
  const old = restoreRun(JSON.stringify(data))!;
  expect(formsOf(old.loadout, "arc")).toStrictEqual(PATHS.arc);
  expect(old.readyMods).toStrictEqual([]);
});
