import { describe, expect, it, test } from "vitest";

import { type AchievementId, ACHIEVEMENT_IDS, ACHIEVEMENTS, openMods } from "../src/sim/meta/achievements.ts";
import { creditProfile } from "../src/sim/meta/credit.ts";
import { keepGoing, settleEndless } from "../src/sim/meta/endless.ts";
import { emptyMastery } from "../src/sim/meta/mastery.ts";
import {
  defaultLoadout,
  emptyProfile,
  type Loadout,
  loadoutFor,
  parseProfile,
  type Profile,
  settleRun,
} from "../src/sim/meta/meta.ts";
import { MODIFIER_IDS, scoreMultiplier } from "../src/sim/meta/modifiers.ts";
import { START_WEAPONS } from "../src/sim/meta/start-weapons.ts";
import { MAX_THREAT } from "../src/sim/meta/threat.ts";
import { SHARED_MOD_IDS } from "../src/sim/mods/info.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

function run(loadout: Partial<Loadout> = {}, change: (w: World) => void = () => {}): World {
  const w = createWorld("goals", [], { ...defaultLoadout(), ...loadout });
  w.time = 560;
  w.status = "won";
  change(w);
  return w;
}

const earns = (w: World, p: Profile = emptyProfile()): AchievementId[] => settleRun(p, w).achieved;

const lost = (w: World): void => void (w.status = "lost");

const ranked = { ...defaultLoadout().ranks, hull: 1 };

/** For each new goal of a normal run: a run that earns it, and runs that come close. */
const CASES: [AchievementId, World, World[]][] = [
  ["sidearm", run({ weapon: "orbit" }), [run(), run({ weapon: "orbit" }, lost)]],
  ["rift", run({ stage: "rift" }), [run(), run({ stage: "rift" }, lost)]],
  ["foundry", run({ stage: "foundry" }), [run({ stage: "rift" }), run({ stage: "foundry" }, lost)]],
  ["threat1", run({ threat: 1 }), [run(), run({ threat: 1 }, lost)]],
  ["threat3", run({ threat: 3 }), [run({ threat: 2 }), run({ threat: 3 }, lost)]],
  ["threat5", run({ threat: 5 }), [run({ threat: 4 }), run({ threat: 5 }, lost)]],
  ["threat7", run({ threat: 7 }), [run({ threat: 6 }), run({ threat: 7 }, lost)]],
  ["threat10", run({ threat: 10 }), [run({ threat: 9 }), run({ threat: 10 }, lost)]],
  ["stock", run(), [run({ ranks: ranked }), run({}, lost)]],
  ["quick", run({}, (w) => (w.time = 565)), [run({}, (w) => (w.time = 566)), run({}, lost)]],
  ["raw", run(), [run({}, (w) => (w.weapons[0].evolved = "nova")), run({}, lost)]],
  [
    "phoenix",
    run({}, (w) => (w.mythics = ["phoenix"])),
    [run({}, (w) => (w.phoenixSpent = true)), run({}, (w) => (lost(w), (w.mythics = ["phoenix"])))],
  ],
];

it.each(CASES)("%s is earned by the run it describes and no other", (id, yes, no) => {
  expect(earns(yes)).toContain(id);
  for (const w of no) expect(earns(w)).not.toContain(id);
});

test("the armory takes a win with every starting weapon, remembered between runs", () => {
  let p = emptyProfile();
  for (const weapon of START_WEAPONS.slice(0, -1)) {
    p = settleRun(p, run({ weapon })).profile;
    p = settleRun(p, run({ weapon })).profile;
  }
  p = settleRun(p, run({ weapon: "harpoon" }, lost)).profile;
  expect(p.weaponWins).toStrictEqual(START_WEAPONS.slice(0, -1));
  expect(p.achievements).not.toContain("armory");
  expect(ACHIEVEMENTS.armory.progress?.(p)).toStrictEqual({ value: 7, goal: 8, unit: "weapons" });
  const last = settleRun(parseProfile(JSON.parse(JSON.stringify(p))), run({ weapon: "harpoon" }));
  expect(last.achieved).toContain("armory");
});

test("an armory earned with seven weapons stays earned and is not paid again", () => {
  const seven = START_WEAPONS.filter((id) => id !== "lance");
  const old = parseProfile({ ...emptyProfile(), achievements: ["armory"], weaponWins: seven });
  expect(old.achievements).toContain("armory");
  expect(settleRun(old, run({ weapon: "lance" })).achieved).not.toContain("armory");
});

