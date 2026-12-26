import { expect, test } from "vitest";

import { DT, STASIS_SECONDS } from "../src/sim/constants.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { addPickup, pickPickupKind } from "../src/sim/loot/drops.ts";
import { dropGem } from "../src/sim/loot/gems.ts";
import { applyPickup } from "../src/sim/loot/pickups.ts";
import { step } from "../src/sim/step.ts";
import type { PickupKind, World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

const still = { x: 0, y: 0 };

function quietWorld(): World {
  const w = createWorld("pickup");
  w.weapons.length = 0;
  return w;
}

test("walking onto a pickup collects and applies it", () => {
  const w = quietWorld();
  w.player.hp = 10;
  addPickup(w, "heal", 10, 0);
  step(w, still);
  expect(w.pickups.count).toBe(0);
  expect(w.player.hp).toBe(40);
});

test("uncollected pickups expire", () => {
  const w = quietWorld();
  addPickup(w, "bomb", 900, 0);
  w.pickups.items[0].life = DT / 2;
  step(w, still);
  expect(w.pickups.count).toBe(0);
});

test("magnet pulls in distant gems", () => {
  const w = quietWorld();
  dropGem(w, 1200, 0, 3);
  applyPickup(w, "magnet");
  for (let i = 0; i < 200 && w.gems.count > 0; i++) step(w, still);
  expect(w.player.xp).toBe(3);
});

test("surge doubles damage and bomb kills the nearby swarm but not far enemies", () => {
  const w = quietWorld();
  addEnemy(w, "drifter", 300, 0);
  addEnemy(w, "drifter", 1500, 0);
  applyPickup(w, "surge");
  applyPickup(w, "bomb");
  step(w, still);
  expect(w.kills).toBe(1);
  expect(w.enemies.count >= 1).toBe(true);
});

test("stasis freezes enemies until it runs out", () => {
  const w = quietWorld();
  const e = addEnemy(w, "drifter", 400, 0)!;
  applyPickup(w, "stasis");
  for (let i = 0; i < 60; i++) step(w, still);
  expect(e.x).toBe(400);
  for (let i = 0; i < STASIS_SECONDS / DT; i++) step(w, still);
  expect(e.x).toBeLessThan(400);
});

test("a seed reproduces the timed drops, and famine drops no repairs", () => {
  const drops = (modifiers: "famine"[]) => {
    const w = createWorld("supply", modifiers);
    w.godMode = true;
    w.weapons.length = 0;
    const seen: string[] = [];
    for (let i = 0; i < 200 / DT; i++) {
      step(w, still);
      for (let k = 0; k < w.events.count; k++) {
        const ev = w.events.items[k];
        if (ev.type === "drop") seen.push(`${ev.kind}@${ev.x.toFixed(1)}`);
      }
      w.events.clear();
      // Only the drops matter here, and an unfought swarm is slow to simulate.
      w.enemies.count = 0;
    }
    return seen;
  };
  expect(drops([])).toStrictEqual(drops([]));
  expect(drops([]).length).toBeGreaterThanOrEqual(4);
  expect(drops(["famine"]).length).toBeLessThan(drops([]).length);
  for (let i = 0; i < 100; i++) expect(pickPickupKind(i / 100, false)).not.toBe("heal" satisfies PickupKind);
});
