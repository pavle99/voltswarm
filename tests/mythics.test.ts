import { expect, test } from "vitest";

import { hurtPlayer } from "../src/sim/player.ts";
import { step } from "../src/sim/step.ts";
import type { MythicId, World } from "../src/sim/types.ts";
import { banishOffer, chooseUpgrade, openLevelUp } from "../src/sim/upgrades/upgrades.ts";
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

test("mythics come up from level 5, one at a time, and never twice", () => {
  const w = createWorld("mythic");
  const seen = (level: number): number => {
    w.player.level = level;
    let n = 0;
    for (let i = 0; i < 2000; i++) {
      w.offers = [];
      openLevelUp(w);
      const mythics = w.offers.filter((o) => o.kind === "mythic");
      expect(mythics.length).toBeLessThanOrEqual(1);
      expect(mythics.every((o) => !w.mythics.includes(o.id as MythicId))).toBeTruthy();
      n += mythics.length;
    }
    return n;
  };
  expect(seen(4)).toBe(0);
  take(w, "twin");
  const count = seen(5);
  expect(count > 20 && count < 160, String(count)).toBeTruthy();
  expect(w.stats.extraProjectiles).toBe(2);
});

test("Glass Reactor trades health for damage", () => {
  const w = createWorld("glass");
  take(w, "reactor");
  expect(w.stats.damageMul).toBe(2.5);
  expect(w.player.maxHp).toBe(50);
  expect(w.player.hp).toBe(50);
});

test("Phoenix Core saves the player exactly once", () => {
  const w = createWorld("phoenix");
  take(w, "phoenix");
  hurtPlayer(w, 9999);
  expect(w.status).toBe("playing");
  expect(w.player.hp).toBe(w.player.maxHp);
  step(w, { x: 0, y: 0 });
  expect(w.blasts.length).toBe(0);
  w.player.invuln = 0;
  hurtPlayer(w, 9999);
  expect(w.status).toBe("lost");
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
