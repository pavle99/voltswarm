import { expect, test } from "vitest";

import { damageEnemy } from "../src/sim/combat.ts";
import { DT } from "../src/sim/constants.ts";
import { applyPickup } from "../src/sim/loot/pickups.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { hurtPlayer } from "../src/sim/player.ts";
import { shieldCap } from "../src/sim/repair.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { applyHeal, applyOffer } from "../src/sim/upgrades/apply.ts";
import { repairOffer } from "../src/sim/upgrades/deal.ts";
import { createWorld } from "../src/sim/world.ts";
import { dummy, emptyWorld } from "./mythic-world.ts";

/** A player at full health with 200 max HP, so the shield holds up to 20. */
function full(): World {
  const w = emptyWorld();
  w.godMode = false;
  w.player.maxHp = w.player.hp = 200;
  return w;
}

test("a repair past full health becomes a shield, up to 10% of max HP", () => {
  const w = full();
  w.player.hp = 190;
  applyPickup(w, "heal");
  expect(w.player.hp).toBe(200);
  expect(w.player.shield).toBe(shieldCap(w));
  expect(shieldCap(w)).toBe(20);
});

test("only what doesn't fit goes to the shield", () => {
  const w = full();
  w.player.hp = 180;
  applyHeal(w);
  expect(w.player.shield).toBe(10);
});

test("the Repair card, level-up repair and elite repair all build it", () => {
  const card = full();
  applyOffer(card, repairOffer());
  expect(card.player.shield).toBe(20);

  const elite = full();
  elite.weapons = [{ id: "arc", level: 1, boost: 1, timer: 0, mods: ["salvage"] }];
  dummy(elite, 100, 0, 1, "drifter");
  elite.enemies.items[0].elite = true;
  damageEnemy(elite, elite.enemies.items[0], 5000, "arc", 0, 0, false);
  expect(elite.player.shield).toBe(20);
});

test("hits use it up before health, and count as hits", () => {
  const w = full();
  w.player.shield = 20;
  hurtPlayer(w, 12, "boss shot");
  expect([w.player.hp, w.player.shield]).toEqual([200, 8]);
  expect(w.player.invuln).toBeGreaterThan(0);
  expect(w.hits.at(-1)?.source).toBe("boss shot");
  expect(w.events.items.slice(0, w.events.count).some((e) => e.type === "hurt")).toBe(true);

  w.player.invuln = 0;
  hurtPlayer(w, 12);
  expect([w.player.hp, w.player.shield]).toEqual([196, 0]);
});

test("it stays until a hit takes it", () => {
  const w = full();
  w.player.shield = 20;
  for (let i = 0; i < Math.round(30 / DT); i++) {
    w.enemies.count = 0;
    w.status = "playing";
    step(w, { x: 0, y: 0 });
  }
  expect(w.player.shield).toBe(20);
});

test("with no repair there is no shield", () => {
  const w = createWorld("famine", ["famine"]);
  applyPickup(w, "heal");
  applyHeal(w);
  expect(w.player.shield).toBe(0);
});

test("a run saved without a shield, as 0.18.1 did, loads with none", () => {
  const w = createWorld("old-save");
  for (let i = 0; i < 600; i++) step(w, { x: 1, y: 0 });
  const saved = JSON.parse(serializeRun(w)) as { plain: { player: Record<string, unknown> }; pools: object[][] };
  delete saved.plain.player.shield;
  for (const pool of saved.pools) for (const item of pool) delete (item as Record<string, unknown>).salvageUntil;
  const loaded = restoreRun(JSON.stringify(saved))!;
  expect(loaded.player.shield).toBe(0);
  expect(loaded.player.hp).toBe(w.player.hp);
  expect(loaded.enemies.items[0].salvageUntil).toBe(0);
});
