import { expect, test } from "vitest";

import { BOSS_SECONDS } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import {
  defaultLoadout,
  emptyProfile,
  loadoutFor,
  parseProfile,
  settleRun,
  UPGRADE_IDS,
  UPGRADES,
} from "../src/sim/meta/meta.ts";
import { rulesFor } from "../src/sim/meta/modifiers.ts";
import { applyThreat, lateThreat, MAX_THREAT, ruleNow } from "../src/sim/meta/threat.ts";
import { LATE_FROM } from "../src/sim/scaling.ts";
import { createWorld } from "../src/sim/world.ts";
import { openedThreat, pickedThreat, runLabel } from "../src/ui/threat.ts";

test("each level adds to the ones below", () => {
  const rules = rulesFor([]);
  applyThreat(rules, MAX_THREAT);
  expect(rules.enemyHp).toBeCloseTo(1.1 * 1.1);
  expect(rules.spawnRate).toBeCloseTo(1.1);
  expect(rules.bossHp).toBeCloseTo(1.6);
});

const GROWING = ["enemyHp", "enemySpeed", "enemyDamage", "spawnRate"] as const;

/** A world at a threat level and a time. */
function at(threat: number, time: number) {
  const w = createWorld("late", [], { ...defaultLoadout(), threat });
  w.time = time;
  return w;
}

test("a level's late part starts at 4:00, grows until the boss, and level 0 has none", () => {
  for (const rule of GROWING) {
    expect(lateThreat(rule, MAX_THREAT, LATE_FROM)).toBe(1);
    const middle = lateThreat(rule, MAX_THREAT, (LATE_FROM + BOSS_SECONDS) / 2);
    expect(middle).toBeGreaterThan(1);
    expect(lateThreat(rule, MAX_THREAT, BOSS_SECONDS)).toBeGreaterThan(middle);
    expect(lateThreat(rule, 0, BOSS_SECONDS)).toBe(1);
  }
});

test("every level makes the end of a run harder than the one below, in some way and never easier", () => {
  for (let level = 1; level <= MAX_THREAT; level++) {
    const below = at(level - 1, BOSS_SECONDS);
    const here = at(level, BOSS_SECONDS);
    const steps = GROWING.map((rule) => ruleNow(here, rule) / ruleNow(below, rule));
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...steps)).toBeGreaterThan(1.1);
  }
});

test("Overrun makes the late swarm bigger and harder-hitting, with little more late health and no more speed", () => {
  const added = (rule: (typeof GROWING)[number]) =>
    lateThreat(rule, 5, BOSS_SECONDS) / lateThreat(rule, 4, BOSS_SECONDS);
  expect(added("spawnRate")).toBeCloseTo(1.2);
  expect(added("enemyDamage")).toBeCloseTo(1.15);
  expect(added("enemyHp")).toBeCloseTo(1.05);
  expect(added("enemySpeed")).toBe(1);
});

test("late enemies carry the threat level, and drifters still can't outrun the ship", () => {
  const plain = addEnemy(at(0, BOSS_SECONDS), "drifter", 500, 0)!;
  const w = at(MAX_THREAT, BOSS_SECONDS);
  const hard = addEnemy(w, "drifter", 500, 0)!;
  expect(hard.maxHp / plain.maxHp).toBeCloseTo(ruleNow(w, "enemyHp"));
  expect(hard.damage / plain.damage).toBeCloseTo(ruleNow(w, "enemyDamage"));
  expect(hard.speed).toBeGreaterThan(plain.speed);
  expect(hard.speed).toBeLessThan(w.stats.moveSpeed);
});

test("at the top level a late dart can't destroy a fully upgraded Spark in one hit", () => {
  const loadout = { ...defaultLoadout(), threat: MAX_THREAT };
  for (const id of UPGRADE_IDS) loadout.ranks[id] = UPGRADES[id].max;
  const w = createWorld("one-hit", [], loadout);
  w.time = BOSS_SECONDS;
  expect(addEnemy(w, "dart", 500, 0)!.damage).toBeLessThan(w.player.maxHp);
});

test("winning opens the next level of that stage", () => {
  const world = createWorld("threat", [], loadoutFor(emptyProfile()));
  world.status = "won";
  const { profile, unlocked } = settleRun(emptyProfile(), world);
  expect(profile.threats).toStrictEqual({ grid: 1, rift: 0, foundry: 0 });
  expect(unlocked).toContain("rift");
});

test("a level that is not open is not used", () => {
  const profile = parseProfile({ threat: 4, stage: "rift" });
  expect([profile.stage, profile.threat]).toStrictEqual(["grid", 0]);
  expect(parseProfile({ records: { wins: 2 } }).threats.grid).toBe(1);
});

test("the screens hold the pick to what the stage has open", () => {
  const profile = { ...emptyProfile(), threat: 3, threats: { grid: 4, rift: 1, foundry: 0 } };
  expect(pickedThreat(profile)).toBe(3);
  expect(pickedThreat({ ...profile, stage: "rift" })).toBe(1);
});

test("only a level opened by this run is announced", () => {
  const before = { grid: 2, rift: 0, foundry: 0 };
  expect(openedThreat(before, { grid: 3, rift: 0, foundry: 0 }, "grid")).toBe(3);
  expect(openedThreat(before, before, "grid")).toBe(0);
});

test("a run is named by its stage, and its level above 0", () => {
  expect(runLabel("grid", 0)).toBe("The Grid");
  expect(runLabel("rift", 2)).toBe("The Rift · Threat 2");
});