/** A run that won, was paid, and went on for this long with this many bosses destroyed. */
function endlessRun(seconds: number, bosses: number): { paid: Profile; world: World } {
  const world = run();
  const paid = settleRun(emptyProfile(), world).profile;
  keepGoing(world);
  world.time += seconds;
  world.endless!.bosses = bosses;
  world.status = "lost";
  return { paid, world };
}

describe("endless goals", () => {
  it.each<[number, number, AchievementId[]]>([
    [479, 2, []],
    [480, 2, ["overtime"]],
    [200, 3, ["encore"]],
    [600, 4, ["overtime", "encore"]],
  ])("%i seconds and %i bosses earn %j", (seconds, bosses, expected) => {
    const { paid, world } = endlessRun(seconds, bosses);
    expect(settleEndless(paid, world).achieved).toStrictEqual(expected);
  });

  it("pays them once, on top of the score and without counting the win again", () => {
    const { paid, world } = endlessRun(600, 4);
    const bare = settleEndless({ ...paid, achievements: [...paid.achievements, "overtime", "encore"] }, world);
    const first = settleEndless(paid, world);
    expect(first.earned).toBe(bare.earned + ACHIEVEMENTS.overtime.reward + ACHIEVEMENTS.encore.reward);
    expect(first.profile.charge).toBe(paid.charge + first.earned);
    expect(first.profile.records.wins).toBe(1);
    expect(first.profile.records.runs).toBe(1);
    const second = settleEndless(first.profile, world);
    expect(second.achieved).toStrictEqual([]);
    expect(second.earned).toBe(bare.earned);
  });

  it("are not earned by debug runs, nor by the win itself", () => {
    const { paid, world } = endlessRun(600, 4);
    world.cheated = true;
    expect(settleEndless(paid, world).achieved).toStrictEqual([]);
    expect(earns(run({}, (w) => (w.time = 2000)))).not.toContain("overtime");
  });
});

/** Written by settleRun and settleEndless as they were before these goals: four wins, one of them played on. */
const FROM_BEFORE =
  '{"version":1,"charge":893,"ranks":{"hull":1,"coils":0,"drive":0,"collector":0,"optics":0,"luck":0,"reroll":0,"banish":0,"lock":0,"reflex":0},"unlocked":["wisp","bastion","rift","lance","foundry","orbit","matriarch"],"records":{"runs":5,"wins":4,"bestScore":182280,"fastestBoss":20,"topMultiplier":2.1,"longestEndless":400},"ship":"wisp","weapon":"orbit","boss":"core","achievements":["static","clearance","veteran","cache","hunter","breaker","featherweight","uphill"],"stage":"rift","threat":1,"threats":{"grid":3,"rift":1,"foundry":0},"daily":{"day":"","score":0}}';

test("a profile saved before the new goals loads with nothing lost", () => {
  const saved = JSON.parse(FROM_BEFORE) as object;
  const loaded = parseProfile(saved);
  const { credited, weaponWins, mastery, bounties, ...rest } = loaded;
  expect(bounties).toStrictEqual({});
  expect(mastery).toStrictEqual(emptyMastery());
  expect(credited).toStrictEqual([]);
  expect(weaponWins).toStrictEqual([]);
  expect(new Set(rest.achievements)).toStrictEqual(new Set((saved as Profile).achievements));
  expect(new Set(rest.unlocked)).toStrictEqual(new Set((saved as Profile).unlocked));
  const { records } = saved as Profile;
  expect({ ...rest, achievements: [], unlocked: [] }).toStrictEqual({
    ...saved,
    ranks: { ...(saved as Profile).ranks, shrine: 0, nanites: 0 },
    records: { ...records, oldMultiplier: records.topMultiplier },
    achievements: [],
    unlocked: [],
  });
});

