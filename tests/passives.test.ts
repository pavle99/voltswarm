/** What Thrusters, Magnet and Breaker do beyond their plain stat. */
import { expect, test } from "vitest";

import { enterFight } from "../src/sim/bosses/fight.ts";
import { SECONDS_TO_KILL as REAVER_SECONDS } from "../src/sim/bosses/reaver-state.ts";
import { damageEnemy } from "../src/sim/combat.ts";
import { dropGem } from "../src/sim/loot/gems.ts";
import { applyPickup } from "../src/sim/loot/pickups.ts";
import type { ShipId } from "../src/sim/meta/meta.ts";
import { restoreRun, serializeRun } from "../src/sim/meta/save.ts";
import { isCracked, momentumDamage } from "../src/sim/passives/bonus.ts";
import { addCharge, chargeNeeded } from "../src/sim/passives/charge.ts";
import { CRACK, MOMENTUM, SHOCKWAVE } from "../src/sim/passives/tuning.ts";
import { computeStats } from "../src/sim/stats.ts";
import type { Enemy, PassiveId, World } from "../src/sim/types.ts";
import { dummy, emptyWorld, lost, run, seen } from "./mythic-world.ts";

const east = { x: 1, y: 0 };

/** An empty arena with a passive at a summed level of `power`. */
function owning(id: PassiveId, power = 3, ship: ShipId = "spark"): World {
  const w = emptyWorld([], { ship });
  w.passives[id] = power;
  w.power[id] = power;
  w.stats = computeStats(w);
  w.stats.critChance = 0;
  return w;
}

/** One hit of 100, not critical, and what it took off. */
function hit(w: World, e: Enemy): number {
  const before = e.hp;
  damageEnemy(w, e, 100, "arc", 0, 0, false);
  return before - e.hp;
}

/** One hit that is sure to be critical. */
function crit(w: World, e: Enemy): void {
  w.stats.critChance = 1;
  damageEnemy(w, e, 1, "arc");
  w.stats.critChance = 0;
}

test("momentum builds while moving and drains while standing", () => {
  const w = owning("thrusters");
  run(w, 60, east);
  expect(w.passiveState.momentum).toBeCloseTo(0.5, 1);
  run(w, 120, east);
  expect(w.passiveState.momentum).toBe(1);
  expect(hit(w, dummy(w, 2000, 0))).toBeCloseTo(100 * (1 + (MOMENTUM.idle + MOMENTUM.damage) * 3));
  run(w, Math.round(MOMENTUM.drain * 30));
  expect(w.passiveState.momentum).toBeCloseTo(0.5, 1);
  run(w, Math.round(MOMENTUM.drain * 60));
  expect(momentumDamage(w)).toBeCloseTo(MOMENTUM.idle * 3);
});

test("Thrusters add damage to a ship that never moved", () => {
  const w = owning("thrusters");
  expect(hit(w, dummy(w, 2000, 0))).toBeCloseTo(100 * (1 + MOMENTUM.idle * 3));
});

test("pushing into the edge of the arena is not moving", () => {
  const w = owning("thrusters");
  w.player.x = 1e9;
  run(w, 1, east);
  w.passiveState.momentum = 1;
  run(w, Math.round(MOMENTUM.drain * 60) + 1, east);
  expect(w.passiveState.momentum).toBe(0);
});

test("without Thrusters there is no momentum", () => {
  const w = emptyWorld();
  run(w, 200, east);
  expect(w.passiveState.momentum).toBe(0);
});

test.each(["spark", "wisp", "bastion"] as const)("the %s ability keeps the momentum", (ship) => {
  const w = owning("thrusters", 3, ship);
  run(w, 200, east);
  run(w, 1, { ...east, dash: true });
  expect(w.passiveState.momentum).toBe(1);
  // Also with no direction held: the move itself carries it.
  run(w, 1);
  w.dash.cooldown = 0;
  w.passiveState.momentum = 1;
  run(w, 1, { x: 0, y: 0, dash: true });
  expect(w.passiveState.momentum).toBe(1);
});

/** Enough gems for one pulse, waiting to go. */
const fill = (w: World): void => addCharge(w, chargeNeeded(w));

test("a full charge waits for something in reach, then damages and shoves it", () => {
  const w = owning("magnet");
  const far = dummy(w, SHOCKWAVE.radius + 200, 0);
  fill(w);
  run(w, 5);
  expect(lost(far)).toBe(0);
  const near = dummy(w, 100, 0);
  run(w, 1);
  expect(seen(w, "shockwave")).toBe(1);
  expect(lost(near)).toBeGreaterThan(0);
  expect(near.x).toBeGreaterThan(100);
  expect(lost(far)).toBe(0);
  expect(w.damageBy.magnet).toBeGreaterThan(0);
  expect(w.passiveState.charge).toBeLessThan(chargeNeeded(w) / 50);
});

