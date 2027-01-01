import { expect, test } from "vitest";

import { spawnBoss, updateBosses } from "../src/sim/bosses/boss.ts";
import { spawnStress } from "../src/sim/enemies/spawner.ts";
import type { AchievementId } from "../src/sim/meta/achievements.ts";
import {
  buy,
  defaultLoadout,
  emptyProfile,
  loadoutFor,
  parseProfile,
  refund,
  sell,
  settleRun,
  UPGRADE_IDS,
  UPGRADES,
} from "../src/sim/meta/meta.ts";
import { START_WEAPONS } from "../src/sim/meta/start-weapons.ts";
import { step } from "../src/sim/step.ts";
import type { WeaponId } from "../src/sim/types.ts";
import { unlocked as inCards } from "../src/sim/upgrades/slots.ts";
import { banishOffer, chooseUpgrade, openLevelUp, rerollOffers, toggleLock } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

test("buying costs Charge, stops at the last rank and refunds in full", () => {
  // The last ranks ask for wins; see shop.test.ts.
  let p = { ...emptyProfile(), charge: 10_000, achievements: ["threat10"] as AchievementId[] };
  for (const id of UPGRADE_IDS) {
    for (let i = 0; i < UPGRADES[id].max; i++) p = buy(p, id)!;
    expect(buy(p, id)).toBe(null);
  }
  expect(refund(p).charge).toBe(10_000);
  expect(buy(emptyProfile(), "hull")).toBe(null);
});

test("one rank can be sold back for what it cost", () => {
  const start = { ...emptyProfile(), charge: 100 };
  const twice = buy(buy(start, "hull")!, "hull")!;
  expect(sell(sell(twice, "hull")!, "hull")).toStrictEqual(start);
  expect(sell(start, "hull")).toBe(null);
});

test("a broken or edited save is cleaned up", () => {
  expect(parseProfile("nonsense")).toStrictEqual(emptyProfile());
  const p = parseProfile({
    charge: -5,
    ranks: { hull: 99 },
    unlocked: ["wisp", "bogus"],
    ship: "bastion",
    weapon: "orbit",
  });
  expect(p.charge).toBe(0);
  expect(p.ranks.hull).toBe(7);
  expect(p.unlocked).toStrictEqual(["wisp"]);
  expect(p.ship).toBe("spark");
  expect(p.weapon).toBe("arc");
});

test("ship, weapon and Workshop ranks shape the run", () => {
  const loadout = { ...defaultLoadout(), ship: "bastion" as const, weapon: "pulse" as const };
  loadout.ranks.hull = 5;
  loadout.ranks.reroll = 2;
  const w = createWorld("meta", [], loadout);
  expect(w.player.maxHp).toBe(Math.round(100 * 1.25 * 1.2));
  expect(w.weapons[0].id).toBe("pulse");
  expect(w.rerolls).toBe(3);
});

test("reroll deals new cards, banish removes an upgrade for good", () => {
  const loadout = defaultLoadout();
  const w = createWorld("cards", [], loadout);
  w.pendingLevels = 1;
  openLevelUp(w);
  const first = w.offers;
  rerollOffers(w);
  expect(w.offers).not.toBe(first);
  expect(w.rerolls).toBe(0);
  const gone = w.offers[0].id;
  banishOffer(w, 0);
  expect(w.offers.length).toBe(3);
  expect(w.offers.every((o) => o.id !== gone)).toBeTruthy();
  for (let i = 0; i < 50; i++) {
    openLevelUp(w);
    expect(w.offers.every((o) => o.id !== gone && o.id !== "lance")).toBeTruthy();
  }
});

test("a finished run pays Charge and unlocks; a debugged one pays nothing", () => {
  const w = createWorld("pay", ["swarm"]);
  w.time = 560;
  w.kills = 3500;
  w.status = "won";
  const result = settleRun(emptyProfile(), w);
  expect(result.earned).toBeGreaterThan(0);
  expect(result.profile.charge).toBe(result.earned);
  expect(result.unlocked).toStrictEqual(["wisp", "bastion", "lance", "rift"]);
  expect(result.profile.records.fastestBoss).toBe(20);
  expect(loadoutFor(result.profile).lance).toBe(true);

  spawnStress(w, 1);
  expect(settleRun(emptyProfile(), w).earned).toBe(0);
});

