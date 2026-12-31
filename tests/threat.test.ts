import { expect, test } from "vitest";

import { BOSS_SECONDS } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { creditProfile } from "../src/sim/meta/credit.ts";
import {
  defaultLoadout,
  canUseStage,
  emptyProfile,
  loadoutFor,
  openThreat,
  parseProfile,
  settleRun,
  STAGE_IDS,
  type Profile,
  UPGRADE_IDS,
  UPGRADES,
} from "../src/sim/meta/meta.ts";
import { rulesFor } from "../src/sim/meta/modifiers.ts";
import { applyThreat, lateThreat, MAX_THREAT, ruleNow } from "../src/sim/meta/threat.ts";
import { LATE_FROM } from "../src/sim/scaling.ts";
import { createWorld } from "../src/sim/world.ts";
import { pickedThreat, runLabel, threatNews } from "../src/ui/threat.ts";

test("each level adds to the ones below", () => {
  const rules = rulesFor([]);
  applyThreat(rules, MAX_THREAT);
  expect(rules.enemyHp).toBeCloseTo(1.1 * 1.1 * 1.2);
  expect(rules.spawnRate).toBeCloseTo(1.1 * 1.2);
  expect(rules.bossHp).toBeCloseTo(1.6);
  expect(rules.enemySpeed).toBeCloseTo(1.05 * 1.1);
  expect(rules.enemyDamage).toBeCloseTo(1.15 * 1.1);
  expect(rules.pickupRate).toBe(0.5);
  expect(rules.eliteGap).toBeCloseTo(0.7 * 0.8);
  expect(rules.healDrops).toBe(false);
});