test("collected gems fill the charge by their value", () => {
  const w = owning("magnet");
  dropGem(w, 0, 0, 2);
  run(w, 1);
  expect(w.passiveState.charge).toBeCloseTo(2 + chargeNeeded(w) / SHOCKWAVE.seconds / 60);
});

test("the charge also fills by itself, for a ship that collects nothing", () => {
  const w = owning("magnet");
  const near = dummy(w, 100, 0);
  run(w, SHOCKWAVE.seconds * 60 - 2);
  expect(lost(near)).toBe(0);
  run(w, 4);
  expect(lost(near)).toBeGreaterThan(0);
});

test("a Magnet pickup over a floor full of gems gives only a few pulses", () => {
  const w = owning("magnet");
  dummy(w, 100, 0);
  for (let i = 0; i < 300; i++) dropGem(w, Math.cos(i) * (300 + i * 3), Math.sin(i) * (300 + i * 3), 3);
  applyPickup(w, "magnet");
  // A real level curve, with the levels it brings waved through.
  w.player.xpToNext = 10;
  let pulses = 0;
  for (let i = 0; i < 60 * 8; i++) {
    run(w, 1);
    pulses += seen(w, "shockwave");
    w.pendingLevels = w.pendingMods = 0;
    w.status = "playing";
  }
  expect(w.gems.count).toBe(0);
  expect(pulses).toBeGreaterThan(1);
  expect(pulses).toBeLessThanOrEqual(5);
});

test("a critical hit cracks an enemy for a while, and a cracked one takes more", () => {
  // No Targeting: the base chance alone.
  const w = owning("breaker");
  expect(computeStats(w).critChance).toBeCloseTo(0.1);
  const e = dummy(w, 200, 0);
  expect(hit(w, e)).toBeCloseTo(100);
  crit(w, e);
  expect(isCracked(w, e)).toBe(true);
  expect(hit(w, e)).toBeCloseTo(100 * (1 + CRACK.damage * 3));
  run(w, CRACK.seconds * 60 + 1);
  expect(isCracked(w, e)).toBe(false);
  expect(hit(w, e)).toBeCloseTo(100);
});

test("at the base chance, a few dozen hits crack an enemy", () => {
  const w = owning("breaker");
  w.stats.critChance = computeStats(w).critChance;
  const e = dummy(w, 200, 0);
  for (let i = 0; i < 60; i++) damageEnemy(w, e, 1, "arc");
  expect(isCracked(w, e)).toBe(true);
});

test("without Breaker nothing cracks", () => {
  const w = owning("targeting");
  const e = dummy(w, 200, 0);
  crit(w, e);
  expect(isCracked(w, e)).toBe(false);
});

test("a crack does not get around the boss's guard", () => {
  const w = owning("breaker", 15);
  const boss = dummy(w, 300, 0, 24_000, "boss");
  enterFight(w, boss, "core");
  crit(w, boss);
  const { room } = w.bosses[0].fight.guard;
  // A share of what is over the rate leaks through, as for any hit.
  expect(hit(w, boss)).toBeCloseTo(Math.min(100 * (1 + CRACK.damage * 15), room));
  w.bosses[0].fight.guard.room = 0;
  expect(hit(w, boss)).toBeLessThanOrEqual(100 * (1 + CRACK.damage * 15) * 0.04 + 1e-9);
});

test("nor around the Reaver's", () => {
  const w = owning("breaker", 15);
  const reaver = dummy(w, 300, 0, 100 * REAVER_SECONDS, "reaver");
  w.miniBoss.room = 1e9;
  crit(w, reaver);
  w.miniBoss.room = 0;
  expect(hit(w, reaver)).toBeCloseTo(100 * (1 + CRACK.damage * 15) * 0.08);
});

test("a run saved in the middle of momentum, a charge and a crack carries on the same", () => {
  const w = owning("thrusters");
  for (const id of ["magnet", "breaker"] as const) w.passives[id] = w.power[id] = 3;
  const e = dummy(w, 2000, 0);
  run(w, 100, east);
  crit(w, e);
  w.passiveState.charge = chargeNeeded(w) / 2;
  w.passiveState.wait = 0.4;
  const copy = restoreRun(serializeRun(w))!;
  expect(copy.passiveState).toStrictEqual(w.passiveState);
  expect(isCracked(copy, copy.enemies.items[0])).toBe(true);
  run(w, 120, east);
  run(copy, 120, east);
  expect(serializeRun(copy)).toBe(serializeRun(w));
});

test("a run saved before the passives remembered anything still loads", () => {
  const w = emptyWorld();
  dummy(w, 200, 0);
  const saved = JSON.parse(serializeRun(w)) as { plain: Record<string, unknown>; pools: Record<string, unknown>[][] };
  delete saved.plain.passiveState;
  for (const enemy of saved.pools[1]) delete enemy.crackedUntil;
  const copy = restoreRun(JSON.stringify(saved))!;
  expect(copy.passiveState).toStrictEqual({ momentum: 0, charge: 0, wait: 0 });
  expect(isCracked(copy, copy.enemies.items[0])).toBe(false);
});
