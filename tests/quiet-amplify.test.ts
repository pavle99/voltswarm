import { expect, test } from "vitest";

import { amplifyBonus } from "../src/sim/upgrades/amplify.ts";
import { chooseUpgrade, openLevelUp, openPending, toggleLock } from "../src/sim/upgrades/upgrades.ts";
import { finished } from "./build-world.ts";

test("a level with nothing to choose amplifies without stopping", () => {
  const w = finished();
  w.damageBy = { arc: 10, orbit: 900, pulse: 40 };
  openPending(w);
  expect(w.status).toBe("playing");
  expect(w.pendingLevels).toBe(0);
  expect(Object.keys(w.amplified)).toStrictEqual(["orbit"]);
  expect(w.weapons[1].boost).toBeCloseTo(1 + w.amplified.orbit!);
  expect([w.weapons[0].boost, w.weapons[2].boost]).toStrictEqual([1, 1]);
});

test("every waiting level is taken at once, and all of it is counted", () => {
  const w = finished();
  w.player.level = 45;
  w.pendingLevels = 2;
  openPending(w);
  expect(w.pendingLevels).toBe(0);
  expect(w.amplified.arc).toBeCloseTo(w.weapons[0].boost - 1);
  expect(w.amplified.arc).toBeGreaterThanOrEqual(2 * amplifyBonus("common") - 1e-9);
});

test("a banished weapon is passed over", () => {
  const w = finished();
  w.damageBy = { arc: 900, orbit: 10 };
  w.banished.add("arc");
  openPending(w);
  expect(Object.keys(w.amplified)).toStrictEqual(["orbit"]);
});

test("one real upgrade left still opens the screen", () => {
  const w = finished();
  w.passives.overcharge = 4;
  openPending(w);
  expect(w.status).toBe("levelup");
  expect(w.offers.some((o) => o.id === "overcharge")).toBe(true);
});

test("a level of Mythics still opens, and the levels around it go by", () => {
  const w = finished();
  w.player.level = 25;
  w.pendingLevels = 3;
  openPending(w);
  expect(w.offers[0].kind).toBe("mythic");
  expect(w.pendingLevels).toBe(2);
  chooseUpgrade(w, 0);
  expect(w.status).toBe("playing");
  expect(w.pendingLevels).toBe(0);
});

test("when even Amplify runs out the Repair card still opens", () => {
  const w = finished();
  for (const { id } of w.weapons) w.banished.add(id);
  openPending(w);
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["heal"]);
});

test("a locked Amplify card is what the next quiet level gives", () => {
  const w = finished();
  openLevelUp(w);
  toggleLock(w, 1);
  const kept = w.offers[1];
  w.pendingLevels = 2;
  chooseUpgrade(w, 0);
  expect(w.status).toBe("playing");
  expect(w.offers).toStrictEqual([]);
  const bonus = w.weapons.find((x) => x.id === kept.id)!.boost - 1;
  expect(bonus).toBeGreaterThanOrEqual(amplifyBonus(kept.rarity) - 1e-9);
});
