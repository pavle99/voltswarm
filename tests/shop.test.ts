import { expect, test } from "vitest";

import { BOSS_SECONDS, DT } from "../src/sim/constants.ts";
import { bountyDue } from "../src/sim/meta/bounty.ts";
import { creditProfile } from "../src/sim/meta/credit.ts";
import { keepGoing } from "../src/sim/meta/endless.ts";
import { recordRun } from "../src/sim/meta/history.ts";
import { MASTERY_COSTS, SLOT_RANK, THIRD_RANK } from "../src/sim/meta/mastery.ts";
import {
  buy,
  defaultLoadout,
  emptyProfile,
  type Loadout,
  parseProfile,
  type Profile,
  rankGate,
  refund,
  sell,
  settleRun,
  UPGRADE_IDS,
  UPGRADES,
  upgradeCost,
  type UpgradeId,
} from "../src/sim/meta/meta.ts";
import { runScore, winPoints } from "../src/sim/meta/modifiers.ts";
import { modPairs } from "../src/sim/mods/choice.ts";
import { updateSites } from "../src/sim/sites.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

function wonRun(loadout: Partial<Loadout> = {}): World {
  const world = createWorld("shop", [], { ...defaultLoadout(), ...loadout });
  world.status = "won";
  world.time = BOSS_SECONDS + 30;
  return world;
}

const rich = (more: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), charge: 100_000, ...more });
/** A profile whose highest win is this level: a win opens the next one. */
const wonAt = (level: number): Profile => rich({ threats: { grid: level + 1, rift: 0, foundry: 0 } });

test("the points for a win grow with the threat level, and level 0 is unchanged", () => {
  expect(winPoints(0)).toBe(20_000);
  expect(winPoints(10)).toBe(120_000);
  const world = wonRun({ threat: 5 });
  const lost = { ...world, status: "lost" as const };
  // Threat 5 multiplies by 2.25; the run's own points are 100 for the level and 5 a second.
  expect(runScore(lost)).toBe(Math.round((100 + 570 * 5) * 2.25));
  expect(runScore(world)).toBe(Math.round((100 + 570 * 5 + 70_000) * 2.25));
});

test("a first win pays the bounty for its level and every unpaid one below, once for each weapon", () => {
  const first = settleRun(emptyProfile(), wonRun({ threat: 3 }));
  expect(first.bounty).toBe(60);
  expect(first.earned).toBeGreaterThanOrEqual(60 + Math.floor(runScore(wonRun({ threat: 3 })) / 1000));
  expect(first.profile.bounties).toStrictEqual({ arc: 3 });
  expect(settleRun(first.profile, wonRun({ threat: 3 })).bounty).toBe(0);
  expect(settleRun(first.profile, wonRun({ threat: 2 })).profile.bounties).toStrictEqual({ arc: 3 });
  expect(settleRun(first.profile, wonRun({ threat: 5 })).bounty).toBe(90);
  expect(settleRun(first.profile, wonRun({ threat: 3, weapon: "pulse" })).bounty).toBe(60);
  expect(bountyDue({}, "arc", 10)).toBe(550);
});

test("level 0, losses, daily runs and debug runs have no bounty", () => {
  expect(settleRun(emptyProfile(), wonRun()).bounty).toBe(0);
  const lost = wonRun({ threat: 4 });
  lost.status = "lost";
  const daily = wonRun({ threat: 4 });
  daily.daily = "2027-01-01";
  const cheated = wonRun({ threat: 4 });
  cheated.cheated = true;
  for (const world of [lost, daily, cheated]) {
    const result = settleRun(emptyProfile(), world);
    expect(result.bounty).toBe(0);
    expect(result.profile.bounties).toStrictEqual({});
  }
});

test("wins in the match history are paid once, by the weapon they started with", () => {
  const record = (world: World) => recordRun([], world, settleRun(emptyProfile(), world), 1);
  const daily = wonRun({ threat: 9 });
  daily.daily = "2027-01-01";
  const lost = wonRun({ threat: 8 });
  lost.status = "lost";
  const history = [wonRun({ threat: 2 }), wonRun({ threat: 4, weapon: "orbit" }), daily, lost].flatMap(record);
  const credit = creditProfile(emptyProfile(), history);
  expect(credit.bounty).toBe(30 + 100);
  expect(credit.profile.bounties).toStrictEqual({ arc: 2, orbit: 4 });
  const again = creditProfile(credit.profile, history);
  expect([again.bounty, again.earned]).toStrictEqual([0, 0]);
});