describe("credit for what is already done", () => {
  it("pays what the profile proves, once, and keeps the mark through a save", () => {
    const old = parseProfile(JSON.parse(FROM_BEFORE));
    const first = creditProfile(old);
    expect(first.achieved).toStrictEqual(["rift", "threat1", "quick"]);
    expect(first.earned).toBe(130);
    expect(first.profile.charge).toBe(old.charge + 130);
    const again = creditProfile(parseProfile(JSON.parse(JSON.stringify(first.profile))));
    expect(again).toMatchObject({ achieved: [], earned: 0 });
    expect(again.profile.credited).toStrictEqual(first.achieved);
    expect(again.profile.charge).toBe(first.profile.charge);
  });

  it("guesses nothing for a new player", () => {
    expect(creditProfile(emptyProfile()).achieved).toStrictEqual([]);
  });

  const withRecords = (records: Partial<Profile["records"]>, more: Partial<Profile> = {}): AchievementId[] => {
    const p = emptyProfile();
    return creditProfile({ ...p, ...more, records: { ...p.records, ...records } }).achieved;
  };

  it("takes a threat level from the level it opened", () => {
    const threats = (grid: number) => ({ threats: { grid, rift: 0, foundry: 0 } });
    expect(withRecords({}, threats(1))).toStrictEqual([]);
    expect(withRecords({}, threats(2))).toStrictEqual(["threat1"]);
    expect(withRecords({}, threats(4))).toStrictEqual(["threat1", "threat3"]);
    // The last level opens nothing further, so this only proves a win at the one below.
    expect(withRecords({}, threats(MAX_THREAT))).toStrictEqual(["threat1", "threat3", "threat5", "threat7"]);
  });

  it("takes threat and modifiers from an old multiplier nothing else reaches", () => {
    // All six modifiers added 1.55 to the multiplier, and each of the five levels 0.25.
    const all = 3.8;
    expect(withRecords({ oldMultiplier: all })).toStrictEqual(["uphill", "threat1", "threat3", "threat5", "overload6"]);
    // Every modifier without a threat level proves no level.
    expect(withRecords({ oldMultiplier: 2.55 })).toStrictEqual([]);
    expect(withRecords({ oldMultiplier: 2.85 })).not.toContain("uphill");
    // Five modifiers at Threat 5 prove neither all six nor less than they were.
    expect(withRecords({ oldMultiplier: 3.6 })).not.toContain("overload6");
    expect(withRecords({ oldMultiplier: 3.55 })).not.toContain("threat5");
    // What a win pays now proves nothing about the past.
    expect(withRecords({ topMultiplier: scoreMultiplier(MODIFIER_IDS, MAX_THREAT) })).toStrictEqual([]);
  });

  it("takes the boss speed from the fastest kill and overtime from the longest endless", () => {
    expect(withRecords({ fastestBoss: 26 })).toStrictEqual([]);
    expect(withRecords({ fastestBoss: 25 })).toStrictEqual(["quick"]);
    expect(withRecords({ longestEndless: 479 })).toStrictEqual([]);
    expect(withRecords({ longestEndless: 480 })).toStrictEqual(["overtime"]);
  });

  it("takes the stages from the levels and unlocks a win there left", () => {
    expect(withRecords({}, { unlocked: ["foundry"] })).toStrictEqual(["rift"]);
    expect(withRecords({}, { threats: { grid: 0, rift: 0, foundry: 1 } })).toStrictEqual(["foundry"]);
  });
});

test("a goal opens its weapon mod for later runs, and the others start open", () => {
  const p = emptyProfile();
  const locked = SHARED_MOD_IDS.filter((mod) => !openMods(p).includes(mod));
  expect(locked).toStrictEqual(["echo", "overload", "fracture", "chill"]);
  // Two for each of three weapons, so a new player never runs out of them.
  expect(openMods(p).length).toBeGreaterThanOrEqual(6);
  expect(loadoutFor(p).mods).toStrictEqual(openMods(p));
  p.achievements = ["breaker"];
  expect(openMods(p)).not.toContain("fracture");
  p.achievements = ["rift"];
  expect(loadoutFor(p).mods).toContain("fracture");
  p.achievements = [...ACHIEVEMENT_IDS];
  expect(openMods(p)).toStrictEqual(SHARED_MOD_IDS);
});

test("winning on the Rift opens Fracture for the next run", () => {
  const { profile } = settleRun(emptyProfile(), run({ stage: "rift" }));
  expect(loadoutFor(profile).mods).toContain("fracture");
});

test("every goal has a line of its own and a reward", () => {
  const lines = ACHIEVEMENT_IDS.map((id) => ACHIEVEMENTS[id].description);
  expect(new Set(lines).size).toBe(ACHIEVEMENT_IDS.length);
  for (const id of ACHIEVEMENT_IDS) expect(ACHIEVEMENTS[id].reward).toBeGreaterThan(0);
});
