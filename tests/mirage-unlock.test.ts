/** Mirage opens with a win at Threat 6, also for profiles that already show one. */
import { expect, test } from "vitest";

import { defaultLoadout, emptyProfile, parseProfile, type Profile, settleRun } from "../src/sim/meta/meta.ts";
import { createWorld } from "../src/sim/world.ts";

const unlockedBy = (threat: number, status: "won" | "lost" = "won"): string[] => {
  const w = createWorld("mirage", [], { ...defaultLoadout(), threat });
  w.time = 560;
  w.status = status;
  return settleRun(emptyProfile(), w).unlocked;
};

test("a win at Threat 6 or higher unlocks it", () => {
  expect(unlockedBy(5)).not.toContain("mirage");
  expect(unlockedBy(6)).toContain("mirage");
  expect(unlockedBy(10)).toContain("mirage");
  expect(unlockedBy(8, "lost")).not.toContain("mirage");
});

const loaded = (over: Partial<Profile>): Profile => {
  const old = { ...emptyProfile(), ...over };
  old.records = { ...old.records, wins: 1, ...over.records };
  return parseProfile(old);
};

test.each(["grid", "rift", "foundry"] as const)("a profile with 7 open on %s has it on loading", (stage) => {
  const threats = { ...emptyProfile().threats, [stage]: 7 };
  expect(loaded({ threats }).unlocked).toContain("mirage");
});

test("6 open is only proof of a win at 5", () => {
  expect(loaded({ threats: { grid: 6, rift: 6, foundry: 6 } }).unlocked).not.toContain("mirage");
});

test("a goal for a higher level proves it too", () => {
  expect(loaded({ achievements: ["threat7"] }).unlocked).toContain("mirage");
});

test("once unlocked it can be picked, and loading twice adds it once", () => {
  const first = loaded({ threats: { grid: 8, rift: 0, foundry: 0 } });
  const again = parseProfile({ ...first, ship: "mirage" });
  expect(again.ship).toBe("mirage");
  expect(again.unlocked.filter((id) => id === "mirage")).toHaveLength(1);
  expect(parseProfile({ ...emptyProfile(), ship: "mirage" }).ship).toBe("spark");
});