test("the levels above 5 are in force from the first second", () => {
  for (const rule of GROWING) {
    expect(lateThreat(rule, MAX_THREAT, BOSS_SECONDS)).toBe(lateThreat(rule, 5, BOSS_SECONDS));
  }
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
  for (let level = 1; level <= 5; level++) {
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
  expect(added("enemyDamage")).toBeCloseTo(1.1);
  expect(added("enemyHp")).toBeCloseTo(1.05);
  expect(added("enemySpeed")).toBe(1);
});

test("late enemies carry the threat level, and drifters still can't outrun a full Drive", () => {
  const plain = addEnemy(at(0, BOSS_SECONDS), "drifter", 500, 0)!;
  const w = at(MAX_THREAT, BOSS_SECONDS);
  const hard = addEnemy(w, "drifter", 500, 0)!;
  expect(hard.maxHp / plain.maxHp).toBeCloseTo(ruleNow(w, "enemyHp"));
  expect(hard.damage / plain.damage).toBeCloseTo(ruleNow(w, "enemyDamage"));
  expect(hard.speed).toBeGreaterThan(plain.speed);
  const driven = { ...defaultLoadout(), ranks: { ...defaultLoadout().ranks, drive: UPGRADES.drive.max } };
  expect(hard.speed).toBeLessThan(createWorld("late", [], driven).stats.moveSpeed);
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
  // A win at Threat 3 on The Grid carries level 2 to The Rift.
  expect(pickedThreat({ ...profile, stage: "rift" })).toBe(2);
});

/** A profile with every stage unlocked. */
function profileWith(threats: Partial<Profile["threats"]>, more: Partial<Profile> = {}): Profile {
  const empty = emptyProfile();
  return { ...empty, unlocked: ["rift", "foundry"], ...more, threats: { ...empty.threats, ...threats } };
}

const opens = (p: Profile) => STAGE_IDS.map((stage) => openThreat(p, stage));

test("a win opens the other stages up to one level below the level won", () => {
  // Grid, Rift, Foundry. A stored level is one above the level won.
  expect(opens(profileWith({}))).toStrictEqual([0, 0, 0]);
  expect(opens(profileWith({ grid: 1 }))).toStrictEqual([1, 0, 0]);
  expect(opens(profileWith({ grid: 2 }))).toStrictEqual([2, 0, 0]);
  expect(opens(profileWith({ grid: 3 }))).toStrictEqual([3, 1, 1]);
  expect(opens(profileWith({ grid: 3, rift: 4 }))).toStrictEqual([3, 4, 2]);
  expect(opens(profileWith({ grid: MAX_THREAT }))).toStrictEqual([10, 8, 8]);
});

test("a win at the last level opens the one below it elsewhere", () => {
  const p = profileWith({ grid: 5 }, { achievements: ["threat5"] });
  expect(opens(p)).toStrictEqual([5, 4, 4]);
  expect(loadoutFor({ ...p, stage: "rift", threat: 5 }).threat).toBe(4);
});

/** A profile as it was saved while there were five levels. */
function fromFiveLevels(p: Profile): unknown {
  const saved = JSON.parse(JSON.stringify(p)) as { records: Partial<Profile["records"]> };
  delete saved.records.oldMultiplier;
  return saved;
}

test("an old profile with a Threat 5 win gets Threat 6 where 5 was open", () => {
  const old = profileWith({ grid: 5, rift: 2 }, { achievements: ["threat5"], stage: "rift", threat: 4, charge: 50 });
  const p = parseProfile(fromFiveLevels(old));
  expect(p).toStrictEqual({ ...old, threats: { ...old.threats, grid: 6 } });
  expect(opens(p)).toStrictEqual([6, 4, 4]);
  // Saved again, it stays as it is.
  expect(parseProfile(JSON.parse(JSON.stringify(p)))).toStrictEqual(p);
  // Saved before the goals: a multiplier out of reach of any level below the fifth shows the win too.
  const records = { ...old.records, wins: 4, topMultiplier: 3.8 };
  const bare = parseProfile(fromFiveLevels({ ...old, achievements: [], records }));
  expect(opens(bare)).toStrictEqual([6, 4, 4]);
});

test("an old profile without a Threat 5 win gets no new level", () => {
  const old = profileWith({ grid: 5 }, { stage: "grid", threat: 5 });
  expect(opens(parseProfile(fromFiveLevels(old)))).toStrictEqual([5, 3, 3]);
});

test("since there are ten levels, a level opened elsewhere opens nothing more", () => {
  const p = parseProfile(profileWith({ grid: 5 }, { achievements: ["threat5"] }));
  expect(opens(p)).toStrictEqual([5, 4, 4]);
});

test("a carried level opens no stage and counts for no goal", () => {
  const p = parseProfile(profileWith({ grid: 5 }, { unlocked: [], achievements: ["threat5"] }));
  expect([p.unlocked, p.threats.rift, p.threats.foundry]).toStrictEqual([[], 0, 0]);
  expect(canUseStage(p, "rift") || canUseStage(p, "foundry")).toBe(false);
  expect(creditProfile(p).achieved).not.toContain("rift");
  expect(creditProfile(p).achieved).not.toContain("foundry");

  const world = createWorld("carried", [], loadoutFor(p));
  world.status = "lost";
  const { unlocked, achieved, profile } = settleRun(p, world);
  expect([...unlocked, ...achieved].filter((id) => id === "foundry" || id === "rift")).toStrictEqual([]);
  expect(profile.threats).toStrictEqual(p.threats);
});

test("a win at a carried level counts as a win there", () => {
  const before = profileWith({ grid: 5 }, { achievements: ["threat5"], stage: "rift", threat: 4 });
  const world = createWorld("carried-win", [], loadoutFor(before));
  world.status = "won";
  const { profile, achieved } = settleRun(before, world);
  expect(profile.threats.rift).toBe(5);
  expect(achieved).toContain("rift");
  expect(threatNews(before, profile, "rift")).toStrictEqual(["Threat 5 unlocked"]);
});

test("only the levels opened by this run are announced, here and elsewhere", () => {
  const before = profileWith({ grid: 3 });
  expect(threatNews(before, profileWith({ grid: 4 }), "grid")).toStrictEqual([
    "Threat 4 unlocked",
    "Threat 2 opened on The Rift and The Foundry",
  ]);
  expect(threatNews(before, before, "grid")).toStrictEqual([]);
  // A locked stage is not named until it unlocks, and then with what it has been carried.
  const locked = { ...before, unlocked: [] };
  expect(threatNews(locked, locked, "grid")).toStrictEqual([]);
  expect(threatNews(locked, before, "grid")).toStrictEqual(["Threat 1 opened on The Rift and The Foundry"]);
});

test("a run is named by its stage, and its level above 0", () => {
  expect(runLabel("grid", 0)).toBe("The Grid");
  expect(runLabel("rift", 2)).toBe("The Rift · Threat 2");
});
