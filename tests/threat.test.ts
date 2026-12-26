import { expect, test } from "vitest";

import { emptyProfile, loadoutFor, parseProfile, settleRun } from "../src/sim/meta/meta.ts";
import { rulesFor } from "../src/sim/meta/modifiers.ts";
import { applyThreat, MAX_THREAT } from "../src/sim/meta/threat.ts";
import { createWorld } from "../src/sim/world.ts";
import { openedThreat, pickedThreat, runLabel } from "../src/ui/threat.ts";

test("each level adds to the ones below", () => {
  const rules = rulesFor([]);
  applyThreat(rules, MAX_THREAT);
  expect(rules.enemyHp).toBeCloseTo(1.25 * 1.25);
  expect(rules.spawnRate).toBeCloseTo(1.2);
  expect(rules.bossHp).toBeCloseTo(1.6);
});

test("winning opens the next level of that stage", () => {
  const world = createWorld("threat", [], loadoutFor(emptyProfile()));
  world.status = "won";
  const { profile, unlocked } = settleRun(emptyProfile(), world);
  expect(profile.threats).toStrictEqual({ grid: 1, rift: 0 });
  expect(unlocked).toContain("rift");
});

test("a level that is not open is not used", () => {
  const profile = parseProfile({ threat: 4, stage: "rift" });
  expect([profile.stage, profile.threat]).toStrictEqual(["grid", 0]);
  expect(parseProfile({ records: { wins: 2 } }).threats.grid).toBe(1);
});

test("the screens hold the pick to what the stage has open", () => {
  const profile = { ...emptyProfile(), threat: 3, threats: { grid: 4, rift: 1 } };
  expect(pickedThreat(profile)).toBe(3);
  expect(pickedThreat({ ...profile, stage: "rift" })).toBe(1);
});

test("only a level opened by this run is announced", () => {
  const before = { grid: 2, rift: 0 };
  expect(openedThreat(before, { grid: 3, rift: 0 }, "grid")).toBe(3);
  expect(openedThreat(before, before, "grid")).toBe(0);
});

test("a run is named by its stage, and its level above 0", () => {
  expect(runLabel("grid", 0)).toBe("The Grid");
  expect(runLabel("rift", 2)).toBe("The Rift · Threat 2");
});