test("the sixth and seventh ranks ask for a win, at about three times the price", () => {
  const cases: [UpgradeId, number, number][] = [
    ["hull", 6, 270],
    ["coils", 6, 360],
    ["luck", 6, 450],
    ["hull", 8, 315],
    ["coils", 8, 420],
    ["luck", 10, 525],
  ];
  for (const [id, level, cost] of cases) {
    const rank = level === 6 ? 5 : 6;
    expect(rankGate(id, rank)).toBe(level);
    expect(upgradeCost(id, rank)).toBe(cost);
    const ranks = { ...emptyProfile().ranks, [id]: rank };
    expect(buy({ ...wonAt(level - 1), ranks }, id)).toBeNull();
    const bought = buy({ ...wonAt(level), ranks }, id)!;
    expect(bought.ranks[id]).toBe(rank + 1);
    expect(sell(bought, id)).toStrictEqual({ ...wonAt(level), ranks });
  }
  // A win at the last level opens nothing above it, so its goal is what shows it.
  const top = rich({ achievements: ["threat10"], ranks: { ...emptyProfile().ranks, luck: 6 } });
  expect(buy(top, "luck")!.ranks.luck).toBe(UPGRADES.luck.max);
});

test("everything in the Workshop can be refunded exactly", () => {
  let p = wonAt(10);
  p.achievements = ["threat10"];
  for (const id of UPGRADE_IDS) while (buy(p, id)) p = buy(p, id)!;
  expect(UPGRADE_IDS.every((id) => p.ranks[id] === UPGRADES[id].max)).toBe(true);
  expect(refund(p).charge).toBe(100_000);
});

test("a profile saved in 0.18.1 loads with nothing lost", () => {
  const old = {
    ...emptyProfile(),
    charge: 1234,
    ranks: { hull: 5, coils: 5, drive: 5, collector: 5, optics: 5, luck: 5, reroll: 3, banish: 3, lock: 2, reflex: 3 },
    unlocked: ["wisp", "rift", "foundry"],
    threats: { grid: 9, rift: 2, foundry: 0 },
    mastery: { ranks: { arc: 3, orbit: 2 }, maxed: ["arc"], wins: { arc: 7 } },
  } as Record<string, unknown>;
  delete old.bounties;
  const loaded = parseProfile(JSON.parse(JSON.stringify(old)));
  expect(loaded).toStrictEqual({
    ...old,
    // Its 9 open on the grid is a win at Threat 8, so it has Mirage.
    unlocked: ["wisp", "rift", "foundry", "mirage"],
    ranks: { ...(old.ranks as object), shrine: 0, nanites: 0 },
    bounties: {},
    records: emptyProfile().records,
  });
  expect(
    parseProfile(JSON.parse(JSON.stringify({ ...loaded, bounties: { arc: 99, bogus: 3 } }))).bounties,
  ).toStrictEqual({
    arc: 10,
  });
});

test("the fourth mastery rank gives its weapon a third mod slot", () => {
  expect(MASTERY_COSTS[SLOT_RANK - 1]).toBe(1200);
  const full = (rank: number) => {
    const world = createWorld("slot", [], { ...defaultLoadout(), mastery: { arc: rank } });
    world.weapons[0].mods = ["echo", "chill"];
    return modPairs(world);
  };
  expect(full(THIRD_RANK)).toStrictEqual([]);
  expect(full(SLOT_RANK).length).toBeGreaterThan(0);
});

/** Every site that opens while the player stays put, to the end of the run. */
function events(shrine: number, endlessSeconds = 0): string[] {
  const loadout = defaultLoadout();
  loadout.ranks.shrine = shrine;
  const world = createWorld("events", [], loadout);
  const opened: string[] = [];
  const run = (seconds: number) => {
    const until = world.time + seconds;
    for (; world.time < until; world.tick++, world.time = world.tick * DT) {
      updateSites(world);
      for (const e of world.events.items.slice(0, world.events.count)) {
        if (e.type === "site") opened.push(`${Math.round(world.time)} ${e.kind}`);
      }
      world.events.clear();
    }
  };
  run(BOSS_SECONDS);
  if (!endlessSeconds) return opened;
  world.status = "won";
  keepGoing(world);
  opened.length = 0;
  run(endlessSeconds);
  return opened.map((line) => line.split(" ")[1]);
}

test("the Shrine upgrade adds one shrine and leaves the rest of the run alone", () => {
  const plain = events(0);
  const extra = events(1);
  expect(extra.slice(0, plain.length)).toStrictEqual(plain);
  expect(extra).toHaveLength(plain.length + 1);
  const [at, kind] = extra.at(-1)!.split(" ");
  expect(kind).toBe("shrine");
  expect(Math.abs(Number(at) - 465)).toBeLessThanOrEqual(6);
});

test("in endless the Shrine upgrade changes nothing", () => {
  expect(events(1, 400)).toStrictEqual(events(0, 400));
});
