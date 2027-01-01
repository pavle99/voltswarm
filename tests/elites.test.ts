import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { FIRST_ELITE } from "../src/sim/constants.ts";
import { updateElites } from "../src/sim/enemies/elites.ts";
import { addEnemy, ENEMY_KINDS, makeElite, MAX_ENEMY_RADIUS } from "../src/sim/enemies/enemy-core.ts";
import { dropChest } from "../src/sim/loot/chests.ts";
import { gainXp } from "../src/sim/loot/gems.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { EnemyKind, World } from "../src/sim/types.ts";
import { chestReward } from "../src/sim/upgrades/cache.ts";
import { claimChest } from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

/** Drops a chest on the player and steps once. */
function openChest(w: World): void {
  dropChest(w, w.player.x, w.player.y);
  step(w, still);
}

test("an elite arrives on time and then every 60 to 75 seconds", () => {
  const w = createWorld("elite");
  w.time = FIRST_ELITE - 0.01;
  updateElites(w);
  expect(w.enemies.count).toBe(0);
  w.time = FIRST_ELITE;
  updateElites(w);
  updateElites(w);
  expect(w.enemies.count).toBe(1);
  const e = w.enemies.items[0];
  expect(e.elite && e.hp > 10 * ENEMY_KINDS[e.kind].hp).toBeTruthy();
  expect(w.nextElite >= FIRST_ELITE + 60 && w.nextElite <= FIRST_ELITE + 75).toBeTruthy();
});

test("every regular kind can be an elite and fits the neighbour queries", () => {
  const w = createWorld("kinds");
  for (const kind of Object.keys(ENEMY_KINDS) as EnemyKind[]) {
    if (kind === "boss") continue;
    const e = addEnemy(w, kind, 0, 0)!;
    makeElite(e);
    expect(e.radius > ENEMY_KINDS[kind].radius && e.radius <= MAX_ENEMY_RADIUS).toBeTruthy();
  }
});

test("killing an elite leaves a chest that stays until touched", () => {
  const w = createWorld("chest");
  w.nextElite = Infinity;
  w.godMode = true;
  const e = addEnemy(w, "drifter", 600, 0)!;
  makeElite(e);
  damageEnemy(w, e, 1e9, "arc");
  expect(w.chests.count).toBe(1);
  w.weapons.length = 0;
  for (let i = 0; i < 60 * 120; i++) {
    if (w.status === "playing") step(w, still);
    w.events.clear();
    // A crowd piling up on an unarmed player only slows the test down.
    w.enemies.count = 0;
  }
  expect(w.chests.count).toBe(1);
});

test("a chest grants rare or better upgrades of what is owned", () => {
  for (let i = 0; i < 40; i++) {
    const w = createWorld(`reward${i}`);
    w.passives = { overcharge: 1 };
    const reward = chestReward(w);
    expect(reward.length >= 1 && reward.length <= 2).toBeTruthy();
    expect(new Set(reward.map((o) => o.id)).size).toBe(reward.length);
    for (const o of reward) {
      expect(o.id === "arc" || o.id === "overcharge").toBeTruthy();
      expect(o.rarity !== "common" && o.rarity !== "uncommon").toBeTruthy();
    }
  }
});

test("the chest comes before a pending level-up, and both are served", () => {
  const w = createWorld("both");
  gainXp(w, w.player.xpToNext);
  openChest(w);
  expect(w.status).toBe("chest");
  const [first] = w.reward;
  claimChest(w);
  expect(w.weapons[0].level).toBe(first.level);
  expect(w.status).toBe("levelup");
  expect(w.offers.length).toBe(3);
});

test("a locked card is brought up to date after a chest, or its lock returned", () => {
  const w = createWorld("lock");
  const card = {
    kind: "weapon" as const,
    id: "arc" as const,
    rarity: "epic" as const,
    name: "Arc",
    description: "",
    maxLevel: 5,
    isNew: false,
    locked: "held" as const,
  };
  w.offers = [{ ...card, level: 2 }];
  openChest(w);
  claimChest(w);
  expect(w.offers[0].level).toBe(3);
  expect(w.offers[0].rarity).toBe("epic");
  expect(w.offers[0].locked).toBe("held");
  w.weapons[0].level = 4;
  w.offers = [{ ...card, level: 5 }];
  const locks = w.locks;
  openChest(w);
  claimChest(w);
  expect(w.offers.length).toBe(0);
  expect(w.locks).toBe(locks + 1);
});

test("an open chest survives save and resume", () => {
  const w = createWorld("resume-chest");
  dropChest(w, 500, 500);
  openChest(w);
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.status).toBe("chest");
  expect(copy.chests.count).toBe(1);
  claimChest(w);
  claimChest(copy);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("a chest holds as many upgrades as it showed on the ground", () => {
  for (const size of [1, 2, 3]) {
    const w = createWorld(`size${size}`);
    w.passives = { overcharge: 1, magnet: 1, plating: 1 };
    dropChest(w, w.player.x, w.player.y);
    w.chests.items[0].size = size;
    step(w, still);
    expect(w.reward.length).toBe(size);
  }
});

test("a ready evolution is always in the chest", () => {
  const w = createWorld("evolving chest");
  w.weapons[0].level = 5;
  w.passives.capacitor = 1;
  expect(chestReward(w)[0].kind).toBe("evolution");
  openChest(w);
  claimChest(w, 0);
  expect(w.weapons[0].evolved).toBe("stormweb");
});