test("the Foundry opens by winning on the Rift, also for profiles from before it", () => {
  const win = (stage: "grid" | "rift") => {
    const w = createWorld("open", [], { ...defaultLoadout(), stage });
    w.time = 560;
    w.status = "won";
    return settleRun(emptyProfile(), w).unlocked;
  };
  expect(win("grid")).not.toContain("foundry");
  expect(win("rift")).toContain("foundry");

  // A profile saved before the Foundry existed.
  const { foundry: _, ...threats } = { ...emptyProfile().threats, grid: 2, rift: 1 };
  const old = { ...emptyProfile(), charge: 321, unlocked: ["rift"], stage: "rift", threats };
  old.records = { ...old.records, wins: 3 };
  const p = parseProfile(old);
  expect(p.unlocked).toStrictEqual(["rift", "foundry"]);
  expect(p.charge).toBe(321);
  expect(p.threats).toStrictEqual({ grid: 2, rift: 1, foundry: 0 });
  expect(parseProfile({ ...old, stage: "foundry" }).stage).toBe("foundry");
  // Never won there: still closed, and it cannot be picked.
  const shut = parseProfile({ ...old, stage: "foundry", threats: { grid: 2, rift: 0 } });
  expect(shut.unlocked).toStrictEqual(["rift"]);
  expect(shut.stage).toBe("grid");
});

test("the Lance pierces a whole line", () => {
  const w = createWorld("lance");
  w.weapons = [{ id: "lance", level: 5, boost: 1, timer: 0 }];
  for (let i = 1; i <= 3; i++) {
    const e = w.enemies.acquire()!;
    Object.assign(e, {
      id: i,
      kind: "drifter",
      x: i * 120,
      y: 0,
      px: 0,
      py: 0,
      radius: 13,
      hp: 10,
      speed: 0,
      damage: 0,
      xp: 1,
      dead: false,
    });
  }
  step(w, { x: 0, y: 0 });
  expect(w.kills).toBe(3);
});

test("the Matriarch births a brood and sprays a spiral", () => {
  const w = createWorld("matriarch", [], { ...defaultLoadout(), boss: "matriarch" });
  w.time = 540;
  spawnBoss(w);
  for (let i = 0; i < 60 * 12; i++) updateBosses(w);
  expect(w.enemies.count).toBeGreaterThan(1);
  expect(w.shots.count).toBeGreaterThan(0);
});

test("a locked card survives rerolls and picking another card", () => {
  const w = createWorld("lock");
  w.pendingLevels = 3;
  openLevelUp(w);
  const kept = w.offers[1];
  toggleLock(w, 1);
  expect(w.locks).toBe(0);
  toggleLock(w, 1);
  expect(w.locks, "taking it back on the same screen is free").toBe(1);
  toggleLock(w, 1);
  toggleLock(w, 0);
  expect(w.offers[0].locked, "no charge left").toBe(undefined);
  rerollOffers(w);
  expect(w.offers[1]).toBe(kept);
  chooseUpgrade(w, 0);
  expect(w.offers[1].id).toBe(kept.id);
  expect(new Set(w.offers.map((o) => o.id)).size).toBe(w.offers.length);
  toggleLock(w, 1);
  expect(w.locks, "a held card gives nothing back").toBe(0);
});

test("banishing a locked card gives the lock back only on the screen where it was locked", () => {
  const w = createWorld("lock-banish");
  Object.assign(w, { pendingLevels: 2, locks: 1, banishes: 3 });
  openLevelUp(w);
  toggleLock(w, 1);
  banishOffer(w, 1);
  expect([w.locks, w.banishes]).toStrictEqual([1, 2]);
  expect(w.offers[1].locked).toBe(undefined);

  toggleLock(w, 1);
  const { id } = w.offers[1];
  chooseUpgrade(w, 0);
  expect(w.offers[1]).toMatchObject({ id, locked: "held" });
  banishOffer(w, 1);
  expect([w.locks, w.banishes], "it was used").toStrictEqual([0, 1]);
  expect(w.banished.has(id as WeaponId)).toBe(true);
});

