import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { CHAIN_SHARE } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { REACTOR } from "../src/sim/mythics/tuning.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { step } from "../src/sim/step.ts";
import type { MythicId, World } from "../src/sim/types.ts";
import { MYTHIC_IDS } from "../src/sim/upgrades/mythics.ts";
import {
  banishOffer,
  chooseUpgrade,
  claimChest,
  openLevelUp,
  openPending,
  toggleLock,
} from "../src/sim/upgrades/upgrades.ts";
import { createWorld } from "../src/sim/world.ts";

function take(w: World, id: MythicId): void {
  w.status = "levelup";
  w.pendingLevels = 1;
  w.offers = [{ kind: "mythic", id, rarity: "mythic", name: "", description: "", level: 1, maxLevel: 1, isNew: true }];
  chooseUpgrade(w, 0);
}

test("banishing replaces only that card", () => {
  const w = createWorld("banish");
  w.pendingLevels = 1;
  openLevelUp(w);
  const [first, gone, third] = w.offers;
  banishOffer(w, 1);
  expect(w.offers[0]).toBe(first);
  expect(w.offers[2]).toBe(third);
  expect(w.offers[1].id).not.toBe(gone.id);
});

test("Twin Core adds two projectiles", () => {
  const w = createWorld("twin");
  take(w, "twin");
  expect(w.mythics).toStrictEqual(["twin"]);
  expect(w.stats.extraProjectiles).toBe(2);
});

test("Glass Reactor trades health for damage", () => {
  const w = createWorld("glass");
  const { maxHp } = w.player;
  take(w, "reactor");
  expect(w.stats.damageMul).toBeCloseTo(REACTOR.damage);
  expect(w.player.maxHp).toBe(Math.round(maxHp * REACTOR.hp));
  expect(w.player.hp).toBe(w.player.maxHp);
});

test("Phoenix Core saves the player exactly once", () => {
  const w = createWorld("phoenix");
  take(w, "phoenix");
  hurtPlayer(w, 9999);
  expect(w.status).toBe("playing");
  expect(w.player.hp).toBe(w.player.maxHp);
  step(w, { x: 0, y: 0 });
  expect(w.blasts.length).toBe(0);
  chooseUpgrade(w, 0);
  w.player.invuln = 0;
  hurtPlayer(w, 9999);
  expect(w.status).toBe("lost");
});

test("a risen Phoenix leaves its slot to a Mythic chosen on the spot", () => {
  const w = createWorld("successor");
  for (const id of ["twin", "phoenix", "halo"] as const) take(w, id);
  w.player.level = 40;
  hurtPlayer(w, 9999);
  expect(w.mythics).toStrictEqual(["twin", null, "halo"]);
  step(w, { x: 0, y: 0 });
  expect(w.status).toBe("levelup");
  expect(w.offers.map((o) => o.kind)).toStrictEqual(["mythic", "mythic", "mythic"]);
  for (const o of w.offers) expect(["twin", "halo", "phoenix"]).not.toContain(o.id);
  const { id } = w.offers[1];
  chooseUpgrade(w, 1);
  expect(w.mythics).toStrictEqual(["twin", id, "halo"]);
  expect(w.status).toBe("playing");
  expect(w.pendingLevels).toBe(0);
  // The moment of safety is still to come, not used up by choosing.
  expect(w.player.invuln).toBeGreaterThan(2);
  for (let i = 0; i < 60; i++) step(w, { x: 0, y: 0 });
  expect(w.status).toBe("playing");
});

test("level-ups and locked cards wait behind the Phoenix's successor, and none is used up", () => {
  const w = createWorld("queue");
  take(w, "phoenix");
  w.player.level = 7;
  w.pendingLevels = 1;
  openPending(w);
  toggleLock(w, 2);
  const locked = w.offers[2].id;
  chooseUpgrade(w, 0);
  hurtPlayer(w, 9999);
  w.player.level = 9;
  w.pendingLevels = 2;
  w.pendingChests = 1;
  step(w, { x: 0, y: 0 });
  const shown: string[] = [];
  const last: (string | undefined)[] = [];
  while (w.status !== "playing") {
    shown.push(w.status === "chest" ? "chest" : w.offers[0].kind === "mythic" ? "mythic" : "cards");
    last.push(w.offers.at(-1)?.id);
    if (w.status === "chest") claimChest(w, 0);
    else chooseUpgrade(w, 0);
  }
  expect(shown).toStrictEqual(["mythic", "chest", "cards", "cards"]);
  expect(last[0]).not.toBe(locked);
  expect(last[2]).toBe(locked);
  expect(w.mythics).toHaveLength(1);
});

test("with no Mythic left to choose, a risen Phoenix brings an ordinary card", () => {
  const w = createWorld("none-left");
  take(w, "phoenix");
  for (const id of MYTHIC_IDS) w.banished.add(id);
  hurtPlayer(w, 9999);
  step(w, { x: 0, y: 0 });
  expect(w.offers).toHaveLength(3);
  expect(w.offers.some((o) => o.kind === "mythic")).toBe(false);
  chooseUpgrade(w, 0);
  expect(w.status).toBe("playing");
  expect(w.pendingLevels).toBe(0);
  expect(w.mythics).toStrictEqual([null]);
});

test("Chain Reaction spreads from kill to kill", () => {
  const w = createWorld("chain");
  take(w, "chain");
  w.weapons = [{ id: "arc", level: 1, boost: 100, timer: 0 }];
  // A row just within each other's blasts, too far apart for one arc to reach them all.
  for (let i = 0; i < 12; i++) {
    const e = w.enemies.acquire()!;
    const x = 100 + i * 70;
    Object.assign(e, {
      id: 100 + i,
      kind: "drifter",
      x,
      y: 0,
      px: x,
      py: 0,
      radius: 13,
      hp: 5,
      maxHp: 50,
      speed: 0,
      damage: 0,
      xp: 0,
      phase: "chase",
      flash: 0,
      bladeCd: 0,
      dead: false,
    });
  }
  step(w, { x: 0, y: 0 });
  expect(w.kills).toBe(12);
});

test("damage bonuses don't change Chain Reaction's explosions, but do change Phoenix's", () => {
  const lost = (source: "chain" | "phoenix", boosted: boolean) => {
    const w = createWorld("chain-bonus");
    w.weapons.length = 0;
    if (boosted) {
      w.stats.damageMul = 4;
      w.buffs.surge = 10;
    }
    const near = addEnemy(w, "bulwark", 60, 0)!;
    near.hp = near.maxHp = 1e6;
    near.speed = 0;
    if (source === "chain") {
      take(w, "chain");
      const victim = addEnemy(w, "drifter", 100, 0)!;
      victim.maxHp = 1000;
      damageEnemy(w, victim, 1e5, "arc");
    } else w.blasts.push({ x: 100, y: 0, radius: 150, damage: 400, source });
    step(w, { x: 0, y: 0 });
    return near.maxHp - near.hp;
  };
  expect(lost("chain", false)).toBeCloseTo(1000 * CHAIN_SHARE);
  expect(lost("chain", true)).toBeCloseTo(1000 * CHAIN_SHARE);
  expect(lost("phoenix", false)).toBeCloseTo(400);
  expect(lost("phoenix", true)).toBeCloseTo(3200);
});
