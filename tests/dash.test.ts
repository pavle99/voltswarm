import { expect, test } from "vitest";

import { dashCooldown, DASHES } from "../src/sim/dash.ts";
import { addEnemy } from "../src/sim/enemies/enemy-core.ts";
import { defaultLoadout, type ShipId } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { step } from "../src/sim/step.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld } from "../src/sim/world.ts";

function ship(id: ShipId): World {
  const w = createWorld("dash", [], { ...defaultLoadout(), ship: id });
  w.weapons = [];
  return w;
}

const still = { x: 0, y: 0 };
const press = { x: 0, y: 0, dash: true };

function wait(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(w, still);
}

test("Spark rushes forward, safely, and then has to recharge", () => {
  const w = ship("spark");
  step(w, press);
  expect(w.player.invuln).toBeGreaterThan(0);
  wait(w, DASHES.spark.ticks);
  expect(Math.abs(w.player.x - DASHES.spark.distance)).toBeLessThan(1e-6);
  step(w, press);
  expect(Math.abs(w.player.x - DASHES.spark.distance), "still cooling down").toBeLessThan(1e-6);
  wait(w, 60 * 4);
  step(w, press);
  expect(w.player.x).toBeGreaterThan(DASHES.spark.distance);
});

test("the dash follows the movement keys, not the old facing", () => {
  const w = ship("spark");
  step(w, { x: 0, y: -1, dash: true });
  wait(w, DASHES.spark.ticks);
  expect(w.player.x).toBe(0);
  expect(w.player.y).toBeLessThan(-150);
});

test("Wisp blinks at once, with nothing to interpolate", () => {
  const w = ship("wisp");
  step(w, press);
  expect(w.player.x).toBe(DASHES.wisp.distance);
  expect(w.player.px).toBe(w.player.x);
});

test("Bastion leaps over the swarm and slams it on landing", () => {
  const w = ship("bastion");
  const near = addEnemy(w, "drifter", DASHES.bastion.distance + 40, 0)!;
  const heavy = addEnemy(w, "bulwark", DASHES.bastion.distance - 60, 0)!;
  near.speed = heavy.speed = 0;
  step(w, press);
  wait(w, DASHES.bastion.ticks - 2);
  expect(w.damageBy.dash, "still in the air").toBe(undefined);
  wait(w, 1);
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(w.kills).toBe(1);
  expect(w.damageBy.dash ?? 0).toBeGreaterThan(14);
  expect(heavy.x, "knocked back").toBeLessThan(DASHES.bastion.distance - 60);
});

test("the Workshop shortens the cooldown", () => {
  const w = ship("spark");
  const base = dashCooldown(w);
  w.loadout.ranks.reflex = 3;
  expect(dashCooldown(w)).toBeLessThan(base);
});

test("a run saved mid-leap lands the same way", () => {
  const w = ship("bastion");
  step(w, press);
  wait(w, 10);
  const copy = restoreRun(serializeRun(w))!;
  wait(w, 60);
  wait(copy, 60);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});