test("a locked third card is still third at the next level-up", () => {
  const w = createWorld("lock-third");
  w.pendingLevels = 3;
  openLevelUp(w);
  const { id } = w.offers[2];
  toggleLock(w, 2);
  chooseUpgrade(w, 0);
  expect(w.offers.map((o) => o.id).indexOf(id)).toBe(2);
  chooseUpgrade(w, 1);
  expect(w.offers.map((o) => o.id).indexOf(id)).toBe(2);
});

test("every other weapon is unlocked as a start by taking it to level 5", () => {
  for (const id of START_WEAPONS) {
    // Lance has an unlock id of its own, tested below.
    if (id === "arc" || id === "lance") continue;
    const w = createWorld(`unlock-${id}`);
    w.weapons.push({ id, level: 4, boost: 1, timer: 0 });
    expect(settleRun(emptyProfile(), w).unlocked).toStrictEqual([]);
    w.weapons[1].level = 5;
    const { profile, unlocked } = settleRun(emptyProfile(), w);
    expect(unlocked).toStrictEqual([id]);
    const picked = parseProfile({ ...profile, weapon: id });
    expect(picked.weapon).toBe(id);
    expect(createWorld("go", [], loadoutFor(picked)).weapons[0].id).toBe(id);
  }
});

test("a start weapon that is locked or not one falls back to Arc", () => {
  for (const weapon of [...START_WEAPONS, "bogus"])
    expect(parseProfile({ weapon, unlocked: ["lance"] }).weapon).toBe("arc");
});

test("Lance is unlocked as a start by taking it to level 5", () => {
  const profile = { ...emptyProfile(), unlocked: ["lance" as const] };
  const w = createWorld("unlock-lance", [], loadoutFor(profile));
  w.weapons.push({ id: "lance", level: 4, boost: 1, timer: 0 });
  expect(settleRun(profile, w).unlocked).toStrictEqual([]);
  w.weapons[1].level = 5;
  const result = settleRun(profile, w);
  expect(result.unlocked).toStrictEqual(["lance-start"]);
  const picked = parseProfile({ ...result.profile, weapon: "lance" });
  expect(picked.weapon).toBe("lance");
  expect(createWorld("go", [], loadoutFor(picked)).weapons[0].id).toBe("lance");
});

test("the start unlock alone lets a Lance run level its Lance, and leaves other runs without it", () => {
  const profile = parseProfile({ unlocked: ["lance-start"], weapon: "lance" });
  const w = createWorld("start-only", [], loadoutFor(profile));
  expect(w.weapons[0].id).toBe("lance");
  expect(inCards(w, "lance")).toBe(true);
  const other = createWorld("start-only", [], loadoutFor({ ...profile, weapon: "arc" }));
  expect(inCards(other, "lance")).toBe(false);
});

test("a profile from before the new starts keeps everything", () => {
  const old = {
    ...emptyProfile(),
    charge: 321,
    ranks: { ...emptyProfile().ranks, hull: 3 },
    unlocked: ["orbit", "pulse", "wisp", "rift"],
    records: { runs: 9, wins: 2, bestScore: 4000, fastestBoss: 31, topMultiplier: 1.25 },
    weapon: "pulse",
    threats: { grid: 2, rift: 0 },
  };
  expect(parseProfile(JSON.parse(JSON.stringify(old)))).toStrictEqual({
    ...old,
    records: { ...old.records, oldMultiplier: 1.25, longestEndless: 0 },
    threats: { ...old.threats, foundry: 0 },
  });
});

test("Collector reaches two and a half times the pickup radius at five ranks", () => {
  const radius = (rank: number) => {
    const loadout = defaultLoadout();
    loadout.ranks.collector = rank;
    return createWorld("meta", [], loadout).stats.pickupRadius;
  };
  expect(radius(5)).toBeCloseTo(radius(0) * 2.5);
});

test("a profile with the three ranks Collector used to stop at keeps them and can buy two more", () => {
  const old = parseProfile({ version: 1, charge: 90, ranks: { collector: 3 } });
  expect(old.ranks.collector).toBe(3);
  expect(createWorld("meta", [], loadoutFor(old)).stats.pickupRadius).toBeCloseTo(80 * 1.9);
  const full = buy(buy(old, "collector")!, "collector")!;
  expect(full.charge).toBe(0);
  expect(full.ranks.collector).toBe(5);
  expect(refund(full).charge).toBe(150);
});
